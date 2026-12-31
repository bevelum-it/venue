"use client";

import { useLang } from "@/lib/lang";
import { translateError } from "@/lib/i18n-errors";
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
    customerName: string | null;
    customer: { name: string };
  };
}

export default function DashboardFinancePage() {
  const { L, lang } = useLang();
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
      setErr(data.error || L("Could not record payment.", "পেমেন্ট লেখা গেল না।"));
      return;
    }
    setMsg(L(`Recorded ${data.payment.receiptNumber} (${formatBdt(data.payment.amount)}).`, `${data.payment.receiptNumber} লেখা হয়েছে (${formatBdt(data.payment.amount)})।`));
    setForm((prev) => ({ ...prev, amount: "", transactionRef: "", notes: "" }));
    load();
  }

  async function correctPayment(p: PaymentRow) {
    const reason = window.prompt(
      L(`Cancel ${p.receiptNumber} (${formatBdt(p.amount)}) with a correction entry? Write what was wrong:`, `${p.receiptNumber} (${formatBdt(p.amount)}) সংশোধনী দিয়ে বাতিল করবেন? কী ভুল ছিল লিখুন:`)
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
      setErr(data.error || L("Could not save the correction.", "সংশোধন রাখা গেল না।"));
      return;
    }
    setMsg(L(`${p.receiptNumber} is cancelled by ${data.payment.receiptNumber}. Record the right amount if needed.`, `${data.payment.receiptNumber} দিয়ে ${p.receiptNumber} বাতিল হয়েছে। দরকার হলে সঠিক পরিমাণ লিখুন।`));
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{L("Payments & Financial Ledger", "পেমেন্ট ও হিসাবের খাতা")}</h1>
        <p className="text-sm text-slate-600">
          {L("Customers pay venues directly. Record advance/partial/final rent separately from refundable security deposits, and issue bilingual PDF receipts.", "গ্রাহক সরাসরি ভেন্যুকে টাকা দেন। অগ্রিম, আংশিক ও শেষ ভাড়া ফেরতযোগ্য জামানত থেকে আলাদা লিখুন এবং দুই ভাষায় রসিদ দিন।")}
        </p>
      </div>

      {err && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{translateError(err, lang)}</div>}
      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      {/* Record Payment Form */}
      <form
        onSubmit={recordPayment}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">{L("Record Payment / Deposit / Refund", "পেমেন্ট / জামানত / ফেরত লিখুন")}</h2>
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
                {b.status === "CANCELLED" || b.status === "REJECTED" ? L("Cancelled", "বাতিল") : `${L("Due", "বাকি")} ${formatBdt(b.ledger.rentDue)}`})
              </option>
            ))}
          </select>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="RENT_ADVANCE">{L("Rent Advance", "ভাড়ার অগ্রিম")}</option>
            <option value="RENT_PARTIAL">{L("Rent Partial", "আংশিক ভাড়া")}</option>
            <option value="RENT_FINAL">{L("Rent Final", "শেষ ভাড়া")}</option>
            <option value="RENT_REFUND">{L("Rent Refund", "ভাড়া ফেরত")}</option>
            <option value="SECURITY_DEPOSIT">{L("Security Deposit", "জামানত")}</option>
            <option value="DEPOSIT_REFUND">{L("Deposit Refund", "জামানত ফেরত")}</option>
          </select>
          <select
            value={form.method}
            onChange={(e) => setForm({ ...form, method: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="CASH">{L("Cash", "নগদ")}</option>
            <option value="BANK_TRANSFER">{L("Bank Transfer", "ব্যাংক ট্রান্সফার")}</option>
            <option value="PAY_ORDER_CHEQUE">{L("Pay Order / Cheque", "পে-অর্ডার / চেক")}</option>
            <option value="BKASH_DIRECT">{L("Direct bKash", "সরাসরি বিকাশ")}</option>
            <option value="NAGAD_DIRECT">{L("Direct Nagad", "সরাসরি নগদ (মোবাইল)")}</option>
          </select>
          <input
            type="number"
            required
            min={1}
            placeholder={L("Amount (BDT)", "পরিমাণ (টাকা)")}
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder={L("TrxID / Ref", "TrxID / রেফ")}
            value={form.transactionRef}
            onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" /> {L("Record Transaction & Generate Receipt", "লেনদেন লিখে রসিদ বানান")}
        </button>
      </form>

      {/* Booking Balance Sheet */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
          {L("Booking Rent & Deposit Balances", "বুকিংয়ের ভাড়া ও জামানতের হিসাব")}
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">{L("Ref / Customer", "রেফ / গ্রাহক")}</th>
              <th className="px-4 py-2.5">{L("Total Rent", "মোট ভাড়া")}</th>
              <th className="px-4 py-2.5">{L("Rent Paid", "পরিশোধিত ভাড়া")}</th>
              <th className="px-4 py-2.5">{L("Rent Due", "বকেয়া ভাড়া")}</th>
              <th className="px-4 py-2.5">{L("Deposit Held", "জমা জামানত")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {balances.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs font-bold">{b.referenceCode}</div>
                  <div className="text-xs text-slate-600">{b.customerName} · {b.eventDate} {L("(Bangladesh time)", "(বাংলাদেশ সময়)")}</div>
                </td>
                <td className="px-4 py-3 font-medium">{formatBdt(b.ledger.totalRentPayable)}</td>
                <td className="px-4 py-3 text-emerald-700 font-semibold">{formatBdt(b.ledger.rentPaid)}</td>
                <td className="px-4 py-3 text-rose-700 font-bold">
                  {b.status !== "CANCELLED"
                    ? formatBdt(b.ledger.rentDue)
                    : b.refundDueAmount === null
                      ? L("Cancelled, no written refund rules", "বাতিল, লিখিত ফেরতের নিয়ম নেই")
                      : L(`Refund left: ${formatBdt(Math.max(0, b.refundDueAmount - b.ledger.rentRefunded))}`, `ফেরত বাকি: ${formatBdt(Math.max(0, b.refundDueAmount - b.ledger.rentRefunded))}`)}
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
          {L("Issued Receipts & Payment History", "দেওয়া রসিদ ও পেমেন্টের ইতিহাস")}
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">{L("Receipt", "রসিদ")}</th>
              <th className="px-4 py-2.5">{L("Booking", "বুকিং")}</th>
              <th className="px-4 py-2.5">{L("Category / Method", "ধরন / মাধ্যম")}</th>
              <th className="px-4 py-2.5">{L("Amount", "পরিমাণ")}</th>
              <th className="px-4 py-2.5 text-right">{L("PDF / Share", "PDF / শেয়ার")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs font-bold">{p.receiptNumber}</td>
                <td className="px-4 py-3 text-xs">
                  <div>{p.booking.customerName ?? p.booking.customer.name}</div>
                  <div className="font-mono text-slate-400">{p.booking.referenceCode}</div>
                </td>
                <td className="px-4 py-3 text-xs">
                  {p.reversesId && <div className="font-semibold text-rose-700">{L("Correction", "সংশোধন")}</div>}
                  {p.reversedBy && (
                    <div className="font-semibold text-rose-700">{L("Cancelled by", "বাতিল করেছে")} {p.reversedBy.receiptNumber}</div>
                  )}
                  <div className="font-medium">{PAYMENT_CATEGORY_LABELS[p.category]?.[lang] || p.category}</div>
                  <div className="text-slate-500">
                    {PAYMENT_METHOD_LABELS[p.method]?.[lang] || p.method}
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
                        {L("Correct", "সংশোধন করুন")}
                      </button>
                    )}
                    <Link
                      href={p.receiptUrl}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-800"
                    >
                      <FileText className="h-3.5 w-3.5" /> {L("PDF", "PDF")}
                    </Link>
                    <a
                      href={p.whatsappReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> {L("Share", "শেয়ার")}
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
