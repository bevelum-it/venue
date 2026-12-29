"use client";

import { useLang } from "@/lib/lang";
import { useEffect, useState } from "react";
import { MessageCircle, Plus, Search } from "lucide-react";
import { formatBdt } from "@/lib/phone";

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  internalNotes: string | null;
  upcomingEvents: number;
  pastEvents: number;
  outstandingBalance: number;
  whatsappUrl: string;
}

export default function DashboardCustomersPage() {
  const { L } = useLang();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", internalNotes: "" });

  async function load(search = "") {
    const res = await fetch(`/api/dashboard/customers?q=${encodeURIComponent(search)}`);
    const data = await res.json();
    setCustomers(data.customers || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function addCustomer(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/dashboard/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ name: "", phone: "", email: "", internalNotes: "" });
      load(q);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{L("Customers (CRM)", "গ্রাহক তালিকা")}</h1>
        <p className="text-sm text-slate-600">
          {L("Strictly isolated customer records, booking history, internal notes, and outstanding balances for your venue.", "আপনার ভেন্যুর গ্রাহক, বুকিংয়ের ইতিহাস, ভেতরের নোট ও বকেয়ার আলাদা রেকর্ড।")}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            placeholder={L("Search customer by name or phone...", "নাম বা ফোন দিয়ে খুঁজুন...")}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              load(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-500"
          />
        </div>
      </div>

      <form onSubmit={addCustomer} className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <input
          required
          placeholder={L("Name", "নাম")}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder={L("017XXXXXXXX or +44...", "017XXXXXXXX বা +44...")}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          placeholder={L("Email (optional)", "ইমেইল (ঐচ্ছিক)")}
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          placeholder={L("Internal note", "ভেতরের নোট")}
          value={form.internalNotes}
          onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-700 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" /> {L("Add Customer", "গ্রাহক যোগ করুন")}
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{L("Customer", "গ্রাহক")}</th>
              <th className="px-4 py-3">{L("Phone", "ফোন")}</th>
              <th className="px-4 py-3">{L("Events", "অনুষ্ঠান")}</th>
              <th className="px-4 py-3">{L("Outstanding Due", "বকেয়া")}</th>
              <th className="px-4 py-3">{L("Internal Notes", "ভেতরের নোট")}</th>
              <th className="px-4 py-3 text-right">{L("Contact", "যোগাযোগ")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{c.phone}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {c.upcomingEvents} {L("upcoming ·", "আসন্ন ·")} {c.pastEvents} {L("past", "আগের")}
                </td>
                <td className="px-4 py-3 font-semibold">
                  <span className={c.outstandingBalance > 0 ? "text-rose-700" : "text-emerald-700"}>
                    {formatBdt(c.outstandingBalance)}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">{c.internalNotes || "—"}</td>
                <td className="px-4 py-3 text-right">
                  <a
                    href={c.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
