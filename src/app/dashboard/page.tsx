"use client";

import { useLang } from "@/lib/lang";
import { EVENT_LABELS, SLOT_LABELS, STATUS_LABELS, VENUE_STATUS_LABELS } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Clock,
  ExternalLink,
  Plus,
  Users,
  Wallet,
} from "lucide-react";
import { formatBdt } from "@/lib/phone";

interface OverviewData {
  venue: {
    id: string;
    name: string;
    slug: string;
    status: string;
    area: string;
    city: string;
  };
  user: { name: string; role: string };
  kpis: {
    todaysEvents: number;
    upcomingEvents: number;
    pendingRequests: number;
    activeHolds: number;
    totalRentCollected: number;
    totalReceivable: number;
    totalDepositsHeld: number;
  };
  hallsToday: { id: string; name: string; dayLocked: boolean; nightLocked: boolean }[];
  recentBookings: {
    id: string;
    referenceCode: string;
    eventDate: string;
    timeSlot: string;
    status: string;
    eventType: string;
    hall: { name: string };
    customerName: string | null;
    customer: { name: string; phone: string };
  }[];
  paymentReminders: {
    id: string;
    referenceCode: string;
    customerName: string;
    dueDate: string;
    amount: number;
    overdue: boolean;
    whatsappUrl: string;
  }[];
  notifications: { id: string; title: string; message: string; createdAt: string }[];
}

export default function DashboardOverviewPage() {
  const { L, lang, tr } = useLang();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard/overview")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">{L("Loading venue workspace...", "ভেন্যু লোড হচ্ছে...")}</div>;
  }

  const isReceptionist = data.user.role === "RECEPTIONIST";

  return (
    <div className="space-y-6">
      {data.venue.status !== "VERIFIED" && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <strong>{L("Venue Status:", "ভেন্যুর অবস্থা:")} {tr(VENUE_STATUS_LABELS, data.venue.status)}</strong> {L("— You can manage halls, calendars, and walk-in bookings right now. Your public microsite (", "— আপনি এখনই হল, ক্যালেন্ডার ও সরাসরি বুকিং পরিচালনা করতে পারবেন। Bevelum IT আপনার KYC যাচাই করলে পাবলিক পেজ (")}<code>/v/{data.venue.slug}</code>{L(") will appear in search results once Bevelum IT verifies your KYC.", ") সার্চ ফলাফলে দেখা যাবে।")}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data.venue.name}</h1>
          <p className="text-sm text-slate-600">
            {L("Welcome back,", "স্বাগতম,")} {data.user.name} · {data.venue.area}, {data.venue.city}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" /> {L("Add Booking / Block Date", "বুকিং যোগ / তারিখ ব্লক")}
          </Link>
          {!isReceptionist && (
            <Link
              href="/dashboard/finance"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Wallet className="h-4 w-4 text-brand-700" /> {L("Record Payment", "পেমেন্ট লিখুন")}
            </Link>
          )}
          <Link
            href="/dashboard/customers"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Users className="h-4 w-4 text-brand-700" /> {L("Customers", "গ্রাহক")}
          </Link>
          {data.venue.status === "VERIFIED" && (
            <Link
              href={`/v/${data.venue.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100"
            >
              {L("View Live Microsite", "পাবলিক পেজ দেখুন")} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            {L("TODAY'S EVENTS", "আজকের অনুষ্ঠান")} <CalendarCheck className="h-4 w-4 text-brand-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{data.kpis.todaysEvents}</div>
          <div className="mt-1 text-xs text-slate-500">{data.kpis.upcomingEvents} {L("upcoming booked", "টি আসন্ন বুকিং")}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            {L("PENDING REQUESTS", "অপেক্ষমাণ রিকোয়েস্ট")} <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-bold text-amber-700">{data.kpis.pendingRequests}</div>
          <div className="mt-1 text-xs text-slate-500">{data.kpis.activeHolds} {L("active temp holds", "টি চালু হোল্ড")}</div>
        </div>
        {!isReceptionist && (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">{L("RENT RECEIVABLE", "বকেয়া ভাড়া")}</div>
              <div className="mt-2 text-2xl font-bold text-rose-700">
                {formatBdt(data.kpis.totalReceivable)}
              </div>
              <div className="mt-1 text-xs text-emerald-700">
                {L("Collected:", "আদায় হয়েছে:")} {formatBdt(data.kpis.totalRentCollected)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">{L("SECURITY DEPOSITS HELD", "জমা থাকা জামানত")}</div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {formatBdt(data.kpis.totalDepositsHeld)}
              </div>
              <div className="mt-1 text-xs text-slate-500">{L("Tracked separately from rent", "ভাড়া থেকে আলাদা হিসাব")}</div>
            </div>
          </>
        )}
      </div>

      {data.paymentReminders.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{L("Instalments to remind about", "যেসব কিস্তি মনে করাতে হবে")}</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {data.paymentReminders.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-slate-700">
                  <strong className="text-slate-900">{r.customerName}</strong> ({r.referenceCode}): {formatBdt(r.amount)},{" "}
                  <span className={r.overdue ? "font-semibold text-rose-700" : ""}>
                    {r.overdue ? "overdue since" : "due"} {r.dueDate} {L("(Bangladesh time)", "(বাংলাদেশ সময়)")}
                  </span>
                </span>
                <a
                  href={r.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {L("Remind on WhatsApp", "হোয়াটসঅ্যাপে মনে করান")}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Hall Availability Today */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">{L("Hall Availability Today", "আজ হলের অবস্থা")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.hallsToday.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5"
            >
              <span className="font-semibold text-slate-900">{h.name}</span>
              <div className="flex gap-1.5 text-[11px] font-semibold">
                <span
                  className={`rounded px-2 py-0.5 ${
                    h.dayLocked ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {L("Day:", "দিন:")} {h.dayLocked ? L("Booked", "বুকড") : L("Free", "ফাঁকা")}
                </span>
                <span
                  className={`rounded px-2 py-0.5 ${
                    h.nightLocked ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {L("Night:", "রাত:")} {h.nightLocked ? L("Booked", "বুকড") : L("Free", "ফাঁকা")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Booking Activity */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{L("Recent Booking Activity", "সাম্প্রতিক বুকিং")}</h2>
            <Link href="/dashboard/bookings" className="text-xs font-semibold text-brand-700 hover:underline">
              {L("Manage all →", "সব দেখুন →")}
            </Link>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {data.recentBookings.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">
                    {b.customerName ?? b.customer.name}{" "}
                    <span className="font-mono text-xs text-slate-400">({b.referenceCode})</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {b.hall.name} · {b.eventDate} ({tr(SLOT_LABELS, b.timeSlot)}{L(", Bangladesh time) ·", ", বাংলাদেশ সময়) ·")} {tr(EVENT_LABELS, b.eventType)}
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {tr(STATUS_LABELS, b.status)}
</span>
              </div>
            ))}
          </div>
        </div>

        {/* Notifications */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Bell className="h-4 w-4 text-brand-600" /> {L("Staff Notifications", "কর্মীদের নোটিফিকেশন")}
          </h2>
          <div className="mt-3 space-y-2.5">
            {data.notifications.length === 0 ? (
              <p className="text-xs text-slate-500">{L("No notifications yet.", "এখনো কোনো নোটিফিকেশন নেই।")}</p>
            ) : (
              data.notifications.map((n) => (
                <div key={n.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="font-bold text-slate-900">{n.title}</div>
                  <p className="mt-0.5 text-slate-600">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
