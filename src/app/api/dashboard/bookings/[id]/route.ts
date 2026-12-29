import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { CANCEL_REASONS } from "@/lib/booking-rules";
import { updateBookingStatusOrScheduleWithLock } from "@/lib/booking-engine";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { isCalendarDate, isTimeSlot, TimeSlotType, todayInDhaka } from "@/lib/pricing";
import { wholeNumber } from "@/lib/hall-fields";
import { trackingToken } from "@/lib/tracking-token";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireVenueRole(BOOKING_ROLES);
    const { id } = await context.params;
    const body = await req.json();

    const allowedStatuses = [
      "PENDING",
      "ON_HOLD",
      "CONFIRMED",
      "COMPLETED",
      "CANCELLED",
      "REJECTED",
    ];
    if (body.status && !allowedStatuses.includes(body.status)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    if (
      (body.eventDate && !isCalendarDate(String(body.eventDate))) ||
      (body.timeSlot && !isTimeSlot(String(body.timeSlot)))
    ) {
      return NextResponse.json({ error: "Invalid event date or time slot." }, { status: 400 });
    }

    if (body.eventDate && String(body.eventDate) < todayInDhaka()) {
      return NextResponse.json({ error: "The new date has already passed." }, { status: 400 });
    }
    if (body.cancelReason && !CANCEL_REASONS.includes(body.cancelReason)) {
      return NextResponse.json({ error: "Invalid cancellation reason." }, { status: 400 });
    }

    const updated = await updateBookingStatusOrScheduleWithLock({
      bookingId: id,
      venueId: session.venueId, // STRICT tenant scoping
      status: body.status,
      holdHours: wholeNumber(body.holdHours, "Hold hours", 1, 720, 0) || undefined,
      eventDate: body.eventDate ? String(body.eventDate) : undefined,
      timeSlot: body.timeSlot ? (String(body.timeSlot) as TimeSlotType) : undefined,
      hallId: body.hallId ? String(body.hallId) : undefined,
      notes: body.notes !== undefined ? String(body.notes) : undefined,
      cancelReason: body.cancelReason,
      disaster: body.disaster === true,
      acceptedTotal: body.acceptedTotal === undefined ? undefined : Number(body.acceptedTotal),
    });

    const appUrl = getAppUrl();
    const trackingUrl = `${appUrl}/track?ref=${updated.referenceCode}&token=${trackingToken(updated.id)}`;
    const whatsappCustomerUrl = buildWhatsAppUrl(
      updated.customer.whatsapp || updated.customer.phone,
      `Assalamu Alaikum ${updated.customerName ?? updated.customer.name},\nYour booking ${updated.referenceCode} at ${updated.venue.name} (${updated.hall.name}) on ${updated.eventDate} (${updated.timeSlot}, Bangladesh time) is now: ${updated.status}.\nTrack status & receipts: ${trackingUrl}`
    );

    if (body.status && ["CONFIRMED", "REJECTED", "ON_HOLD", "CANCELLED"].includes(body.status)) {
      await prisma.notificationLog.create({
        data: {
          venueId: session.venueId,
          bookingId: updated.id,
          channel: "WHATSAPP",
          recipient: updated.customer.phone,
          title: `Booking ${updated.status}`,
          message: `Booking ${updated.referenceCode} updated to ${updated.status} for ${updated.eventDate} (${updated.timeSlot}).`,
          whatsappUrl: whatsappCustomerUrl,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        venueId: session.venueId,
        actorId: session.userId,
        actorName: session.name,
        action: "BOOKING_UPDATED",
        targetType: "Booking",
        targetId: updated.id,
        details: `${updated.referenceCode} -> ${updated.status} (${updated.eventDate} ${updated.timeSlot}), rent BDT ${updated.totalRentPayable}${updated.cancelReason ? `, cancelled by ${updated.cancelReason}, refund due ${updated.refundDueAmount ?? "not agreed"}` : ""}${body.disaster === true ? ", disaster date change" : ""}`,
      },
    });

    return NextResponse.json({ booking: updated, whatsappCustomerUrl });
  } catch (err) {
    return handleApiError(err);
  }
}
