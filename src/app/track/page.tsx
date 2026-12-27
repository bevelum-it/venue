"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  MessageCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { EVENT_LABELS, label, SLOT_LABELS, STATUS_LABELS } from "@/lib/i18n";
import { translateError } from "@/lib/i18n-errors";
import { useLang } from "@/lib/lang";
import { formatBdt } from "@/lib/phone";
import { describePolicy, type Instalment, type RefundPolicy } from "@/lib/booking-rules";
import { dateTimeInDhaka, type PriceBreakdown } from "@/lib/pricing";
import { PhoneInput } from "@/components/PhoneInput";
import { PriceLines } from "@/components/PriceLines";
import { PAYMENT_CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/ledger";

interface TrackedBooking {
  referenceCode: string;
  status: string;
  eventDate: string;
  timeSlot: string;
  eventType: string;
  guestCount: number;
  customerName: string;
  customerPhone: string;
  venue: { name: string; nameBn: string | null; slug: string; phone: string; area: string; city: string };
  hall: { name: string; nameBn: string | null };
  whatsappVenueUrl: string;
  slotHours: string;
  holdExpiresAt: string | null;
  breakdown: PriceBreakdown | null;
  quoteUrl: string | null;
  policy: RefundPolicy | null;
  cancelReason: string | null;
  refundDueAmount: number | null;
  instalments: Instalment[];
  ledger: {
    totalRentPayable: number;
    rentPaid: number;
    rentRefunded: number;
    rentDue: number;
    securityDepositRequired: number;
    depositHeld: number;
    depositRefunded: number;
  };
  payments: {
    id: string;
    receiptNumber: string;
    isReversal: boolean;
    category: string;
    amount: number;
    method: string;
    transactionRef: string | null;
    paidAt: string;
    receiptUrl: string;
  }[];
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  ON_HOLD: "bg-blue-100 text-blue-800 border-blue-200",
  CONFIRMED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  COMPLETED: "bg-slate-200 text-slate-800 border-slate-300",
  CANCELLED: "bg-rose-100 text-rose-800 border-rose-200",
  REJECTED: "bg-rose-100 text-rose-800 border-rose-200",
};

function HoldCountdown({ until }: { until: string }) {
  const { lang, L } = useLang();
  const [now, setNow] = useState(() => Date.now());
useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.floor((new Date(until).getTime() - now) / 60_000);
  const left =
    minutes < 1
      ? L("less than a minute", "এক মিনিটেরও কম সময়")
      : L(
          `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h ${minutes % 60}m`,
          `${Math.floor(minutes / 1440)} দিন ${Math.floor((minutes % 1440) / 60)} ঘণ্টা ${minutes % 60} মিনিট`
        );
  const deadline =
    lang === "bn"
      ? `${new Date(until).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })} (বাংলাদেশ সময়)`
      : dateTimeInDhaka(until);
return (
    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
      {L("This date is held for you for", "তারিখটি আপনার জন্য রাখা আছে আর")} <strong>{left}</strong>
      {L(` more. Pay the advance before ${deadline} to keep it.`, `। ${deadline}-এর মধ্যে অগ্রিম না দিলে অন্যরা নিতে পারবেন।`)}
</div>
  );
}

function TrackContent() {
  const { lang, L } = useLang();
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("ref") || "";
  const token = searchParams.get("token") || "";

  const [refCode, setRefCode] = useState(initialRef);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<TrackedBooking | null>(null);

  async function lookup(code: string, credential: { phone: string } | { token: string }) {
    if (!code.trim()) return;
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ ref: code.trim(), ...credential });
      const res = await fetch(`/api/public/track?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setBooking(null);
        setError(data.error || "No booking found");
        return;
      }
      setBooking(data.booking);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialRef && token) {
      lookup(initialRef, { token });
    }
  }, [initialRef, token]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-slate-900">{L("Track Your Booking", "আপনার বুকিং দেখুন")}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {L("Enter your booking reference and the phone number you booked with to see your status and receipts.", "বুকিং রেফারেন্স ও যে ফোন নম্বর দিয়ে বুক করেছেন তা দিন। অবস্থা ও রসিদ দেখতে পাবেন।")}
        </p>
</div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(refCode, { phone });
        }}
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="text-xs font-semibold text-slate-700">{L("Booking Reference", "বুকিং রেফারেন্স")}</label>
            <input
              type="text"
              required
              placeholder="e.g. VF-2612-AMN1"
              value={refCode}
              onChange={(e) => setRefCode(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="text-xs font-semibold text-slate-700">{L("Phone Number", "ফোন নম্বর")}</label>
            <PhoneInput
              onChange={setPhone}
              className="mt-1 rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
            />
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? L("Checking...", "দেখা হচ্ছে...") : L("Track", "দেখুন")}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {translateError(error, lang)}
</div>
      )}

      {booking && (
        <div className="mt-8 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-slate-500">
                  {L("Reference", "রেফারেন্স")}: <strong className="text-slate-900">{booking.referenceCode}</strong>
                </div>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{(lang === "bn" && booking.venue.nameBn) || booking.venue.name}</h2>
                <p className="text-sm text-slate-600">{(lang === "bn" && booking.hall.nameBn) || booking.hall.name} · {booking.venue.area}, {booking.venue.city}</p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${
                  STATUS_BADGE[booking.status] || "bg-slate-100 text-slate-700"
                }`}
              >
                {label(STATUS_LABELS, booking.status, lang)}
              </span>
            </div>

            {booking.status === "ON_HOLD" && booking.holdExpiresAt && <HoldCountdown until={booking.holdExpiresAt} />}
            {booking.status === "CANCELLED" && booking.cancelReason && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                {booking.refundDueAmount === null
                  ? L("Cancelled. No written refund rules were agreed, so please settle the refund with the hall.", "বাতিল হয়েছে। লিখিত ফেরতের নিয়ম ছিল না, তাই হলের সাথে কথা বলুন।")
                  : L(
                      `Rent refund by the agreed rules: ${formatBdt(booking.refundDueAmount)}. Refunded so far: ${formatBdt(booking.ledger.rentRefunded)}.`,
                      `নিয়ম অনুযায়ী ভাড়া ফেরত: ${formatBdt(booking.refundDueAmount)}। এ পর্যন্ত ফেরত: ${formatBdt(booking.ledger.rentRefunded)}।`
                    )}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-4">
              <div>
                <div className="text-xs text-slate-500">{L("Event Date (Bangladesh time)", "অনুষ্ঠানের তারিখ (বাংলাদেশ সময়)")}</div>
                <div className="font-semibold text-slate-900">{booking.eventDate}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{L("Slot", "সময়")}</div>
                <div className="font-semibold text-slate-900">{label(SLOT_LABELS, booking.timeSlot, lang)}</div>
                <div className="text-xs text-slate-500">{booking.slotHours} {L("(Bangladesh time)", "(বাংলাদেশ সময়)")}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{L("Event Type", "অনুষ্ঠানের ধরন")}</div>
                <div className="font-semibold text-slate-900">{label(EVENT_LABELS, booking.eventType, lang)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{L("Guests", "অতিথি")}</div>
                <div className="font-semibold text-slate-900">{booking.guestCount}</div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-brand-800">
                  {L("Venue Rent Summary", "ভাড়ার হিসাব")}
</div>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{L("Total Rent Payable", "মোট ভাড়া")}</span>
                    <strong>{formatBdt(booking.ledger.totalRentPayable)}</strong>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>{L("Rent Paid", "পরিশোধিত")}</span>
                    <strong>{formatBdt(booking.ledger.rentPaid)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-brand-200 pt-1 text-rose-700">
                    <span>{L("Remaining Balance", "বাকি")}</span>
                    <strong>{formatBdt(booking.ledger.rentDue)}</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {L("Refundable Security Deposit", "ফেরতযোগ্য জামানত")}
</div>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{L("Deposit Required", "জামানত লাগবে")}</span>
                    <strong>{formatBdt(booking.ledger.securityDepositRequired)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-800">
                    <span>{L("Currently Held", "এখন জমা আছে")}</span>
                    <strong>{formatBdt(booking.ledger.depositHeld)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{L("Refunded", "ফেরত দেওয়া হয়েছে")}</span>
                    <strong>{formatBdt(booking.ledger.depositRefunded)}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 grid items-start gap-3 text-sm sm:grid-cols-2">
              {booking.breakdown && (
                <div className="rounded-xl border border-slate-200 p-4 text-slate-800">
                  <h3 className="mb-2 font-bold text-slate-900">{L("Price details", "দামের বিবরণ")}</h3>
                  <PriceLines breakdown={booking.breakdown} lang={lang} />
                  {booking.quoteUrl && (
                    <Link href={booking.quoteUrl} className="mt-2 inline-block font-bn font-semibold text-brand-700 hover:underline">
                      {L("View quotation (Bangla)", "কোটেশন দেখুন")}
</Link>
                  )}
                </div>
              )}
              {booking.instalments.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-4 text-slate-800">
                  <h3 className="mb-2 font-bold text-slate-900">{L("Payment plan (Bangladesh time)", "কিস্তির তারিখ (বাংলাদেশ সময়)")}</h3>
                  {booking.instalments.map((i, n) => (
                    <div key={n} className="flex justify-between gap-3 py-0.5">
                      <span>
                        {n + 1}. {L("by", "শেষ তারিখ")} {i.dueDate}
                      </span>
                      <span>{i.remaining === 0 ? `${formatBdt(i.amount)}, ${L("paid", "পরিশোধিত")}` : `${formatBdt(i.remaining)} ${L("to pay", "বাকি")}`}</span>
                    </div>
                  ))}
                </div>
              )}
              {booking.policy && (
                <div className="rounded-xl border border-slate-200 p-4 text-slate-800">
                  <h3 className="mb-2 font-bold text-slate-900">{L("Agreed refund rules", "ফেরতের নিয়ম")}</h3>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">
                    {describePolicy(booking.policy, lang).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Receipts */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  {L("Payment Receipts", "পেমেন্ট রসিদ")} ({booking.payments.length})
</h3>
              </div>

              {booking.payments.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">{L("No payments recorded yet.", "এখনো কোনো পেমেন্ট নেই।")}</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {booking.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                    >
                      <div>
                        <div className="font-mono text-xs font-bold text-slate-900">
                          {p.receiptNumber}
                        </div>
                        <div className="text-xs text-slate-600">
                          {p.isReversal && L("Correction: ", "সংশোধন: ")}
                          {PAYMENT_CATEGORY_LABELS[p.category]?.[lang] || p.category} ·{" "}
                          {PAYMENT_METHOD_LABELS[p.method]?.[lang] || p.method}
                          {p.transactionRef ? ` (${p.transactionRef})` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-700">{formatBdt(p.isReversal ? -p.amount : p.amount)}</span>
                        <Link
                          href={p.receiptUrl}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {L("PDF Receipt", "রসিদ")}
</Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={booking.whatsappVenueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                {L("Message Venue on WhatsApp", "হোয়াটসঅ্যাপে হলকে লিখুন")}
</a>
              <Link
                href={`/v/${booking.venue.slug}`}
                className="inline-flex items-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {L("View Venue Page", "হলের পেজ দেখুন")}
</Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function TrackPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-sm text-slate-500">Loading...</div>}>
        <TrackContent />
      </Suspense>
    </div>
  );
}
