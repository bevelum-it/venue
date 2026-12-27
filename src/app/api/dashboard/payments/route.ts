import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, AuthError, PAYMENT_RECORD_ROLES, requireVenueRole } from "@/lib/auth";
import { computeBookingLedger, generateReceiptNumber } from "@/lib/ledger";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const [payments, bookings] = await Promise.all([
      prisma.paymentTransaction.findMany({
        where: { venueId: session.venueId },
        include: {
          booking: {
            include: {
              hall: { select: { name: true } },
              customer: { select: { name: true, phone: true } },
            },
          },
        },
        orderBy: { paidAt: "desc" },
      }),
      prisma.booking.findMany({
        where: {
          venueId: session.venueId,
          isBlockedDate: false,
          status: { notIn: ["CANCELLED", "REJECTED"] },
        },
        include: {
          hall: { select: { name: true } },
          customer: { select: { name: true, phone: true } },
          payments: { select: { category: true, amount: true } },
        },
        orderBy: { eventDate: "asc" },
      }),
    ]);

    const appUrl = getAppUrl();

    const bookingBalances = bookings.map((b) => ({
      id: b.id,
      referenceCode: b.referenceCode,
      eventDate: b.eventDate,
      timeSlot: b.timeSlot,
      status: b.status,
      hallName: b.hall.name,
      customerName: b.customer.name,
      customerPhone: b.customer.phone,
      ledger: computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments),
    }));

    return NextResponse.json({
      payments: payments.map((p) => ({
        ...p,
        receiptUrl: `/receipt/${p.receiptNumber}`,
        whatsappReceiptUrl: buildWhatsAppUrl(
          p.booking.customer.phone,
          `Payment Receipt ${p.receiptNumber} from ${session.venueName}\nBooking Ref: ${p.booking.referenceCode}\nAmount: BDT ${p.amount.toLocaleString()}\nType: ${p.category}\nMethod: ${p.method}\nDownload PDF Receipt: ${appUrl}/receipt/${p.receiptNumber}?token=${p.booking.trackingToken}`
        ),
      })),
      bookingBalances,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(PAYMENT_RECORD_ROLES);
    const body = await req.json();

    const bookingId = String(body.bookingId || "");
    const category = String(body.category || "RENT_ADVANCE");
    const method = String(body.method || "CASH");
    const amount = Math.round(Number(body.amount) || 0);
    const transactionRef = body.transactionRef ? String(body.transactionRef).trim() : null;
    const notes = body.notes ? String(body.notes).trim() : null;

    const validCategories = [
      "RENT_ADVANCE",
      "RENT_PARTIAL",
      "RENT_FINAL",
      "SECURITY_DEPOSIT",
      "DEPOSIT_REFUND",
    ];
    const validMethods = [
      "CASH",
      "BANK_TRANSFER",
      "PAY_ORDER_CHEQUE",
      "BKASH_DIRECT",
      "NAGAD_DIRECT",
    ];

    const paidAt = body.paidAt ? new Date(body.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
      return NextResponse.json({ error: "Invalid payment date." }, { status: 400 });
    }
    if (!validCategories.includes(category) || !validMethods.includes(method) || amount <= 0) {
      return NextResponse.json(
        { error: "Valid payment category, method, and positive amount are required." },
        { status: 400 }
      );
    }

    // Strict tenant check
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, venueId: session.venueId },
      include: { customer: true, venue: true },
    });
    if (!booking) {
      return NextResponse.json({ error: "Booking not found in your venue." }, { status: 404 });
    }

    const receiptNumber = generateReceiptNumber();
    const payment = await prisma.$transaction(async (tx) => {
      if (category === "DEPOSIT_REFUND") {
        // Row lock: two refunds at once must not both see the full deposit.
        await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${booking.id} FOR UPDATE`;
        const payments = await tx.paymentTransaction.findMany({ where: { bookingId: booking.id } });
        const { depositHeld } = computeBookingLedger(
          booking.totalRentPayable,
          booking.securityDepositRequired,
          payments
        );
        if (amount > depositHeld) {
          throw new AuthError(`Cannot refund more than held security deposit (৳${depositHeld}).`, 400);
        }
      }
      return tx.paymentTransaction.create({
        data: {
          venueId: session.venueId,
          bookingId: booking.id,
          receiptNumber,
          category,
          amount,
          method,
          transactionRef,
          recordedByName: session.name,
          notes,
          paidAt,
        },
      });
    });

    const appUrl = getAppUrl();
    const whatsappUrl = buildWhatsAppUrl(
      booking.customer.phone,
      `Assalamu Alaikum ${booking.customer.name}, payment of BDT ${amount.toLocaleString()} (${category}) received at ${booking.venue.name}. Receipt: ${receiptNumber}\nView PDF: ${appUrl}/receipt/${receiptNumber}?token=${booking.trackingToken}`
    );

    await prisma.notificationLog.create({
      data: {
        venueId: session.venueId,
        bookingId: booking.id,
        channel: "WHATSAPP",
        recipient: booking.customer.phone,
        title: `Payment recorded (${receiptNumber})`,
        message: `BDT ${amount.toLocaleString()} recorded via ${method} for ${booking.referenceCode}.`,
        whatsappUrl,
      },
    });

    return NextResponse.json(
      {
        payment,
        receiptUrl: `/receipt/${receiptNumber}`,
        whatsappUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
