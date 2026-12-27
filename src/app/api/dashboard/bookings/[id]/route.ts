import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { updateBookingStatusOrScheduleWithLock } from "@/lib/booking-engine";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { isCalendarDate, isTimeSlot, TimeSlotType } from "@/lib/pricing";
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

    const updated = await updateBookingStatusOrScheduleWithLock({
      bookingId: id,
      venueId: session.venueId, // STRICT tenant scoping
      status: body.status,
      holdHours: body.holdHours ? Number(body.holdHours) : undefined,
      eventDate: body.eventDate ? String(body.eventDate) : undefined,
      timeSlot: body.timeSlot ? (String(body.timeSlot) as TimeSlotType) : undefined,
      hallId: body.hallId ? String(body.hallId) : undefined,
      notes: body.notes !== undefined ? String(body.notes) : undefined,
    });

    const appUrl = getAppUrl();
    const trackingUrl = `${appUrl}/track?ref=${updated.referenceCode}&token=${updated.trackingToken}`;
    const whatsappCustomerUrl = buildWhatsAppUrl(
      updated.customer.whatsapp || updated.customer.phone,
      `Assalamu Alaikum ${updated.customer.name},\nYour booking ${updated.referenceCode} at ${updated.venue.name} (${updated.hall.name}) on ${updated.eventDate} (${updated.timeSlot}) is now: ${updated.status}.\nTrack status & receipts: ${trackingUrl}`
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
        details: `${updated.referenceCode} -> ${updated.status} (${updated.eventDate} ${updated.timeSlot})`,
      },
    });

    return NextResponse.json({ booking: updated, whatsappCustomerUrl });
  } catch (err) {
    return handleApiError(err);
  }
}
