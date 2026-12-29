import { RuleError } from "./booking-rules";
import { Prisma } from "@prisma/client";
import { prisma, Tx } from "./prisma";
import { buildWhatsAppUrl } from "./phone";
import {
  adjustBreakdown,
  calculateBookingEstimate,
  dbDay,
  getDateTierInfo,
  PricingAddons,
  readBreakdown,
  TimeSlotType,
  todayInDhaka,
} from "./pricing";
import { CancelReason, daysBetween, parsePolicy, refundPercent } from "./booking-rules";
import { computeBookingLedger, generateReceiptNumber } from "./ledger";
import { getSlotUnitsForTimeSlot } from "./slots";
import { expireWaitlistOffers, offerFreedSlots } from "./waitlist";
import crypto from "crypto";

export class BookingConflictError extends Error {
  status = 409;
  constructor(message = "Selected hall and time slot is already booked or on hold.") {
    super(message);
    this.name = "BookingConflictError";
  }
}

/** Staff must see the new price before a date change is saved. */
export class PriceChangeError extends Error {
  constructor(
    readonly oldTotal: number,
    readonly newTotal: number
  ) {
    super("The price changes with this date. Check the new price and confirm.");
  }
}

export function generateReferenceCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `VF-${yy}${mm}-${suffix}`;
}

export async function expireStaleHolds(): Promise<number> {
  const stale = await prisma.booking.findMany({
    // A hold with money on it never expires by itself: staff must decide.
    where: { status: "ON_HOLD", holdExpiresAt: { lte: new Date() }, payments: { none: {} } },
    include: {
      hall: { select: { name: true } },
      customer: { select: { name: true, phone: true } },
    },
  });

  let expired = 0;
  for (const booking of stale) {
    expired += await prisma.$transaction(async (tx) => {
      // Re-check inside the update: staff may have confirmed or extended the hold meanwhile.
      const { count } = await tx.booking.updateMany({
        where: { id: booking.id, status: "ON_HOLD", holdExpiresAt: { lte: new Date() }, payments: { none: {} } },
        data: {
          status: "CANCELLED",
          notes: booking.notes
            ? `${booking.notes}\n[Auto-expired temporary hold]`
            : "[Auto-expired temporary hold]",
        },
      });
      if (count === 0) return 0;

      await tx.hallSlotLock.deleteMany({ where: { bookingId: booking.id } });
      await offerFreedSlots(tx, booking.hallId, booking.eventDate);
      await tx.notificationLog.create({
        data: {
          venueId: booking.venueId,
          bookingId: booking.id,
          channel: "IN_APP",
          recipient: "Venue Staff",
          title: "Temporary hold expired",
          message: `Hold expired for ${booking.referenceCode} (${booking.hall.name} on ${booking.eventDate}). Slot is now available again.`,
          whatsappUrl: buildWhatsAppUrl(
            booking.customer.phone,
            `Hello ${booking.customerName ?? booking.customer.name}, your temporary hold for booking ${booking.referenceCode} on ${booking.eventDate} (Bangladesh time) has expired.`
          ),
        },
      });
      return count;
    });
  }

  await expireWaitlistOffers(prisma);
  return expired;
}

/** Whoever gets the slot leaves the waitlist. */
async function closeWaitlistEntry(
  tx: Tx,
  where: { hallId: string; eventDate: string; phone: string }
) {
  await tx.waitlistEntry.updateMany({
    where: { ...where, eventDate: dbDay(where.eventDate), status: { in: ["WAITING", "OFFERED"] } },
    data: { status: "BOOKED" },
  });
}

export interface DayAvailability {
  date: string;
  day: number;
  status: "AVAILABLE" | "PARTIAL" | "BOOKED";
  dayLocked: boolean;
  nightLocked: boolean;
  freeSlots: ("DAY" | "NIGHT")[];
  tierTag: string;
  tierLabel: string;
  tierLabelBn: string;
}

