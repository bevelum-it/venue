import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { buildWhatsAppUrl } from "./phone";
import { TimeSlotType, getDateTierInfo } from "./pricing";
import crypto from "crypto";

export class BookingConflictError extends Error {
  status = 409;
  constructor(message = "Selected hall and time slot is already booked or on hold.") {
    super(message);
    this.name = "BookingConflictError";
  }
}

export function getSlotUnitsForTimeSlot(timeSlot: TimeSlotType | string): ("DAY" | "NIGHT")[] {
  if (timeSlot === "DAY") return ["DAY"];
  if (timeSlot === "NIGHT") return ["NIGHT"];
  return ["DAY", "NIGHT"]; // FULL_DAY and CUSTOM lock both units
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

export function generateTrackingToken(): string {
  return crypto.randomBytes(16).toString("hex");
}

export async function expireStaleHolds(): Promise<number> {
  const stale = await prisma.booking.findMany({
    where: { status: "ON_HOLD", holdExpiresAt: { lte: new Date() } },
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
        where: { id: booking.id, status: "ON_HOLD", holdExpiresAt: { lte: new Date() } },
        data: {
          status: "CANCELLED",
          notes: booking.notes
            ? `${booking.notes}\n[Auto-expired temporary hold]`
            : "[Auto-expired temporary hold]",
        },
      });
      if (count === 0) return 0;

      await tx.hallSlotLock.deleteMany({ where: { bookingId: booking.id } });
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
            `Hello ${booking.customer.name}, your temporary hold for booking ${booking.referenceCode} on ${booking.eventDate} has expired.`
          ),
        },
      });
      return count;
    });
  }

  return expired;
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
      eventDate: { startsWith: prefix },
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
  customerId: string;
  packageId?: string | null;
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
  addonsJson?: string;
  discountAmount?: number;
  vatAmount?: number;
  totalRentPayable: number;
  securityDepositRequired?: number;
  notes?: string | null;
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
          eventDate: input.eventDate,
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
          customerId: input.customerId,
          packageId: input.packageId ?? null,
          referenceCode: generateReferenceCode(),
          trackingToken: generateTrackingToken(),
          eventDate: input.eventDate,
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
          addonsJson: input.addonsJson ?? "{}",
          discountAmount: input.discountAmount ?? 0,
          vatAmount: input.vatAmount ?? 0,
          totalRentPayable: input.totalRentPayable,
          securityDepositRequired: input.securityDepositRequired ?? 0,
          notes: input.notes ?? null,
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
              eventDate: input.eventDate,
              slotUnit,
              bookingId: booking.id,
            },
          });
        }
      }

      return booking;
    }, TX_OPTIONS);
  } catch (err) {
    throw toConflictError(err);
  }
}

export async function updateBookingStatusOrScheduleWithLock(params: {
  bookingId: string;
  venueId: string;
  status?: "PENDING" | "ON_HOLD" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REJECTED";
  holdHours?: number;
  eventDate?: string;
  timeSlot?: TimeSlotType;
  hallId?: string;
  notes?: string;
}) {
  await expireStaleHolds();
  try {
    return await prisma.$transaction(async (tx) => {
      // Row lock: concurrent edits and hold expiry of the same booking wait their turn.
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${params.bookingId} FOR UPDATE`;
      const existing = await tx.booking.findFirst({
        where: { id: params.bookingId, venueId: params.venueId },
        include: { hall: true, customer: true, venue: true },
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      type BookingStatus = "PENDING" | "ON_HOLD" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REJECTED";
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

      const nextUnits = getSlotUnitsForTimeSlot(nextSlot);
      const shouldHoldLock = nextStatus === "ON_HOLD" || nextStatus === "CONFIRMED";

      // Clear existing locks owned by this booking before re-acquiring
      await tx.hallSlotLock.deleteMany({
        where: { bookingId: existing.id },
      });

      if (shouldHoldLock) {
        const conflicting = await tx.hallSlotLock.findMany({
          where: {
            hallId: nextHallId,
            eventDate: nextDate,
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
              eventDate: nextDate,
              slotUnit,
              bookingId: existing.id,
            },
          });
        }
      }

      const holdExpiresAt =
        nextStatus === "ON_HOLD"
          ? new Date(Date.now() + (params.holdHours || 24) * 60 * 60 * 1000)
          : null;

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          hallId: nextHallId,
          eventDate: nextDate,
          timeSlot: nextSlot,
          holdExpiresAt,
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
