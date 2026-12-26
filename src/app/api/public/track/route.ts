import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeBookingLedger } from "@/lib/ledger";
import { buildWhatsAppUrl } from "@/lib/phone";
import { expireStaleHolds } from "@/lib/booking-engine";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await expireStaleHolds();

    const { searchParams } = new URL(req.url);
    const ref = (searchParams.get("ref") || "").trim().toUpperCase();
    const digits = (searchParams.get("digits") || "").replace(/\D/g, "");

    if (!ref) {
      return NextResponse.json(
        { error: "Booking reference code is required." },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { referenceCode: ref },
      include: {
        venue: {
          select: { name: true, nameBn: true, slug: true, phone: true, whatsapp: true, address: true, area: true, city: true },
        },
        hall: { select: { name: true, nameBn: true } },
        customer: { select: { name: true, phone: true } },
        payments: { orderBy: { paidAt: "desc" } },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "No booking found with that reference code." },
        { status: 404 }
      );
    }

    const last4 = booking.customer.phone.slice(-4);
    const verified = digits.length === 4 && digits === last4;
    const ledger = computeBookingLedger(
      booking.totalRentPayable,
      booking.securityDepositRequired,
      booking.payments
    );

    const maskedName = verified
      ? booking.customer.name
      : `${booking.customer.name.slice(0, 2)}***`;

    return NextResponse.json({
      verified,
      booking: {
        referenceCode: booking.referenceCode,
        status: booking.status,
        eventDate: booking.eventDate,
        timeSlot: booking.timeSlot,
        eventType: booking.eventType,
        guestCount: booking.guestCount,
        holdExpiresAt: booking.holdExpiresAt,
        customerName: maskedName,
        customerPhone: verified ? booking.customer.phone : `*******${last4}`,
        venue: booking.venue,
        hall: booking.hall,
        whatsappVenueUrl: buildWhatsAppUrl(
          booking.venue.whatsapp || booking.venue.phone,
          `Hello ${booking.venue.name}, I am inquiring about my booking ${booking.referenceCode} on ${booking.eventDate}.`
        ),
        ledger,
        // Receipts & detailed transaction refs only unlocked after verifying last 4 digits of phone
        payments: verified
          ? booking.payments.map((p) => ({
              id: p.id,
              receiptNumber: p.receiptNumber,
              category: p.category,
              amount: p.amount,
              method: p.method,
              transactionRef: p.transactionRef,
              paidAt: p.paidAt,
              receiptUrl: `/receipt/${p.receiptNumber}?digits=${digits}`,
            }))
          : [],
        paymentCount: booking.payments.length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
