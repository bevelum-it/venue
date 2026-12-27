"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, MessageCircle, Plus } from "lucide-react";
import { formatBdt } from "@/lib/phone";
import { PAYMENT_CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/ledger";

interface BalanceRow {
  id: string;
  referenceCode: string;
  eventDate: string;
  hallName: string;
  customerName: string;
  status: string;
  refundDueAmount: number | null;
  ledger: {
    totalRentPayable: number;
    rentPaid: number;
    rentRefunded: number;
    rentDue: number;
    depositHeld: number;
  };
}

interface PaymentRow {
  id: string;
  receiptNumber: string;
  category: string;
  amount: number;
  method: string;
  transactionRef: string | null;
  paidAt: string;
  receiptUrl: string;
  whatsappReceiptUrl: string;
  reversesId: string | null;
  reversedBy: { receiptNumber: string } | null;
  booking: {
    referenceCode: string;
    customer: { name: string };
  };
}

export default function DashboardFinancePage() {
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [form, setForm] = useState({
    bookingId: "",
    category: "RENT_ADVANCE",
    method: "BKASH_DIRECT",
    amount: "",
    transactionRef: "",
    notes: "",
  });

  async function load() {
    const res = await fetch("/api/dashboard/payments");
    const data = await res.json();
    setBalances(data.bookingBalances || []);
    setPayments(data.payments || []);
    if (!form.bookingId && data.bookingBalances?.[0]?.id) {
      setForm((prev) => ({ ...prev, bookingId: data.bookingBalances[0].id }));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch("/api/dashboard/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not record payment.");
      return;
    }
    setMsg(`Recorded ${data.payment.receiptNumber} (${formatBdt(data.payment.amount)}).`);
    setForm((prev) => ({ ...prev, amount: "", transactionRef: "", notes: "" }));
    load();
  }

  async function correctPayment(p: PaymentRow) {
    const reason = window.prompt(
      `Cancel ${p.receiptNumber} (${formatBdt(p.amount)}) with a correction entry? Write what was wrong:`
    );
    if (!reason?.trim()) return;
    setMsg("");
    setErr("");
    const res = await fetch("/api/dashboard/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reversesId: p.id, notes: reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not save the correction.");
      return;
    }
    setMsg(`${p.receiptNumber} is cancelled by ${data.payment.receiptNumber}. Record the right amount if needed.`);
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payments & Financial Ledger</h1>
        <p className="text-sm text-slate-600">
          Customers pay venues directly. Record advance/partial/final rent separately from refundable security deposits, and issue bilingual PDF receipts.
        </p>
      </div>

      {err && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{err}</div>}
      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      {/* Record Payment Form */}
      <form
        onSubmit={recordPayment}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Record Payment / Deposit / Refund</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 [&>*]:min-w-0">
          <select
            required
            value={form.bookingId}
            onChange={(e) => setForm({ ...form, bookingId: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm lg:col-span-2"
          >
            {balances.map((b) => (
              <option key={b.id} value={b.id}>
                {b.referenceCode} — {b.customerName} (
                {b.status === "CANCELLED" || b.status === "REJECTED" ? "Cancelled" : `Due ${formatBdt(b.ledger.rentDue)}`})
              </option>
            ))}
          </select>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="RENT_ADVANCE">Rent Advance</option>
            <option value="RENT_PARTIAL">Rent Partial</option>
            <option value="RENT_FINAL">Rent Final</option>
            <option value="RENT_REFUND">Rent Refund</option>
            <option value="SECURITY_DEPOSIT">Security Deposit</option>
            <option value="DEPOSIT_REFUND">Deposit Refund</option>
          </select>
          <select
            value={form.method}
            onChange={(e) => setForm({ ...form, method: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="PAY_ORDER_CHEQUE">Pay Order / Cheque</option>
            <option value="BKASH_DIRECT">Direct bKash</option>
            <option value="NAGAD_DIRECT">Direct Nagad</option>
          </select>
          <input
            type="number"
            required
            min={1}
            placeholder="Amount (BDT)"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder="TrxID / Ref"
            value={form.transactionRef}
            onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" /> Record Transaction & Generate Receipt
        </button>
      </form>

      {/* Booking Balance Sheet */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
          Booking Rent & Deposit Balances
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Ref / Customer</th>
              <th className="px-4 py-2.5">Total Rent</th>
              <th className="px-4 py-2.5">Rent Paid</th>
              <th className="px-4 py-2.5">Rent Due</th>
              <th className="px-4 py-2.5">Deposit Held</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {balances.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs font-bold">{b.referenceCode}</div>
                  <div className="text-xs text-slate-600">{b.customerName} · {b.eventDate} (Bangladesh time)</div>
                </td>
                <td className="px-4 py-3 font-medium">{formatBdt(b.ledger.totalRentPayable)}</td>
                <td className="px-4 py-3 text-emerald-700 font-semibold">{formatBdt(b.ledger.rentPaid)}</td>
                <td className="px-4 py-3 text-rose-700 font-bold">
                  {b.status !== "CANCELLED"
                    ? formatBdt(b.ledger.rentDue)
                    : b.refundDueAmount === null
                      ? "Cancelled, no written refund rules"
                      : `Refund left: ${formatBdt(Math.max(0, b.refundDueAmount - b.ledger.rentRefunded))}`}
                </td>
                <td className="px-4 py-3 font-semibold text-slate-800">{formatBdt(b.ledger.depositHeld)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Receipt History */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
          Issued Receipts & Payment History
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Receipt</th>
              <th className="px-4 py-2.5">Booking</th>
              <th className="px-4 py-2.5">Category / Method</th>
              <th className="px-4 py-2.5">Amount</th>
              <th className="px-4 py-2.5 text-right">PDF / Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs font-bold">{p.receiptNumber}</td>
                <td className="px-4 py-3 text-xs">
                  <div>{p.booking.customer.name}</div>
                  <div className="font-mono text-slate-400">{p.booking.referenceCode}</div>
                </td>
                <td className="px-4 py-3 text-xs">
                  {p.reversesId && <div className="font-semibold text-rose-700">Correction</div>}
                  {p.reversedBy && (
                    <div className="font-semibold text-rose-700">Cancelled by {p.reversedBy.receiptNumber}</div>
                  )}
                  <div className="font-medium">{PAYMENT_CATEGORY_LABELS[p.category]?.en || p.category}</div>
                  <div className="text-slate-500">
                    {PAYMENT_METHOD_LABELS[p.method]?.en || p.method}
                    {p.transactionRef ? ` (${p.transactionRef})` : ""}
                  </div>
                </td>
                <td className="px-4 py-3 font-bold text-brand-800">{formatBdt(p.reversesId ? -p.amount : p.amount)}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-2">
                    {!p.reversesId && !p.reversedBy && (
                      <button
                        type="button"
                        onClick={() => correctPayment(p)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Correct
                      </button>
                    )}
                    <Link
                      href={p.receiptUrl}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-800"
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF
                    </Link>
                    <a
                      href={p.whatsappReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Share
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