export async function getHallMonthAvailability(
  hallId: string,
  yearMonth: string
): Promise<DayAvailability[]> {
  await expireStaleHolds();

  const hall = await prisma.hall.findUnique({
    where: { id: hallId },
    include: {
      venue: { select: { specialDatesJson: true } },
    },
  });
  if (!hall) return [];

  const [yearStr, monthStr] = yearMonth.split("-");
  const year = Number(yearStr) || new Date().getFullYear();
  const month = Number(monthStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, "0")}`;

  const locks = await prisma.hallSlotLock.findMany({
    where: {
      hallId,
      eventDate: { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) },
    },
    select: {
      eventDate: true,
      slotUnit: true,
    },
  });

  const lockMap = new Map<string, Set<string>>();
  for (const l of locks) {
    if (!lockMap.has(l.eventDate)) lockMap.set(l.eventDate, new Set());
    lockMap.get(l.eventDate)!.add(l.slotUnit);
  }

  const results: DayAvailability[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${prefix}-${String(d).padStart(2, "0")}`;
    const locked = lockMap.get(date) ?? new Set<string>();
    const dayLocked = locked.has("DAY");
    const nightLocked = locked.has("NIGHT");
    const freeSlots: ("DAY" | "NIGHT")[] = [];
    if (!dayLocked) freeSlots.push("DAY");
    if (!nightLocked) freeSlots.push("NIGHT");

    const status: "AVAILABLE" | "PARTIAL" | "BOOKED" =
      dayLocked && nightLocked
        ? "BOOKED"
        : dayLocked || nightLocked
          ? "PARTIAL"
          : "AVAILABLE";

    const tier = getDateTierInfo(date, hall, hall.venue.specialDatesJson);

    results.push({
      date,
      day: d,
      status,
      dayLocked,
      nightLocked,
      freeSlots,
      tierTag: tier.tag,
      tierLabel: tier.label,
      tierLabelBn: tier.labelBn,
    });
  }

  return results;
}

export interface CreateBookingWithLockInput {
  venueId: string;
  hallId: string;
  /** A function saves the customer inside the booking's transaction, so a refused booking saves nothing. */
  customerId: string | ((tx: Tx) => Promise<string>);
  packageId?: string | null;
  customerName?: string | null;
  eventDate: string;
  timeSlot: TimeSlotType;
  customStartTime?: string | null;
  customEndTime?: string | null;
  eventType: string;
  guestCount: number;
  status: "PENDING" | "ON_HOLD" | "CONFIRMED";
  isBlockedDate?: boolean;
  source: "PUBLIC_WEB" | "WALK_IN" | "PHONE" | "ADMIN_BLOCK";
  holdExpiresAt?: Date | null;
  rentAmount: number;
  addonsJson?: Prisma.InputJsonValue;
  discountAmount?: number;
  vatAmount?: number;
  totalRentPayable: number;
  securityDepositRequired?: number;
  notes?: string | null;
  representativeName?: string | null;
  representativePhone?: string | null;
  videoCallRequested?: boolean;
  priceBreakdownJson?: Prisma.InputJsonValue;
  refundPolicyJson?: Prisma.InputJsonValue;
  policyAcceptedAt?: Date | null;
  consentAt?: Date;
  consentVersion?: string;
  instalmentPlanJson?: Prisma.InputJsonValue;
  /** Money taken while booking. Saved together with the booking, or not at all. */
  advance?: { amount: number; method: string; recordedByName: string } | null;
}

/** The unique index on HallSlotLock decides who gets a slot; the loser's error becomes a 409. */
function toConflictError(err: unknown): unknown {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return err;
  if (err.code === "P2002") {
    return new BookingConflictError("Selected hall and time slot was just reserved by another request.");
  }
  if (err.code === "P2028" || err.code === "P2034") {
    return new BookingConflictError("The system is busy right now. Please try again.");
  }
  return err;
}

const TX_OPTIONS = { maxWait: 15000, timeout: 15000 };

