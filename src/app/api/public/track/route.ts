import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeBookingLedger } from "@/lib/ledger";
import { instalmentSchedule, parseInstalmentPlan, parsePolicy, slotHours } from "@/lib/booking-rules";
import { dateInDhaka, readBreakdown } from "@/lib/pricing";
import { buildWhatsAppUrl, toIntlPhone } from "@/lib/phone";
import { expireStaleHolds } from "@/lib/booking-engine";
import { isTrackingToken, trackingToken } from "@/lib/tracking-token";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await expireStaleHolds();

    const { searchParams } = new URL(req.url);
    const ref = (searchParams.get("ref") || "").trim().toUpperCase();
    const token = searchParams.get("token") || "";
    const phone = toIntlPhone(searchParams.get("phone") || "");

    if (!ref) {
      return NextResponse.json(
        { error: "Booking reference code is required." },
        { status: 400 }
      );
    }

    await rateLimit("track-ip", clientIp(req.headers), 100, 15 * 60);
    if (!token) await rateLimit("track-ref", ref, 10, 15 * 60);

    const booking = await prisma.booking.findUnique({
      where: { referenceCode: ref },
      include: {
        venue: {
          select: { name: true, nameBn: true, slug: true, phone: true, whatsapp: true, address: true, area: true, city: true, priceVisibility: true },
        },
        hall: {
          select: { name: true, nameBn: true, dayStart: true, dayEnd: true, nightStart: true, nightEnd: true, cleaningGapMinutes: true },
        },
        customer: { select: { name: true, phone: true } },
        payments: { orderBy: { paidAt: "desc" } },
      },
    });

    // Same answer for a wrong code and a wrong phone, so neither can be guessed separately.
    if (!booking || (!isTrackingToken(booking, token) && booking.customer.phone !== phone)) {
      return NextResponse.json(
        { error: "No booking found with that reference and phone number." },
        { status: 404 }
      );
    }

    const ledger = computeBookingLedger(
      booking.totalRentPayable,
      booking.securityDepositRequired,
      booking.payments, booking.status
    );

    // Halls that quote by hand decide first when the customer sees the price lines.
    const pricesShown = booking.venue.priceVisibility !== "QUOTE_ON_REQUEST" || booking.status !== "PENDING";

    return NextResponse.json({
      booking: {
        slotHours: slotHours(booking.hall, booking.timeSlot),
        breakdown: pricesShown ? readBreakdown(booking) : null,
        quoteUrl: pricesShown ? `/quote/${booking.referenceCode}?token=${trackingToken(booking.id)}` : null,
        policy: parsePolicy(booking.refundPolicyJson),
        cancelReason: booking.cancelReason,
        refundDueAmount: booking.refundDueAmount,
        instalments: ["ON_HOLD", "CONFIRMED"].includes(booking.status)
          ? instalmentSchedule(
              parseInstalmentPlan(booking.instalmentPlanJson),
              booking.totalRentPayable,
              booking.eventDate,
              dateInDhaka(booking.createdAt),
              ledger.rentPaid
            )
          : [],
        referenceCode: booking.referenceCode,
        status: booking.status,
        eventDate: booking.eventDate,
        timeSlot: booking.timeSlot,
        eventType: booking.eventType,
        guestCount: booking.guestCount,
        holdExpiresAt: booking.holdExpiresAt,
        customerName: booking.customerName ?? booking.customer.name,
        customerPhone: booking.customer.phone,
        venue: booking.venue,
        hall: booking.hall,
        whatsappVenueUrl: buildWhatsAppUrl(
          booking.venue.whatsapp || booking.venue.phone,
          `Hello ${booking.venue.name}, I am inquiring about my booking ${booking.referenceCode} on ${booking.eventDate}.`
        ),
        ledger,
        payments: booking.payments.map((p) => ({
          id: p.id,
          isReversal: Boolean(p.reversesId),
          receiptNumber: p.receiptNumber,
          category: p.category,
          amount: p.amount,
          method: p.method,
          transactionRef: p.transactionRef,
          paidAt: p.paidAt,
          receiptUrl: `/receipt/${p.receiptNumber}?token=${trackingToken(booking.id)}`,
        })),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
