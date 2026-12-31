import { AuthError, SessionPayload } from "./auth";
import { createBookingWithLock } from "./booking-engine";
import { hallMaxGuests } from "./booking-rules";
import { PAYMENT_METHOD_LABELS } from "./ledger";
import { MAX_INT, wholeNumber } from "./hall-fields";
import { consentNow } from "./legal";
import { toIntlPhone } from "./phone";
import {
  calculateBookingEstimate,
  isCalendarDate,
  isTimeSlot,
  TimeSlotType,
  todayInDhaka,
  withAgreedTotal,
} from "./pricing";
import { prisma } from "./prisma";

/** One booking or blocked date entered by staff: walk-in, phone or notebook import. */
export async function createStaffBooking(
  session: SessionPayload & { venueId: string },
  body: Record<string, any>
) {
  const hallId = String(body.hallId || "").trim();
  const eventDate = String(body.eventDate || "").trim();
  const timeSlot = (body.timeSlot || "NIGHT") as TimeSlotType;
  const isBlockedDate = Boolean(body.isBlockedDate);
  const requestedStatus = isBlockedDate
    ? "CONFIRMED"
    : body.status === "ON_HOLD"
      ? "ON_HOLD"
      : "CONFIRMED";

  if (!hallId || !isCalendarDate(eventDate) || !isTimeSlot(timeSlot)) {
    throw new AuthError("Valid hall, time slot and event date (DD-MM-YYYY or YYYY-MM-DD) are required.", 400);
  }

  if (eventDate < todayInDhaka()) throw new AuthError("The event date has already passed.", 400);

  const [venue, hall] = await Promise.all([
    prisma.venue.findUnique({ where: { id: session.venueId } }),
    prisma.hall.findFirst({ where: { id: hallId, venueId: session.venueId } }),
  ]);

  if (!venue || !hall) {
    throw new AuthError("Hall not found in your venue.", 404);
  }

  const maxGuests = hallMaxGuests(hall);
  const guestCount = wholeNumber(body.guestCount, "Guests", 1, MAX_INT, Math.min(300, maxGuests));
  if (!isBlockedDate && guestCount > maxGuests) {
    throw new AuthError(`This hall holds up to ${maxGuests} guests.`, 400);
  }
  const advanceAmount = isBlockedDate ? 0 : Math.round(Number(body.advanceAmount) || 0);
  const advanceMethod = String(body.advanceMethod || "CASH");
  if (advanceAmount < 0 || !Object.hasOwn(PAYMENT_METHOD_LABELS, advanceMethod)) {
    throw new AuthError("Enter a valid advance amount and payment method.", 400);
  }

  let customerId: Parameters<typeof createBookingWithLock>[0]["customerId"];
  if (isBlockedDate) {
    const phone = toIntlPhone(venue.phone) ?? venue.phone;
    const internalCustomer = await prisma.customer.upsert({
      where: { venueId_phone: { venueId: session.venueId, phone } },
      update: {},
      create: {
        venueId: session.venueId,
        name: "Internal Maintenance / Block",
        phone,
        internalNotes: "System record for blocked venue dates.",
      },
    });
    customerId = internalCustomer.id;
  } else {
    const customerName = String(body.customerName || "").trim();
    const customerPhone = toIntlPhone(String(body.customerPhone || ""));
    if (!customerName || !customerPhone) {
      throw new AuthError("Customer name and a valid mobile number are required. Start numbers from abroad with +, such as +44.", 400);
    }
    customerId = async (tx) => {
      const customer = await tx.customer.upsert({
        where: { venueId_phone: { venueId: session.venueId, phone: customerPhone } },
        update: {
          name: customerName,
          email: body.customerEmail ? String(body.customerEmail).trim() : undefined,
        },
        create: {
          venueId: session.venueId,
          name: customerName,
          phone: customerPhone,
          whatsapp: customerPhone,
          email: body.customerEmail ? String(body.customerEmail).trim() : null,
        },
      });
      return customer.id;
    };
  }

  const addons = {
    outsideCatering: Number(body.outsideCatering) || 0,
    lighting: Number(body.lighting) || 0,
    decoration: Number(body.decoration) || 0,
    extraAcHours: Number(body.extraAcHours) || 0,
    overtimeHours: Number(body.overtimeHours) || 0,
    discountAmount: Number(body.discountAmount) || 0,
    optionalChargeIds: Array.isArray(body.optionalChargeIds) ? body.optionalChargeIds.map(String) : [],
  };
  const estimate = calculateBookingEstimate({
    hall,
    venue,
    eventDate,
    timeSlot,
    addons,
  });

  const customTotal =
    body.customTotalRent !== undefined && body.customTotalRent !== ""
      ? Math.round(Number(body.customTotalRent))
      : null;
  if (customTotal !== null && !(customTotal >= 0 && customTotal <= MAX_INT)) throw new AuthError("Enter a valid total rent.", 400);

  const breakdown = customTotal === null ? estimate.breakdown : withAgreedTotal(estimate.breakdown, customTotal);
  if (!isBlockedDate && advanceAmount > breakdown.total) {
    throw new AuthError(`The advance is more than the total rent (৳${breakdown.total}).`, 400);
  }

  if (breakdown.total > MAX_INT) throw new AuthError("The total is too large. Check the extra hours.", 400);

  const holdHours = wholeNumber(body.holdHours, "Hold hours", 1, 720, hall.holdHours);

  const booking = await createBookingWithLock({
    venueId: session.venueId,
    hallId: hall.id,
    customerId,
    customerName: isBlockedDate ? null : String(body.customerName || "").trim(),
    eventDate,
    timeSlot,
    customStartTime: body.customStartTime ? String(body.customStartTime) : null,
    customEndTime: body.customEndTime ? String(body.customEndTime) : null,
    eventType: isBlockedDate ? "MAINTENANCE_BLOCK" : String(body.eventType || "WEDDING"),
    guestCount: isBlockedDate ? 0 : guestCount,
    status: requestedStatus,
    isBlockedDate,
    source: isBlockedDate
      ? "ADMIN_BLOCK"
      : body.source === "PHONE"
        ? "PHONE"
        : "WALK_IN",
    holdExpiresAt:
      requestedStatus === "ON_HOLD"
        ? new Date(Date.now() + holdHours * 60 * 60 * 1000)
        : null,
    rentAmount: isBlockedDate ? 0 : estimate.adjustedBaseRent,
    discountAmount: isBlockedDate ? 0 : estimate.discountAmount,
    vatAmount: isBlockedDate ? 0 : breakdown.vatAmount,
    totalRentPayable: isBlockedDate ? 0 : breakdown.total,
    securityDepositRequired: isBlockedDate ? 0 : estimate.securityDepositRequired,
    addonsJson: addons,
    ...(isBlockedDate
      ? {}
      : {
          priceBreakdownJson: breakdown,
          refundPolicyJson: venue.refundPolicyJson ?? undefined,
          instalmentPlanJson: venue.instalmentPlanJson ?? undefined,
        }),
    advance: advanceAmount
      ? { amount: advanceAmount, method: advanceMethod, recordedByName: session.name }
      : null,
    ...(body.consent === true && !isBlockedDate ? consentNow() : {}),
    notes: body.notes ? String(body.notes).trim() : isBlockedDate ? "Blocked by staff" : null,
  });

  await prisma.auditLog.create({
    data: {
      venueId: session.venueId,
      actorId: session.userId,
      actorName: session.name,
      action: isBlockedDate ? "DATE_BLOCKED" : "BOOKING_CREATED",
      targetType: "Booking",
      targetId: booking.id,
      details: `${booking.referenceCode} (${hall.name}, ${eventDate} ${timeSlot}) — ${booking.status}${advanceAmount ? `, advance BDT ${advanceAmount}` : ""}`,
    },
  });

  return booking;
}
