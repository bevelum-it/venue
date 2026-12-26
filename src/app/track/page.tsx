"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  Lock,
  MessageCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { formatBdt } from "@/lib/phone";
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
  ledger: {
    totalRentPayable: number;
    rentPaid: number;
    rentDue: number;
    securityDepositRequired: number;
    depositHeld: number;
    depositRefunded: number;
  };
  payments: {
    id: string;
    receiptNumber: string;
    category: string;
    amount: number;
    method: string;
    transactionRef: string | null;
    paidAt: string;
    receiptUrl: string;
  }[];
  paymentCount: number;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  ON_HOLD: "bg-blue-100 text-blue-800 border-blue-200",
  CONFIRMED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  COMPLETED: "bg-slate-200 text-slate-800 border-slate-300",
  CANCELLED: "bg-rose-100 text-rose-800 border-rose-200",
  REJECTED: "bg-rose-100 text-rose-800 border-rose-200",
};

function TrackContent() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("ref") || "";

  const [refCode, setRefCode] = useState(initialRef);
  const [digits, setDigits] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const [booking, setBooking] = useState<TrackedBooking | null>(null);

  async function lookup(code: string, phoneLast4: string) {
    if (!code.trim()) return;
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ ref: code.trim() });
      if (phoneLast4.trim()) qs.set("digits", phoneLast4.trim());
      const res = await fetch(`/api/public/track?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setBooking(null);
        setError(data.error || "Booking not found.");
        return;
      }
      setBooking(data.booking);
      setVerified(Boolean(data.verified));
    } catch {
      setError("Network error while looking up booking.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialRef) {
      lookup(initialRef, "");
    }
  }, [initialRef]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-slate-900">Track Your Booking</h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your VenueFlow booking reference code. Add the last 4 digits of your phone number to unlock downloadable bilingual PDF receipts.
        </p>
        <p className="mt-1 font-bn text-xs text-slate-500">
          রেফারেন্স কোড দিয়ে বুকিং স্ট্যাটাস দেখুন। রসিদ ডাউনলোড করতে ফোনের শেষ ৪টি সংখ্যা দিন।
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(refCode, digits);
        }}
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="text-xs font-semibold text-slate-700">Booking Reference</label>
            <input
              type="text"
              required
              placeholder="e.g. VF-2612-AMN1"
              value={refCode}
              onChange={(e) => setRefCode(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="text-xs font-semibold text-slate-700">Phone Last 4</label>
            <input
              type="text"
              maxLength={4}
              placeholder="e.g. 3344"
              value={digits}
              onChange={(e) => setDigits(e.target.value.replace(/\D/g, ""))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500"
            />
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? "Checking..." : "Track"}
            </button>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Demo sample: <button type="button" className="font-mono font-semibold text-brand-700 underline" onClick={() => { setRefCode("VF-2612-AMN1"); setDigits("3344"); lookup("VF-2612-AMN1", "3344"); }}>VF-2612-AMN1 (3344)</button>
        </p>
      </form>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {booking && (
        <div className="mt-8 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-slate-500">
                  Reference: <strong className="text-slate-900">{booking.referenceCode}</strong>
                </div>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{booking.venue.name}</h2>
                <p className="text-sm text-slate-600">{booking.hall.name} · {booking.venue.area}, {booking.venue.city}</p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${
                  STATUS_BADGE[booking.status] || "bg-slate-100 text-slate-700"
                }`}
              >
                {booking.status.replace("_", " ")}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-4">
              <div>
                <div className="text-xs text-slate-500">Event Date</div>
                <div className="font-semibold text-slate-900">{booking.eventDate}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Slot</div>
                <div className="font-semibold text-slate-900">{booking.timeSlot}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Event Type</div>
                <div className="font-semibold text-slate-900">{booking.eventType}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Guests</div>
                <div className="font-semibold text-slate-900">{booking.guestCount}</div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-brand-800">
                  Venue Rent Summary
                </div>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Rent Payable</span>
                    <strong>{formatBdt(booking.ledger.totalRentPayable)}</strong>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Rent Paid</span>
                    <strong>{formatBdt(booking.ledger.rentPaid)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-brand-200 pt-1 text-rose-700">
                    <span>Remaining Balance</span>
                    <strong>{formatBdt(booking.ledger.rentDue)}</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Refundable Security Deposit
                </div>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Deposit Required</span>
                    <strong>{formatBdt(booking.ledger.securityDepositRequired)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-800">
                    <span>Currently Held</span>
                    <strong>{formatBdt(booking.ledger.depositHeld)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Refunded</span>
                    <strong>{formatBdt(booking.ledger.depositRefunded)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Receipts */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  {verified ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Lock className="h-4 w-4 text-amber-600" />
                  )}
                  Payment Receipts ({booking.paymentCount})
                </h3>
              </div>

              {!verified ? (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  Enter the last 4 digits of the customer phone number (<code>{booking.customerPhone}</code>) above to unlock downloadable bilingual PDF receipts.
                </div>
              ) : booking.payments.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No payments recorded yet.</p>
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
                          {PAYMENT_CATEGORY_LABELS[p.category]?.en || p.category} ·{" "}
                          {PAYMENT_METHOD_LABELS[p.method]?.en || p.method}
                          {p.transactionRef ? ` (${p.transactionRef})` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-emerald-700">{formatBdt(p.amount)}</span>
                        <Link
                          href={p.receiptUrl}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          PDF Receipt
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
                Message Venue on WhatsApp
              </a>
              <Link
                href={`/v/${booking.venue.slug}`}
                className="inline-flex items-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                View Venue Page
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
