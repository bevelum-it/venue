import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceLines } from "@/components/PriceLines";
import { ReceiptPrintActions } from "@/components/ReceiptPrintActions";
import { addDaysTo, describePolicy, parsePolicy, slotHours } from "@/lib/booking-rules";
import { formatBdt, getAppUrl, toBanglaDigits } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { dateInDhaka, readBreakdown, todayInDhaka } from "@/lib/pricing";

import { isTrackingToken } from "@/lib/tracking-token";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "কোটেশন", robots: { index: false } };

const SLOT_BN: Record<string, string> = { DAY: "দিন", NIGHT: "রাত", FULL_DAY: "সারাদিন", CUSTOM: "সারাদিন" };

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ ref }, { token }] = await Promise.all([params, searchParams]);
  const booking = await prisma.booking.findUnique({
    where: { referenceCode: ref },
    include: { venue: true, hall: true, customer: { select: { name: true } } },
  });
  if (!booking || !isTrackingToken(booking, token) || booking.isBlockedDate) notFound();

  const validUntil = addDaysTo(dateInDhaka(booking.createdAt), booking.venue.quoteValidDays);
  const waiting = booking.status === "PENDING";
  const closed = booking.status === "CANCELLED" || booking.status === "REJECTED";
  const expired = closed || (waiting && todayInDhaka() > validUntil);
  const policy = parsePolicy(booking.refundPolicyJson);
  const plate = booking.hall.plateCostEstimate;
  const shareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${booking.venue.nameBn || booking.venue.name} - কোটেশন\nতারিখ: ${booking.eventDate} (${SLOT_BN[booking.timeSlot]}, বাংলাদেশ সময়)\nমোট ভাড়া: ${formatBdt(booking.totalRentPayable)}\n${getAppUrl()}/quote/${ref}?token=${token}`
  )}`;

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8 font-bn">
      <div className="mx-auto max-w-2xl">
        <ReceiptPrintActions whatsappUrl={shareUrl} />
        <article className="print-container space-y-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-800 shadow-md sm:p-8">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-800 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{booking.venue.nameBn || booking.venue.name}</h1>
              <p className="mt-1 text-slate-600">{booking.venue.address}</p>
              <p className="text-slate-600">ফোন: {booking.venue.phone}</p>
            </div>
            <div className="text-right">
              <div className="font-bold text-brand-800">কোটেশন</div>
              <div className="font-mono text-xs">{booking.referenceCode}</div>
              {waiting && <div className="mt-1 text-xs">মেয়াদ: {validUntil} পর্যন্ত (বাংলাদেশ সময়)</div>}
            </div>
          </header>

          {expired ? (
            <p className="rounded-xl bg-rose-50 p-3 font-semibold text-rose-700">
              এই কোটেশনের মেয়াদ শেষ বা বুকিংটি বাতিল হয়েছে। নতুন দামের জন্য হলে যোগাযোগ করুন।
            </p>
          ) : (
            waiting && (
              <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
                এটি শুধু দামের হিসাব। হল নিশ্চিত না করা পর্যন্ত তারিখ আটকে রাখা হয়নি।
              </p>
            )
          )}

          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {[
              ["গ্রাহক", booking.customerName ?? booking.customer.name],
              ["হল", booking.hall.nameBn || booking.hall.name],
              ["তারিখ (বাংলাদেশ)", booking.eventDate],
              ["সময় (বাংলাদেশ)", `${SLOT_BN[booking.timeSlot]}, ${slotHours(booking.hall, booking.timeSlot)}`],
              ["অতিথি", `${toBanglaDigits(booking.guestCount)} জন`],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-b border-slate-100 pb-1">
                <dt className="text-slate-500">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <section className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-brand-900">
            <PriceLines breakdown={readBreakdown(booking)} lang="bn" />
          </section>

          <section className="space-y-1">
            <div className="flex justify-between gap-3">
              <span>ফেরতযোগ্য জামানত (ভাড়ার বাইরে)</span>
              <strong>{formatBdt(booking.securityDepositRequired)}</strong>
            </div>
            {plate && (
              <div className="flex justify-between gap-3 text-slate-600">
                <span>
                  খাবারের আনুমানিক খরচ ({formatBdt(plate)} × {booking.guestCount} জন), ভাড়ার মধ্যে নেই
                </span>
                <strong>{formatBdt(plate * booking.guestCount)}</strong>
              </div>
            )}
          </section>

          <section>
            <h2 className="font-bold text-slate-900">বাতিল ও ফেরতের নিয়ম</h2>
            {policy ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {describePolicy(policy, "bn").map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1">হল এখনো লিখিত নিয়ম দেয়নি। টাকা দেওয়ার আগে হলের কাছে জেনে নিন।</p>
            )}
          </section>
        </article>
      </div>
    </div>
  );
}
