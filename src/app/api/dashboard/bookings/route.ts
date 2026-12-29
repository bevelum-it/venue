import { BookingStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { expireStaleHolds } from "@/lib/booking-engine";
import { dbDay } from "@/lib/pricing";
import { trackingToken } from "@/lib/tracking-token";
import { computeBookingLedger } from "@/lib/ledger";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { getSlotUnitsForTimeSlot } from "@/lib/slots";
import { createStaffBooking } from "@/lib/staff-booking";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    await expireStaleHolds();

    const { searchParams } = new URL(req.url);
    const hallId = searchParams.get("hallId") || undefined;
    const status = Object.values(BookingStatus).find((s) => s === searchParams.get("status"));

    const bookings = await prisma.booking.findMany({
      where: {
        venueId: session.venueId, // STRICT tenant isolation
        ...(hallId ? { hallId } : {}),
        ...(status ? { status } : {}),
      },
      include: {
        hall: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, phone: true, whatsapp: true } },
        payments: { orderBy: { paidAt: "desc" } },
      },
      orderBy: [{ eventDate: "asc" }, { createdAt: "desc" }],
    });

    const pending = bookings.filter((b) => b.status === "PENDING");
    const locks = await prisma.hallSlotLock.findMany({
      where: {
        hallId: { in: pending.map((b) => b.hallId) },
        eventDate: { in: pending.map((b) => dbDay(b.eventDate)) },
      },
      select: { hallId: true, eventDate: true, slotUnit: true },
    });
    const locked = new Set(locks.map((l) => `${l.hallId}|${l.eventDate}|${l.slotUnit}`));

    const enriched = bookings.map((b) => ({
      ...b,
      // Someone else already has this slot, so staff must offer another date or the waitlist.
      conflict:
        b.status === "PENDING" &&
        getSlotUnitsForTimeSlot(b.timeSlot).some((u) => locked.has(`${b.hallId}|${b.eventDate}|${u}`)),
      quoteUrl: `${getAppUrl()}/quote/${b.referenceCode}?token=${trackingToken(b.id)}`,
      ledger: computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments, b.status),
      whatsappUrl: buildWhatsAppUrl(
        b.customer.whatsapp || b.customer.phone,
        `Assalamu Alaikum ${b.customerName ?? b.customer.name}, regarding your booking ${b.referenceCode} at ${session.venueName} (${b.hall.name}) on ${b.eventDate} (${b.timeSlot}, Bangladesh time). Current status: ${b.status}.`
      ),
    }));

    return NextResponse.json({ bookings: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(BOOKING_ROLES);
    const body = await req.json();
    if (!body.isBlockedDate && body.consent !== true) {
      return NextResponse.json({ error: "Confirm that the customer agreed to the terms and privacy policy." }, { status: 400 });
    }
    const booking = await createStaffBooking(session, body);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
