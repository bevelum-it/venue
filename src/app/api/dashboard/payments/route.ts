import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, AuthError, FINANCE_ROLES, PAYMENT_RECORD_ROLES, requireVenueRole, UserRole } from "@/lib/auth";
import { computeBookingLedger, generateReceiptNumber, PAYMENT_CATEGORY_LABELS } from "@/lib/ledger";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { MAX_INT } from "@/lib/hall-fields";
import { dateInDhaka, todayInDhaka } from "@/lib/pricing";
import { handleApiError } from "@/lib/api-utils";
import { trackingToken } from "@/lib/tracking-token";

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
          reversedBy: { select: { receiptNumber: true } },
        },
        orderBy: { paidAt: "desc" },
      }),
      prisma.booking.findMany({
        where: {
          venueId: session.venueId,
          isBlockedDate: false,
          // Cancelled bookings stay listed while money may still have to go back.
          OR: [{ status: { notIn: ["CANCELLED", "REJECTED"] } }, { payments: { some: {} } }],
        },
        include: {
          hall: { select: { name: true } },
          customer: { select: { name: true, phone: true } },
          payments: { select: { category: true, amount: true, reversesId: true } },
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
      customerName: b.customerName ?? b.customer.name,
      customerPhone: b.customer.phone,
      refundDueAmount: b.refundDueAmount,
      ledger: computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments, b.status),
    }));

    return NextResponse.json({
      payments: payments.map((p) => ({
        ...p,
        receiptUrl: `/receipt/${p.receiptNumber}`,
        whatsappReceiptUrl: buildWhatsAppUrl(
          p.booking.customer.phone,
          `Payment Receipt ${p.receiptNumber} from ${session.venueName}\nBooking Ref: ${p.booking.referenceCode}\nAmount: BDT ${p.amount.toLocaleString()}\nType: ${p.category}\nMethod: ${p.method}\nDownload PDF Receipt: ${appUrl}/receipt/${p.receiptNumber}?token=${trackingToken(p.bookingId)}`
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
    if (body.reversesId) return await reversePayment(session, body);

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
      "RENT_REFUND",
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
    if (dateInDhaka(paidAt) > todayInDhaka()) {
      return NextResponse.json({ error: "The payment date is in the future." }, { status: 400 });
    }
    if (!validCategories.includes(category) || !validMethods.includes(method) || amount <= 0 || amount > MAX_INT) {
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
      // Row lock: two entries at once must not both see the same balance.
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${booking.id} FOR UPDATE`;
      const { refundDueAmount, status, totalRentPayable } = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
      const payments = await tx.paymentTransaction.findMany({ where: { bookingId: booking.id } });
      const { depositHeld, rentPaid, rentRefunded, rentDue } = computeBookingLedger(
        totalRentPayable,
        booking.securityDepositRequired,
        payments
      );
      if (category === "RENT_REFUND" || category === "DEPOSIT_REFUND") {
        // After a cancellation the agreed rules set the limit; otherwise only paid rent can go back.
        const rentLimit = Math.min(rentPaid, refundDueAmount === null ? rentPaid : refundDueAmount - rentRefunded);
        if (category === "RENT_REFUND" && amount > rentLimit) {
          throw new AuthError(`Cannot refund more rent than ৳${Math.max(0, rentLimit)}.`, 400);
        }
        if (category === "DEPOSIT_REFUND" && amount > depositHeld) {
          throw new AuthError(`Cannot refund more than held security deposit (৳${depositHeld}).`, 400);
        }
      } else if (status === "CANCELLED" || status === "REJECTED") {
        throw new AuthError(`This booking is ${status.toLowerCase()}. Only refunds can be recorded.`, 400);
      } else if (category === "SECURITY_DEPOSIT") {
        const left = booking.securityDepositRequired - depositHeld;
        if (booking.securityDepositRequired > 0 && amount > left) {
          throw new AuthError(`Only ৳${Math.max(0, left)} of the security deposit is left to collect.`, 400);
        }
      } else if (amount > rentDue) {
        throw new AuthError(`Only ৳${rentDue} of rent is due.`, 400);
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
      `Assalamu Alaikum ${booking.customerName ?? booking.customer.name}, BDT ${amount.toLocaleString()} (${PAYMENT_CATEGORY_LABELS[category].en}) ${category.endsWith("_REFUND") ? "paid back by" : "received at"} ${booking.venue.name}. Receipt: ${receiptNumber}\nView PDF: ${appUrl}/receipt/${receiptNumber}?token=${trackingToken(booking.id)}`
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

/** Money records are never edited or deleted. A mistake is cancelled by an equal, opposite entry. */
async function reversePayment(
  session: { venueId: string; userId: string; name: string; role: UserRole },
  body: { reversesId?: unknown; notes?: unknown }
) {
  if (!FINANCE_ROLES.includes(session.role)) {
    throw new AuthError("You do not have permission for this action", 403);
  }
  const reason = String(body.notes || "").trim().slice(0, 300);
  if (!reason) throw new AuthError("Write why this entry is wrong.", 400);

  const original = await prisma.paymentTransaction.findFirst({
    where: { id: String(body.reversesId), venueId: session.venueId },
    include: { booking: true },
  });
  if (!original) throw new AuthError("Payment not found in your venue.", 404);
  if (original.reversesId) throw new AuthError("A correction cannot be corrected. Record the payment again.", 400);

  const payment = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${original.bookingId} FOR UPDATE`;
    const payments = await tx.paymentTransaction.findMany({ where: { bookingId: original.bookingId } });
    if (payments.some((p) => p.reversesId === original.id)) {
      throw new AuthError("This entry is already corrected.", 409);
    }
    const after = computeBookingLedger(original.booking.totalRentPayable, 0, [
      ...payments,
      { category: original.category, amount: original.amount, reversesId: original.id },
    ]);
    if (after.depositHeld < 0 || after.rentPaid < 0) {
      throw new AuthError("Money from this entry was already refunded. Correct the refund first.", 400);
    }
    return tx.paymentTransaction.create({
      data: {
        venueId: session.venueId,
        bookingId: original.bookingId,
        receiptNumber: generateReceiptNumber(),
        category: original.category,
        amount: original.amount,
        method: original.method,
        reversesId: original.id,
        recordedByName: session.name,
        notes: `Correction of ${original.receiptNumber}: ${reason}`,
      },
    });
  });

  await prisma.auditLog.create({
    data: {
      venueId: session.venueId,
      actorId: session.userId,
      actorName: session.name,
      action: "PAYMENT_CORRECTED",
      targetType: "PaymentTransaction",
      targetId: original.id,
      details: `${original.receiptNumber} (BDT ${original.amount}) cancelled by ${payment.receiptNumber}: ${reason}`,
    },
  });
  return NextResponse.json({ payment }, { status: 201 });
}