export async function createBookingWithLock(input: CreateBookingWithLockInput) {
  const units = getSlotUnitsForTimeSlot(input.timeSlot);
  const needsLock = input.status === "ON_HOLD" || input.status === "CONFIRMED";

  await expireStaleHolds();
  try {
    return await prisma.$transaction(async (tx) => {
      // Pre-check existing locks even for PENDING requests so customers can't submit for an already booked slot
      const existingLocks = await tx.hallSlotLock.findMany({
        where: {
          hallId: input.hallId,
          eventDate: dbDay(input.eventDate),
          slotUnit: { in: units },
        },
      });

      if (existingLocks.length > 0) {
        throw new BookingConflictError(
          `This hall is already booked or on hold for ${input.eventDate} (${existingLocks
            .map((l) => l.slotUnit)
            .join(" & ")}).`
        );
      }

      const booking = await tx.booking.create({
        data: {
          venueId: input.venueId,
          hallId: input.hallId,
          customerId: typeof input.customerId === "string" ? input.customerId : await input.customerId(tx),
          packageId: input.packageId ?? null,
          customerName: input.customerName ?? null,
          referenceCode: generateReferenceCode(),
          eventDate: dbDay(input.eventDate),
          timeSlot: input.timeSlot,
          customStartTime: input.customStartTime ?? null,
          customEndTime: input.customEndTime ?? null,
          eventType: input.eventType,
          guestCount: input.guestCount,
          status: input.status,
          isBlockedDate: input.isBlockedDate ?? false,
          source: input.source,
          holdExpiresAt: input.holdExpiresAt ?? null,
          rentAmount: input.rentAmount,
          addonsJson: input.addonsJson ?? {},
          discountAmount: input.discountAmount ?? 0,
          vatAmount: input.vatAmount ?? 0,
          totalRentPayable: input.totalRentPayable,
          securityDepositRequired: input.securityDepositRequired ?? 0,
          notes: input.notes ?? null,
          representativeName: input.representativeName ?? null,
          representativePhone: input.representativePhone ?? null,
          videoCallRequested: input.videoCallRequested ?? false,
          priceBreakdownJson: input.priceBreakdownJson,
          refundPolicyJson: input.refundPolicyJson,
          policyAcceptedAt: input.policyAcceptedAt ?? null,
          consentAt: input.consentAt,
          consentVersion: input.consentVersion,
          instalmentPlanJson: input.instalmentPlanJson ?? [],
          payments: input.advance
            ? {
                create: {
                  venueId: input.venueId,
                  receiptNumber: generateReceiptNumber(),
                  category: "RENT_ADVANCE",
                  ...input.advance,
                },
              }
            : undefined,
        },
        include: {
          hall: true,
          customer: true,
          venue: true,
        },
      });

      if (needsLock) {
        for (const slotUnit of units) {
          await tx.hallSlotLock.create({
            data: {
              hallId: input.hallId,
              eventDate: dbDay(input.eventDate),
              slotUnit,
              bookingId: booking.id,
            },
          });
        }
        await closeWaitlistEntry(tx, {
          hallId: input.hallId,
          eventDate: input.eventDate,
          phone: booking.customer.phone,
        });
      }

      return booking;
    }, TX_OPTIONS);
  } catch (err) {
    throw toConflictError(err);
  }
}

