import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import {
  computeBookingLedger,
  PAYMENT_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/ledger";
import { buildWhatsAppUrl, formatBdt, getAppUrl } from "@/lib/phone";
import { PriceLines } from "@/components/PriceLines";
import { dateTimeInDhaka, readBreakdown } from "@/lib/pricing";
import { ReceiptPrintActions } from "@/components/ReceiptPrintActions";

import { isTrackingToken, trackingToken } from "@/lib/tracking-token";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ receiptNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { receiptNumber } = await params;
  const { token } = await searchParams;
  const session = await getSession();

  const payment = await prisma.paymentTransaction.findUnique({
    where: { receiptNumber },
    include: {
      venue: true,
      booking: {
        include: {
          hall: true,
          customer: true,
          payments: { select: { category: true, amount: true, reversesId: true } },
        },
      },
    },
  });

  if (!payment) {
    notFound();
  }

  const authorizedStaff =
    session &&
    (session.role === "SUPER_ADMIN" || session.venueId === payment.venueId);
  const authorizedCustomer = isTrackingToken(payment.booking, token);

  if (!authorizedStaff && !authorizedCustomer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">রসিদ দেখতে যাচাই করুন / Receipt Verification Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            বুকিং রেফারেন্স ও ফোন নম্বর দিয়ে ট্র্যাকিং পেজ থেকে রসিদটি খুলুন। Open the booking tracker with your booking reference and phone number to access receipt{" "}
<strong className="font-mono">{receiptNumber}</strong>.
          </p>
          <Link
            href="/track"
            className="mt-5 inline-flex rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
          >
            ট্র্যাকিং পেজে যান / Verify on Track Page
</Link>
        </div>
      </div>
    );
  }

  const ledger = computeBookingLedger(
    payment.booking.totalRentPayable,
    payment.booking.securityDepositRequired,
    payment.booking.payments,
    payment.booking.status
  );

  const appUrl = getAppUrl();
  const whatsappUrl = buildWhatsAppUrl(
    payment.booking.customer.phone,
    `Official Payment Receipt (${payment.receiptNumber})\nVenue: ${payment.venue.name}\nBooking Ref: ${payment.booking.referenceCode}\nAmount: BDT ${payment.amount.toLocaleString()}\nType: ${PAYMENT_CATEGORY_LABELS[payment.category]?.en || payment.category}\nView/Download PDF: ${appUrl}/receipt/${payment.receiptNumber}?token=${trackingToken(payment.bookingId)}`
  );

  const cat = PAYMENT_CATEGORY_LABELS[payment.category] || {
    en: payment.category,
    bn: payment.category,
  };
  const meth = PAYMENT_METHOD_LABELS[payment.method] || {
    en: payment.method,
    bn: payment.method,
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <div className="no-print mb-4 flex items-center justify-between text-xs text-slate-600">
          <Link href={`/track?ref=${payment.booking.referenceCode}&token=${trackingToken(payment.bookingId)}`} className="font-semibold hover:underline">
            ← বুকিংয়ে ফিরুন / Back to Booking
</Link>
          {authorizedStaff && (
            <Link href="/dashboard/finance" className="font-semibold text-brand-700 hover:underline">
              Finance Ledger
            </Link>
          )}
        </div>

        <ReceiptPrintActions whatsappUrl={whatsappUrl} />

        {/* Printable Bilingual Receipt Sheet */}
        <article className="print-container rounded-2xl border border-slate-200 bg-white p-8 shadow-md">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-800 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{payment.venue.name}</h1>
              {payment.venue.nameBn && (
                <p className="font-bn text-lg font-medium text-brand-800">
                  {payment.venue.nameBn}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-600">{payment.venue.address}</p>
              <p className="text-xs text-slate-600">Phone / ফোন: {payment.venue.phone}</p>
            </div>
            <div className="text-right">
              <div className="inline-block rounded-lg bg-brand-800 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                Money Receipt / টাকা জমার রসিদ
              </div>
              <div className="mt-2 font-mono text-sm font-bold text-slate-900">
                #{payment.receiptNumber}
              </div>
              <div className="text-xs text-slate-500">
                Date / তারিখ: {dateTimeInDhaka(payment.paidAt)}
              </div>
            </div>
          </div>

          {/* Customer & Booking Details */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Received From / গ্রাহকের তথ্য
              </div>
              <div className="mt-1 font-bold text-slate-900">
                {payment.booking.customerName ?? payment.booking.customer.name}
              </div>
              <div className="text-xs text-slate-600">{payment.booking.customer.phone}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Event Details / অনুষ্ঠানের তথ্য
              </div>
              <div className="mt-1 font-bold text-slate-900">{payment.booking.hall.name}</div>
              <div className="text-xs text-slate-600">
                {payment.booking.eventDate} ({payment.booking.timeSlot}, Bangladesh time) · Ref:{" "}
                <span className="font-mono font-semibold">{payment.booking.referenceCode}</span>
              </div>
            </div>
          </div>

          {/* Payment Box */}
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-900 text-left text-xs uppercase text-white">
                <tr>
                  <th className="px-4 py-3">Description / বিবরণ</th>
                  <th className="px-4 py-3">Method / মাধ্যম</th>
                  <th className="px-4 py-3 text-right">Amount / পরিমাণ</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-200">
                  <td className="px-4 py-4">
                    {payment.reversesId && (
                      <div className="font-semibold text-rose-700">Correction / সংশোধন</div>
                    )}
                    <div className="font-semibold text-slate-900">{cat.en}</div>
                    <div className="font-bn text-xs text-slate-600">{cat.bn}</div>
                    {payment.notes && (
                      <div className="mt-1 text-xs text-slate-500">Note: {payment.notes}</div>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-medium text-slate-800">{meth.en}</div>
                    <div className="font-bn text-xs text-slate-500">{meth.bn}</div>
                    {payment.transactionRef && (
                      <div className="font-mono text-[11px] text-slate-500">
                        Ref: {payment.transactionRef}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 text-right text-lg font-bold text-brand-800">
                    {formatBdt(payment.reversesId ? -payment.amount : payment.amount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 p-4 text-xs text-slate-800">
            <div className="mb-1.5 font-bold text-slate-900">Price details / দামের বিবরণ</div>
            <PriceLines breakdown={readBreakdown(payment.booking)} lang="both" />
          </div>

          {/* Reconciliation Summary (Rent vs Deposit kept strictly separate) */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 space-y-1.5">
              <div className="font-bold text-brand-900">Rent Balance / ভাড়ার হিসাব</div>
              <div className="flex justify-between">
                <span>Total Rent (মোট ভাড়া)</span>
                <strong>{formatBdt(ledger.totalRentPayable)}</strong>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Total Rent Paid (মোট পরিশোধিত)</span>
                <strong>{formatBdt(ledger.rentPaid)}</strong>
              </div>
              <div className="flex justify-between border-t border-brand-200 pt-1 text-rose-700">
                <span>Remaining Rent Due (বকেয়া ভাড়া)</span>
                <strong>{formatBdt(ledger.rentDue)}</strong>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <div className="font-bold text-slate-900">Security Deposit / সিকিউরিটি ডিপোজিট</div>
              <div className="flex justify-between">
                <span>Required (নির্ধারিত জামানত)</span>
                <strong>{formatBdt(ledger.securityDepositRequired)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Held (জমা আছে)</span>
                <strong>{formatBdt(ledger.depositHeld)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Refunded (ফেরত দেওয়া হয়েছে)</span>
                <strong>{formatBdt(ledger.depositRefunded)}</strong>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-10 flex items-end justify-between border-t border-slate-200 pt-6 text-xs text-slate-500">
            <div>
              <p>Recorded by / গ্রহণকারী: <strong className="text-slate-700">{payment.recordedByName || "Venue Staff"}</strong></p>
              <p className="mt-1">টাকা সরাসরি হলকে দেওয়া হয়েছে। Payment paid directly to {payment.venue.name}.</p>
              <p className="text-[10px] text-slate-400">Powered by VenueFlow · Bevelum IT</p>
            </div>
            <div className="w-40 border-t border-slate-400 pt-1 text-center font-medium text-slate-700">
              অনুমোদিত স্বাক্ষর / Signature
</div>
          </div>
        </article>
      </div>
    </div>
  );
}
