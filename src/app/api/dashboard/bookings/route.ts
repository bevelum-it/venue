import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { createBookingWithLock, expireStaleHolds } from "@/lib/booking-engine";
import { computeBookingLedger } from "@/lib/ledger";
import { buildWhatsAppUrl, isValidBdPhone, normalizeBdPhone } from "@/lib/phone";
import { calculateBookingEstimate, isCalendarDate, isTimeSlot, TimeSlotType } from "@/lib/pricing";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    await expireStaleHolds();

    const { searchParams } = new URL(req.url);
    const hallId = searchParams.get("hallId") || undefined;
    const status = searchParams.get("status") || undefined;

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

    const enriched = bookings.map((b) => ({
      ...b,
      ledger: computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments),
      whatsappUrl: buildWhatsAppUrl(
        b.customer.whatsapp || b.customer.phone,
        `Assalamu Alaikum ${b.customer.name}, regarding your booking ${b.referenceCode} at ${session.venueName} (${b.hall.name}) on ${b.eventDate} (${b.timeSlot}). Current status: ${b.status}.`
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
      return NextResponse.json(
        { error: "Valid hall, time slot and event date (YYYY-MM-DD) are required." },
        { status: 400 }
      );
    }

    const [venue, hall] = await Promise.all([
      prisma.venue.findUnique({ where: { id: session.venueId } }),
      prisma.hall.findFirst({ where: { id: hallId, venueId: session.venueId } }),
    ]);

    if (!venue || !hall) {
      return NextResponse.json({ error: "Hall not found in your venue." }, { status: 404 });
    }

    let customerId: string;
    if (isBlockedDate) {
      const internalCustomer = await prisma.customer.upsert({
        where: { venueId_phone: { venueId: session.venueId, phone: venue.phone } },
        update: {},
        create: {
          venueId: session.venueId,
          name: "Internal Maintenance / Block",
          phone: venue.phone,
          internalNotes: "System record for blocked venue dates.",
        },
      });
      customerId = internalCustomer.id;
    } else {
      const customerName = String(body.customerName || "").trim();
      const customerPhone = normalizeBdPhone(String(body.customerPhone || ""));
      if (!customerName || !isValidBdPhone(customerPhone)) {
        return NextResponse.json(
          { error: "Customer name and valid 11-digit BD mobile number are required." },
          { status: 400 }
        );
      }
      const customer = await prisma.customer.upsert({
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
      customerId = customer.id;
    }

    const estimate = calculateBookingEstimate({
      hall,
      venue,
      eventDate,
      timeSlot,
      addons: {
        outsideCatering: Number(body.outsideCatering) || 0,
        lighting: Number(body.lighting) || 0,
        decoration: Number(body.decoration) || 0,
        extraAcHours: Number(body.extraAcHours) || 0,
        overtimeHours: Number(body.overtimeHours) || 0,
        discountAmount: Number(body.discountAmount) || 0,
      },
    });

    const customTotal =
      body.customTotalRent !== undefined && body.customTotalRent !== ""
        ? Math.max(0, Math.round(Number(body.customTotalRent)) || 0)
        : null;

    const holdHours = Math.max(1, Number(body.holdHours) || 24);

    const booking = await createBookingWithLock({
      venueId: session.venueId,
      hallId: hall.id,
      customerId,
      eventDate,
      timeSlot,
      customStartTime: body.customStartTime ? String(body.customStartTime) : null,
      customEndTime: body.customEndTime ? String(body.customEndTime) : null,
      eventType: isBlockedDate ? "MAINTENANCE_BLOCK" : String(body.eventType || "WEDDING"),
      guestCount: isBlockedDate ? 0 : Math.max(10, Number(body.guestCount) || 300),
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
      vatAmount: isBlockedDate ? 0 : estimate.vatAmount,
      totalRentPayable: isBlockedDate ? 0 : customTotal ?? estimate.totalRentPayable,
      securityDepositRequired: isBlockedDate ? 0 : estimate.securityDepositRequired,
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
        details: `${booking.referenceCode} (${hall.name}, ${eventDate} ${timeSlot}) — ${booking.status}`,
      },
    });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