type BookingStatus = "PENDING" | "ON_HOLD" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REJECTED";
/** Finished, cancelled and rejected bookings stay as they are. */
const NEXT_STATUSES: Partial<Record<BookingStatus, BookingStatus[]>> = {
  PENDING: ["ON_HOLD", "CONFIRMED", "REJECTED", "CANCELLED"],
  ON_HOLD: ["CONFIRMED", "REJECTED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
};

export async function updateBookingStatusOrScheduleWithLock(params: {
  bookingId: string;
  venueId: string;
  status?: "PENDING" | "ON_HOLD" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REJECTED";
  holdHours?: number;
  eventDate?: string;
  timeSlot?: TimeSlotType;
  hallId?: string;
  notes?: string;
  cancelReason?: CancelReason;
  /** Date change caused by a disaster: free when the agreed rules say so. */
  disaster?: boolean;
  /** The new total staff saw and confirmed. */
  acceptedTotal?: number;
}) {
  await expireStaleHolds();
  try {
    return await prisma.$transaction(async (tx) => {
      // Row lock: concurrent edits and hold expiry of the same booking wait their turn.
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${params.bookingId} FOR UPDATE`;
      const existing = await tx.booking.findFirst({
        where: { id: params.bookingId, venueId: params.venueId },
        include: { hall: true, customer: true, venue: true, package: true, payments: true },
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      const nextStatus: BookingStatus = params.status ?? (existing.status as BookingStatus);
      const nextDate = params.eventDate ?? existing.eventDate;
      const nextSlot = (params.timeSlot ?? existing.timeSlot) as TimeSlotType;
      const nextHallId = params.hallId ?? existing.hallId;

      // Ensure target hall belongs to the SAME tenant venue
      const targetHall = await tx.hall.findFirst({
        where: { id: nextHallId, venueId: params.venueId },
      });
      if (!targetHall) {
        throw new Error("HALL_NOT_FOUND");
      }

      const policy = parsePolicy(existing.refundPolicyJson);
      const moved =
        nextDate !== existing.eventDate || nextSlot !== existing.timeSlot || nextHallId !== existing.hallId;
      const allowedNext = NEXT_STATUSES[existing.status as BookingStatus] ?? [];
      if (nextStatus !== existing.status && !allowedNext.includes(nextStatus)) {
        throw new RuleError(`A ${existing.status} booking cannot be changed to ${nextStatus}.`);
      }
      if (moved && !allowedNext.length) throw new RuleError(`A ${existing.status} booking cannot be moved.`);
      if (nextStatus === "COMPLETED" && nextDate > todayInDhaka()) {
        throw new RuleError("This event has not happened yet.");
      }
      let pricing = {};
      if (moved && !existing.isBlockedDate && !(params.disaster && policy?.freeDisasterReschedule)) {
        // Move by the difference between the two list prices, so a negotiated discount is kept.
        const addons = (existing.addonsJson ?? {}) as PricingAddons;
        const price = (hall: typeof targetHall, eventDate: string, timeSlot: TimeSlotType) =>
          calculateBookingEstimate({
            hall,
            venue: existing.venue,
            eventDate,
            timeSlot,
            packageItem:
              existing.package?.slotType === timeSlot &&
              (!existing.package.hallId || existing.package.hallId === hall.id)
                ? existing.package
                : null,
            addons,
          });
        const before = price(existing.hall, existing.eventDate, existing.timeSlot as TimeSlotType);
        const after = price(targetHall, nextDate, nextSlot);
        const oldTotal = existing.totalRentPayable;
        const newTotal = Math.max(0, oldTotal + after.totalRentPayable - before.totalRentPayable);
        if (newTotal !== oldTotal) {
          if (params.acceptedTotal !== newTotal) throw new PriceChangeError(oldTotal, newTotal);
          const vatAmount = Math.max(0, existing.vatAmount + after.vatAmount - before.vatAmount);
          pricing = {
            totalRentPayable: newTotal,
            vatAmount,
            rentAmount: Math.max(0, existing.rentAmount + after.adjustedBaseRent - before.adjustedBaseRent),
            priceBreakdownJson: adjustBreakdown(
                readBreakdown(existing),
                newTotal,
                vatAmount,
                `Date changed to ${nextDate} (${nextSlot})`,
                `তারিখ পরিবর্তন: ${nextDate} (${nextSlot === "DAY" ? "দিন" : nextSlot === "NIGHT" ? "রাত" : "সারাদিন"})`
            ),
          };
        }
      }

      let cancellation = {};
      if (nextStatus !== "CANCELLED") {
        cancellation = { cancelReason: null, refundDueAmount: null };
      } else if (existing.status !== "CANCELLED") {
        const reason = params.cancelReason ?? "CUSTOMER";
        const { rentPaid } = computeBookingLedger(
          existing.totalRentPayable,
          existing.securityDepositRequired,
          existing.payments
        );
        const percent = policy && refundPercent(policy, reason, daysBetween(todayInDhaka(), existing.eventDate));
        cancellation = {
          cancelReason: reason,
          refundDueAmount: percent === null ? null : Math.round((Math.max(0, rentPaid) * percent) / 100),
        };
      }

      const nextUnits = getSlotUnitsForTimeSlot(nextSlot);
      // A completed event keeps its slot, so the same day cannot be sold twice.
      const shouldHoldLock = ["ON_HOLD", "CONFIRMED", "COMPLETED"].includes(nextStatus);

      // Clear existing locks owned by this booking before re-acquiring
      await tx.hallSlotLock.deleteMany({
        where: { bookingId: existing.id },
      });

      if (shouldHoldLock) {
        const conflicting = await tx.hallSlotLock.findMany({
          where: {
            hallId: nextHallId,
            eventDate: dbDay(nextDate),
            slotUnit: { in: nextUnits },
          },
        });
        if (conflicting.length > 0) {
          throw new BookingConflictError(
            `Target hall & date (${nextDate}) is already locked for ${conflicting
              .map((c) => c.slotUnit)
              .join(" & ")}.`
          );
        }
        for (const slotUnit of nextUnits) {
          await tx.hallSlotLock.create({
            data: {
              hallId: nextHallId,
              eventDate: dbDay(nextDate),
              slotUnit,
              bookingId: existing.id,
            },
          });
        }
        await closeWaitlistEntry(tx, {
          hallId: nextHallId,
          eventDate: nextDate,
          phone: existing.customer.phone,
        });
      }
      if (["ON_HOLD", "CONFIRMED"].includes(existing.status) && (moved || !shouldHoldLock)) {
        await offerFreedSlots(tx, existing.hallId, existing.eventDate);
      }

      const holdExpiresAt =
        nextStatus !== "ON_HOLD"
          ? null
          : existing.status === "ON_HOLD" && !params.holdHours
            ? existing.holdExpiresAt // moving the date does not restart the clock
            : new Date(Date.now() + (params.holdHours || targetHall.holdHours) * 60 * 60 * 1000);

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          hallId: nextHallId,
          eventDate: dbDay(nextDate),
          timeSlot: nextSlot,
          holdExpiresAt,
          ...pricing,
          ...cancellation,
          notes: params.notes !== undefined ? params.notes : existing.notes,
        },
        include: { hall: true, customer: true, venue: true },
      });

      return updated;
    }, TX_OPTIONS);
  } catch (err) {
    throw toConflictError(err);
  }
}
