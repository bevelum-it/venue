"use client";

import { useLang } from "@/lib/lang";
import { translateError } from "@/lib/i18n-errors";
import { EVENT_LABELS, SLOT_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  List,
  MessageCircle,
  Plus,
  X,
} from "lucide-react";
import { formatBdt } from "@/lib/phone";
import { PAYMENT_METHOD_LABELS } from "@/lib/ledger";
import { dateTimeInDhaka, todayInDhaka } from "@/lib/pricing";

interface HallOption {
  id: string;
  name: string;
}

interface BookingItem {
  id: string;
  referenceCode: string;
  eventDate: string;
  timeSlot: string;
  eventType: string;
  guestCount: number;
  status: string;
  source: string;
  isBlockedDate: boolean;
  holdExpiresAt: string | null;
  totalRentPayable: number;
  notes: string | null;
  representativeName: string | null;
  representativePhone: string | null;
  videoCallRequested: boolean;
  hall: { id: string; name: string };
  customerName: string | null;
  customer: { name: string; phone: string };
  ledger: { rentPaid: number; rentDue: number; depositHeld: number };
  whatsappUrl: string;
  quoteUrl: string;
  conflict: boolean;
  refundDueAmount: number | null;
}

interface WaitlistItem {
  id: string;
  eventDate: string;
  timeSlot: string;
  name: string;
  phone: string;
  status: string;
  offerExpiresAt: string | null;
  whatsappUrl: string | null;
  hall: { name: string };
}

type ViewMode = "MONTH" | "WEEK" | "DAY" | "LIST";

const BADGE_CLASS: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  ON_HOLD: "bg-blue-100 text-blue-800 border-blue-200",
  CONFIRMED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  COMPLETED: "bg-slate-200 text-slate-700 border-slate-300",
  CANCELLED: "bg-rose-100 text-rose-700 border-rose-200",
  REJECTED: "bg-rose-100 text-rose-700 border-rose-200",
};

const PILL_CLASS: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200",
  ON_HOLD: "bg-blue-100 text-blue-900 border-blue-300 hover:bg-blue-200",
  CONFIRMED: "bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200",
  COMPLETED: "bg-slate-200 text-slate-800 border-slate-300 hover:bg-slate-300",
  CANCELLED: "bg-rose-50 text-rose-600 border-rose-200 line-through opacity-70",
  REJECTED: "bg-rose-50 text-rose-600 border-rose-200 line-through opacity-70",
};

const WEEKDAYS: [string, string][] = [["Sun", "রবি"], ["Mon", "সোম"], ["Tue", "মঙ্গল"], ["Wed", "বুধ"], ["Thu", "বৃহঃ"], ["Fri", "শুক্র"], ["Sat", "শনি"]];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toIsoDate(dt);
}

function startOfWeek(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - dt.getDay());
  return toIsoDate(dt);
}

function getCurrentMonthStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonthStr(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthHeading(ym: string, lang: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString(lang === "bn" ? "bn-BD" : "en-US", {
    month: "long",
    year: "numeric",
  });
}

function slotShortLabel(slot: string): string {
  if (slot === "FULL_DAY") return "FULL";
  return slot;
}

function bookingOccupiesSlot(booking: BookingItem, slot: "DAY" | "NIGHT"): boolean {
  if (booking.timeSlot === "FULL_DAY" || booking.timeSlot === "CUSTOM") return true;
  return booking.timeSlot === slot;
}

export default function DashboardBookingsPage() {
  const { L, lang, tr } = useLang();
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [halls, setHalls] = useState<HallOption[]>([]);
  const [filterHall, setFilterHall] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("MONTH");

  const [calendarMonth, setCalendarMonth] = useState(getCurrentMonthStr);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(toIsoDate(new Date())));
  const [selectedDay, setSelectedDay] = useState(todayIso);
  const [selectedBooking, setSelectedBooking] = useState<BookingItem | null>(null);

  const [showModal, setShowModal] = useState<"NONE" | "BOOKING" | "BLOCK" | "IMPORT">("NONE");
  const [waitlist, setWaitlist] = useState<WaitlistItem[]>([]);
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState("CUSTOMER");
  const [priceChange, setPriceChange] = useState<{ oldTotal: number; newTotal: number } | null>(null);
  const [disaster, setDisaster] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<{ line: number; ok: boolean; message: string }[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlot, setRescheduleSlot] = useState("NIGHT");

  const [form, setForm] = useState({
    hallId: "",
    eventDate: todayIso,
    timeSlot: "NIGHT",
    eventType: "WEDDING",
    guestCount: "",
    status: "CONFIRMED",
    source: "PHONE",
    holdHours: "",
    advanceAmount: "",
    advanceMethod: "CASH",
    customTotalRent: "",
    customerName: "",
    customerPhone: "",
    notes: "",
    consent: false,
  });

  async function loadAll() {
    const qs = new URLSearchParams();
    if (filterHall) qs.set("hallId", filterHall);
    if (filterStatus) qs.set("status", filterStatus);
    const [bRes, hRes, wRes] = await Promise.all([
      fetch(`/api/dashboard/bookings?${qs.toString()}`),
      fetch("/api/dashboard/halls"),
      fetch("/api/dashboard/waitlist"),
    ]);
    if (wRes.ok) setWaitlist((await wRes.json()).waitlist); // finance staff cannot open it
    const bData = await bRes.json();
    const hData = await hRes.json();
    const nextBookings: BookingItem[] = bData.bookings || [];
    setBookings(nextBookings);
    setHalls(hData.halls || []);
    setSelectedBooking((prev) => prev && (nextBookings.find((b) => b.id === prev.id) || null));
    if (hData.halls?.[0]?.id) {
      setForm((prev) => (prev.hallId ? prev : { ...prev, hallId: hData.halls[0].id }));
    }
  }

  useEffect(() => {
    loadAll();
    const timer = setInterval(() => !document.hidden && loadAll().catch(() => {}), 30_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterHall, filterStatus]);

  function openBookingModalForSlot(date: string, slot: "DAY" | "NIGHT" = "NIGHT", hallId?: string) {
    setForm((prev) => ({
      ...prev,
      eventDate: date,
      timeSlot: slot,
      consent: false, // the next customer has not agreed yet
      hallId: hallId || filterHall || prev.hallId || halls[0]?.id || "",
    }));
    setShowModal("BOOKING");
  }

  async function createEntry(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const isBlockedDate = showModal === "BLOCK";
    const res = await fetch("/api/dashboard/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, isBlockedDate }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || L("Could not create booking.", "বুকিং তৈরি করা গেল না।"));
      return;
    }
    setShowModal("NONE");
    setSuccess(
      isBlockedDate
        ? L(`Date blocked (${data.booking.eventDate} ${data.booking.timeSlot}, Bangladesh time).`, `তারিখ ব্লক হয়েছে (${data.booking.eventDate}, ${tr(SLOT_LABELS, data.booking.timeSlot)}, বাংলাদেশ সময়)।`)
        : L(`Booking ${data.booking.referenceCode} created with database lock.`, `বুকিং ${data.booking.referenceCode} তৈরি হয়েছে।`)
    );
    setForm((prev) => ({ ...prev, customerName: "", customerPhone: "", notes: "", consent: false, guestCount: "", advanceAmount: "", customTotalRent: "" }));
    loadAll();
  }

  async function importNotebook(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setError("");
    try {
      const res = await fetch("/api/dashboard/bookings/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hallId: form.hallId, text: importText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportResults([{ line: 0, ok: false, message: data.error || L("Could not import.", "ইমপোর্ট করা গেল না।") }]);
        return;
      }
      setImportResults(data.results);
      // Keep only the lines that still need fixing.
      const failed = new Set(data.results.filter((r: { ok: boolean }) => !r.ok).map((r: { line: number }) => r.line));
      setImportText(importText.split(/\r?\n/).filter((_, i) => failed.has(i + 1)).join("\n"));
      loadAll();
    } catch {
      setImportResults([{ line: 0, ok: false, message: L("Network error. Check the calendar before trying again.", "নেটওয়ার্ক সমস্যা। আবার চেষ্টার আগে ক্যালেন্ডার দেখে নিন।") }]);
    } finally {
      setImporting(false);
    }
  }

  async function updateStatus(id: string, status: string, reason?: string) {
    setError("");
    setSuccess("");
    const res = await fetch(`/api/dashboard/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, cancelReason: reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || L("Conflict or permission error.", "সময়টি নিয়ে দ্বন্দ্ব বা অনুমতি নেই।"));
      return;
    }
    const refund = data.booking.refundDueAmount;
    setSuccess(
      status !== "CANCELLED"
        ? L(`Updated booking status to ${status}.`, `বুকিংয়ের অবস্থা এখন: ${tr(STATUS_LABELS, status)}।`)
        : refund === null
          ? L("Booking cancelled. It has no written refund rules, so agree the refund with the customer.", "বুকিং বাতিল হয়েছে। লিখিত ফেরতের নিয়ম নেই, তাই গ্রাহকের সাথে ফেরত ঠিক করুন।")
          : L(`Booking cancelled. Rent to refund by the agreed rules: ${formatBdt(refund)}.`, `বুকিং বাতিল হয়েছে। নিয়ম অনুযায়ী ভাড়া ফেরত: ${formatBdt(refund)}।`)
    );
    loadAll();
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setError("");
    const res = await fetch(`/api/dashboard/bookings/${rescheduleTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventDate: rescheduleDate,
        timeSlot: rescheduleSlot,
        disaster,
        acceptedTotal: priceChange?.newTotal,
      }),
    });
    const data = await res.json();
    if (data.priceChange) {
      setPriceChange(data.priceChange);
      return;
    }
    if (!res.ok) {
      setError(data.error || L("Could not reschedule — slot conflict.", "তারিখ বদলানো গেল না — সময়টি নেওয়া।"));
      return;
    }
    setRescheduleTarget(null);
    setSuccess(`Rescheduled ${data.booking.referenceCode} to ${rescheduleDate} (${rescheduleSlot}).`);
    loadAll();
  }

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, BookingItem[]>();
    for (const b of bookings) {
      const list = map.get(b.eventDate) || [];
      list.push(b);
      map.set(b.eventDate, list);
    }
    return map;
  }, [bookings]);

  const monthCells = useMemo(() => {
    const [y, m] = calendarMonth.split("-").map(Number);
    const firstWeekday = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: { iso: string; day: number }[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ iso: "", day: 0 });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        iso: `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        day,
      });
    }
    return cells;
  }, [calendarMonth]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const visibleHalls = useMemo(
    () => (filterHall ? halls.filter((h) => h.id === filterHall) : halls),
    [filterHall, halls]
  );

  function getDayAvailabilityState(isoDate: string): {
    label: string;
    dotClass: string;
    cellBg: string;
  } {
    const dayItems = bookingsByDate.get(isoDate) || [];
    const activeLocks = dayItems.filter(
      (b) => b.status === "CONFIRMED" || b.status === "ON_HOLD"
    );
    if (activeLocks.length === 0) {
      return {
        label: L("Available", "ফাঁকা আছে"),
        dotClass: "bg-emerald-500",
        cellBg: "bg-white",
      };
    }

    const hallsToCheck = visibleHalls.length > 0 ? visibleHalls : [{ id: "_all", name: L("Hall", "হল") }];
    let totalSlots = hallsToCheck.length * 2;
    let lockedSlots = 0;
    for (const h of hallsToCheck) {
      const hBookings =
        h.id === "_all" ? activeLocks : activeLocks.filter((b) => b.hall.id === h.id);
      if (hBookings.some((b) => bookingOccupiesSlot(b, "DAY"))) lockedSlots++;
      if (hBookings.some((b) => bookingOccupiesSlot(b, "NIGHT"))) lockedSlots++;
    }
    if (lockedSlots === 0) {
      totalSlots = 2;
      if (activeLocks.some((b) => bookingOccupiesSlot(b, "DAY"))) lockedSlots++;
      if (activeLocks.some((b) => bookingOccupiesSlot(b, "NIGHT"))) lockedSlots++;
    }

    if (lockedSlots >= totalSlots) {
      return {
        label: L("Booked", "বুকড"),
        dotClass: "bg-rose-500",
        cellBg: "bg-rose-50/50",
      };
    }
    return {
      label: L("Partial", "আংশিক"),
      dotClass: "bg-amber-500",
      cellBg: "bg-amber-50/40",
    };
  }

  function renderBookingActions(b: BookingItem, compact = false) {
    return (
      <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "justify-end"}`}>
        {b.status === "PENDING" && (
          <>
            <button
              type="button"
              onClick={() => updateStatus(b.id, "CONFIRMED")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Check className="h-3 w-3" /> {L("Confirm", "নিশ্চিত করুন")}
            </button>
            <button
              type="button"
              onClick={() => updateStatus(b.id, "ON_HOLD")}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Clock className="h-3 w-3" /> {L("Hold", "হোল্ড")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(L(`Reject booking ${b.referenceCode}? This cannot be undone.`, `বুকিং ${b.referenceCode} নাকচ করবেন? এটি আর ফেরানো যাবে না।`))) updateStatus(b.id, "REJECTED");
              }}
              className="rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
            >
              {L("Reject", "নাকচ")}
            </button>
          </>
        )}
        {b.status === "ON_HOLD" && (
          <button
            type="button"
            onClick={() => updateStatus(b.id, "CONFIRMED")}
            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            {L("Confirm", "নিশ্চিত করুন")}
          </button>
        )}
        {["CONFIRMED", "ON_HOLD"].includes(b.status) && (
          <>
            <button
              type="button"
              onClick={() => {
                setRescheduleTarget(b);
                setPriceChange(null);
                setDisaster(false);
                setRescheduleDate(b.eventDate);
                setRescheduleSlot(b.timeSlot);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {L("Reschedule", "তারিখ বদল")}
            </button>
            <button
              type="button"
              onClick={() => {
                setCancelTarget(b);
                setCancelReason("CUSTOMER");
              }}
              className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              {L("Cancel", "বাতিল")}
            </button>
          </>
        )}
        {b.conflict && (
          <span className="rounded-lg bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-800">{L("Slot already taken", "সময়টি আগেই নেওয়া")}</span>
        )}
        {!b.isBlockedDate && (
          <a
            href={b.quoteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {L("Quote", "কোটেশন")}
          </a>
        )}
        {!b.isBlockedDate && (
          <a
            href={b.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            title={L("Message on WhatsApp", "হোয়াটসঅ্যাপে বার্তা")}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {compact ? "WhatsApp" : ""}
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{L("Calendar & Bookings", "ক্যালেন্ডার ও বুকিং")}</h1>
          <p className="text-sm text-slate-600">
            {L("Interactive month, week, and daily hall schedules with atomic double-booking protection.", "মাস, সপ্তাহ ও দিনের হল সূচি; একই সময় দুইবার বুক হয় না।")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setImportResults([]);
              setShowModal("IMPORT");
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {L("Import notebook", "খাতা থেকে আনুন")}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, eventDate: selectedDay }));
              setShowModal("BLOCK");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Ban className="h-4 w-4 text-rose-600" /> {L("Block Date", "তারিখ ব্লক")}
          </button>
          <button
            type="button"
            onClick={() => openBookingModalForSlot(selectedDay)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" /> {L("Walk-in / Phone Booking", "সরাসরি / ফোন বুকিং")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
          {translateError(error, lang)}
          </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
          {success}
        </div>
      )}

      {/* Filters & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2.5">
          <select
            value={filterHall}
            onChange={(e) => setFilterHall(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          >
            <option value="">{L("All Halls", "সব হল")}</option>
            {halls.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          >
            <option value="">{L("All Statuses", "সব অবস্থা")}</option>
            <option value="PENDING">{L("Pending", "অপেক্ষমাণ")}</option>
            <option value="ON_HOLD">{L("On Hold", "হোল্ডে")}</option>
            <option value="CONFIRMED">{L("Confirmed", "নিশ্চিত")}</option>
            <option value="COMPLETED">{L("Completed", "সম্পন্ন")}</option>
            <option value="CANCELLED">{L("Cancelled", "বাতিল")}</option>
            <option value="REJECTED">{L("Rejected", "নাকচ")}</option>
          </select>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { id: "MONTH", label: L("Month Grid", "মাস"), Icon: LayoutGrid },
              { id: "WEEK", label: L("Week View", "সপ্তাহ"), Icon: CalendarRange },
              { id: "DAY", label: L("Daily View", "দিন"), Icon: CalendarDays },
              { id: "LIST", label: L("List Table", "তালিকা"), Icon: List },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === id
                  ? "bg-brand-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-white hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* MONTH GRID VIEW */}
      {viewMode === "MONTH" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalendarMonth(shiftMonthStr(calendarMonth, -1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                aria-label={L("Previous month", "আগের মাস")}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="min-w-[160px] text-center text-base font-bold text-slate-900">
                {formatMonthHeading(calendarMonth, lang)}
              </h2>
              <button
                type="button"
                onClick={() => setCalendarMonth(shiftMonthStr(calendarMonth, 1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                aria-label={L("Next month", "পরের মাস")}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCalendarMonth(getCurrentMonthStr())}
                className="ml-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {L("Today", "আজ")}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> {L("Available", "ফাঁকা আছে")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> {L("Partially Available", "আংশিক ফাঁকা")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> {L("Booked / Blocked", "বুকড / ব্লক")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold text-gold-700">
                  {L("Fri/Sat", "শুক্র/শনি")}
                </span>{" "}
                {L("Weekend", "সাপ্তাহিক ছুটি")}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold uppercase text-slate-500">
                {WEEKDAYS.map(([wdEn, wdBn], idx) => (
                  <div
                    key={L(wdEn, wdBn)}
                    className={`py-2.5 ${
                      idx === 5 || idx === 6 ? "bg-gold-50/70 text-gold-700" : ""
                    }`}
                  >
                    {L(wdEn, wdBn)}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
                {monthCells.map((cell, idx) => {
                  const weekdayIdx = idx % 7;
                  const isWeekend = weekdayIdx === 5 || weekdayIdx === 6;
                  if (!cell.iso) {
                    return (
                      <div
                        key={`blank-${idx}`}
                        className={`min-h-[120px] ${isWeekend ? "bg-gold-50/20" : "bg-slate-50/60"}`}
                      />
                    );
                  }
                  const dayItems = bookingsByDate.get(cell.iso) || [];
                  const avail = getDayAvailabilityState(cell.iso);
                  const isToday = cell.iso === todayIso;
                  return (
                    <div
                      key={cell.iso}
                      className={`flex min-h-[124px] flex-col p-2 transition ${
                        isWeekend ? "bg-gold-50/30" : avail.cellBg
                      } ${isToday ? "ring-2 ring-inset ring-brand-500" : ""}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                              isToday ? "bg-brand-700 text-white" : "text-slate-800"
                            }`}
                          >
                            {cell.day}
                          </span>
                          <span
                            className={`h-2 w-2 rounded-full ${avail.dotClass}`}
                            title={avail.label}
                          />
                        </div>
                        {cell.iso >= todayInDhaka() && (
                          <button
                            type="button"
                            onClick={() => openBookingModalForSlot(cell.iso)}
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 hover:bg-brand-100"
                            title={L(`Add booking on ${cell.iso}`, `${cell.iso} তারিখে বুকিং যোগ করুন`)}
                          >
                            {L("+ Book", "+ বুক")}
                          </button>
                        )}
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {dayItems.slice(0, 3).map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedBooking(b)}
                            className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-semibold transition ${
                              PILL_CLASS[b.status] || "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                            title={`${slotShortLabel(b.timeSlot)} · ${b.hall.name} · ${
                              b.isBlockedDate ? "BLOCKED" : b.customerName ?? b.customer.name
                            } (${tr(STATUS_LABELS, b.status)})`}
                          >
                            {slotShortLabel(b.timeSlot)}:{" "}
                            {b.isBlockedDate ? "BLOCKED" : b.customerName ?? b.customer.name}
                          </button>
                        ))}
                        {dayItems.length > 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDay(cell.iso);
                              setViewMode("DAY");
                            }}
                            className="w-full text-left text-[10px] font-semibold text-brand-700 hover:underline"
                          >
                            +{dayItems.length - 3} {L("more", "আরও")}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* WEEK VIEW */}
      {viewMode === "WEEK" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                aria-label={L("Previous week", "আগের সপ্তাহ")}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                {weekDates[0]} — {weekDates[6]}
              </h2>
              <button
                type="button"
                onClick={() => setWeekStart(addDays(weekStart, 7))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                aria-label={L("Next week", "পরের সপ্তাহ")}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(startOfWeek(todayIso))}
                className="ml-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {L("This Week", "এই সপ্তাহ")}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="w-24 px-3 py-2.5 font-bold uppercase text-slate-500">{L("Slot", "সময়")}</th>
                  {weekDates.map((iso, idx) => {
                    const isWeekend = idx === 5 || idx === 6;
                    return (
                      <th
                        key={iso}
                        className={`border-l border-slate-200 px-3 py-2.5 ${
                          isWeekend ? "bg-gold-50/70 text-gold-700" : "text-slate-700"
                        } ${iso === todayIso ? "text-brand-700" : ""}`}
                      >
                        <div className="font-bold">{L(...WEEKDAYS[idx])}</div>
                        <div className="text-[11px] font-medium opacity-80">{iso.slice(5)}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(["DAY", "NIGHT"] as const).map((slot) => (
                  <tr key={slot}>
                    <td className="bg-slate-50 px-3 py-4 font-bold text-slate-700">{slot}</td>
                    {weekDates.map((iso, idx) => {
                      const items = (bookingsByDate.get(iso) || []).filter((b) =>
                        bookingOccupiesSlot(b, slot)
                      );
                      const isWeekend = idx === 5 || idx === 6;
                      return (
                        <td
                          key={iso}
                          className={`border-l border-slate-200 p-2 align-top ${
                            isWeekend ? "bg-gold-50/20" : ""
                          }`}
                        >
                          <div className="space-y-1.5">
                            {items.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => setSelectedBooking(b)}
                                className={`block w-full rounded-lg border p-1.5 text-left transition ${
                                  PILL_CLASS[b.status] || "bg-slate-100 border-slate-200"
                                }`}
                              >
                                <div className="truncate font-bold">
                                  {b.isBlockedDate ? "BLOCKED" : b.customerName ?? b.customer.name}
                                </div>
                                <div className="truncate text-[10px] opacity-80">
                                  {b.hall.name} · {tr(STATUS_LABELS, b.status)}
                                </div>
                              </button>
                            ))}
                            {iso >= todayInDhaka() && (
                              <button
                                type="button"
                                onClick={() => openBookingModalForSlot(iso, slot)}
                                className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 py-1 text-[10px] font-semibold text-slate-500 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
                              >
                                <Plus className="h-3 w-3" /> {L("Add", "যোগ")}
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* DAILY VIEW */}
      {viewMode === "DAY" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDay(addDays(selectedDay, -1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold"
              />
              <button
                type="button"
                onClick={() => setSelectedDay(addDays(selectedDay, 1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDay(todayIso)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {L("Today", "আজ")}
              </button>
            </div>
            <div className="text-xs font-semibold text-slate-500">
              {visibleHalls.length} {L("hall", "হল")}{visibleHalls.length === 1 ? "" : "s"} {L("shown", "দেখানো হচ্ছে")}
            </div>
          </div>

          <div className="space-y-4">
            {visibleHalls.map((h) => {
              const hallDayItems = (bookingsByDate.get(selectedDay) || []).filter(
                (b) => b.hall.id === h.id
              );
              return (
                <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="mb-3 text-sm font-bold text-slate-900">{h.name}</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {(["DAY", "NIGHT"] as const).map((slot) => {
                      const matches = hallDayItems.filter((b) => bookingOccupiesSlot(b, slot));
                      return (
                        <div
                          key={slot}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                              {slot} {L("Slot", "সময়")}
                            </span>
                            {selectedDay >= todayInDhaka() && (
                              <button
                                type="button"
                                onClick={() => openBookingModalForSlot(selectedDay, slot, h.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100"
                              >
                                <Plus className="h-3 w-3" /> {L("Book Slot", "সময়টি বুক করুন")}
                              </button>
                            )}
                          </div>
                          {matches.length === 0 ? (
                            <div className="rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                              {L("Available for booking", "বুকিংয়ের জন্য ফাঁকা")}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {matches.map((b) => (
                                <div
                                  key={b.id}
                                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="font-bold text-slate-900">
                                        {b.isBlockedDate
                                          ? L("Maintenance / Blocked", "মেরামত / ব্লক")
                                          : b.customerName ?? b.customer.name}
                                      </div>
                                      <div className="text-slate-500">
                                        {b.referenceCode} · {tr(EVENT_LABELS, b.eventType)} · {b.guestCount} {L("guests", "অতিথি")}
                                      </div>
                                    </div>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                        BADGE_CLASS[b.status] || "bg-slate-100"
                                      }`}
                                    >
                                      {tr(STATUS_LABELS, b.status)}
</span>
                                  </div>
                                  {!b.isBlockedDate && (
                                    <div className="mt-2 flex gap-3 text-[11px]">
                                      <span>{L("Rent:", "ভাড়া:")} {formatBdt(b.totalRentPayable)}</span>
                                      <span
                                        className={
                                          b.ledger.rentDue > 0
                                            ? "font-semibold text-rose-600"
                                            : "text-emerald-700"
                                        }
                                      >
                                        {L("Due:", "বাকি:")} {formatBdt(b.ledger.rentDue)}
                                      </span>
                                    </div>
                                  )}
                                  <div className="mt-2.5">{renderBookingActions(b, true)}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Selected Booking Quick Action Panel */}
      {selectedBooking && viewMode !== "LIST" && (
        <section className="rounded-2xl border-2 border-brand-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-500">
                  {selectedBooking.referenceCode}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    BADGE_CLASS[selectedBooking.status] || "bg-slate-100"
                  }`}
                >
                  {tr(STATUS_LABELS, selectedBooking.status)}
                </span>
              </div>
              <h3 className="mt-1 text-lg font-bold text-slate-900">
                {selectedBooking.isBlockedDate
                  ? L("Maintenance / Blocked Date", "মেরামত / ব্লক করা তারিখ")
                  : selectedBooking.customerName ?? selectedBooking.customer.name}
              </h3>
              <p className="text-sm text-slate-600">
                {selectedBooking.hall.name} · {selectedBooking.eventDate} ({tr(SLOT_LABELS, selectedBooking.timeSlot)}{L(", Bangladesh time) ·", ", বাংলাদেশ সময়) ·")}{" "}
                {selectedBooking.isBlockedDate
                  ? selectedBooking.notes || L("Staff block", "কর্মীর ব্লক")
                  : `${tr(EVENT_LABELS, selectedBooking.eventType)} · ${selectedBooking.guestCount} ${L("guests", "অতিথি")} · ${selectedBooking.customer.phone}`}
              </p>
              {selectedBooking.representativePhone && (
                <p className="text-sm text-slate-600">
                  {L("Representative:", "প্রতিনিধি:")} {selectedBooking.representativeName},{" "}
                  <a href={`tel:${selectedBooking.representativePhone}`} className="text-brand-700 hover:underline">
                    {selectedBooking.representativePhone}
                  </a>
                </p>
              )}
              {selectedBooking.videoCallRequested && (
                <p className="text-sm font-semibold text-blue-700">{L("Wants a video call", "ভিডিও কল চান")}</p>
              )}
              {!selectedBooking.isBlockedDate && (
                <p className="mt-1 text-xs font-medium text-slate-700">
                  {L("Rent:", "ভাড়া:")} <strong>{formatBdt(selectedBooking.totalRentPayable)}</strong> {L("· Paid:", "· পরিশোধ:")}{" "}
                  <strong className="text-emerald-700">
                    {formatBdt(selectedBooking.ledger.rentPaid)}
                  </strong>{" "}
                  {L("· Due:", "· বাকি:")}{" "}
                  <strong className="text-rose-700">
                    {formatBdt(selectedBooking.ledger.rentDue)}
                  </strong>
                </p>
              )}
            </div>
            <div className="flex items-start gap-2">
              {renderBookingActions(selectedBooking, true)}
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={L("Close booking details", "বুকিংয়ের বিবরণ বন্ধ করুন")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      )}

      {waitlist.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">{L("Waitlist (", "অপেক্ষার তালিকা (")}{waitlist.length})</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {waitlist.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-slate-700">
                  <strong className="text-slate-900">{w.name}</strong> ({w.phone}{L(") wants", ") চান")} {w.hall.name}, {w.eventDate}{" "}
                  {tr(SLOT_LABELS, w.timeSlot)} {L("(Bangladesh time)", "(বাংলাদেশ সময়)")}
                </span>
                {w.whatsappUrl ? (
                  <a
                    href={w.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    {L("Date is free: tell them", "তারিখ ফাঁকা: তাঁকে জানান")}
                    {w.offerExpiresAt && ` before ${dateTimeInDhaka(w.offerExpiresAt)}`}
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">{L("Waiting", "অপেক্ষায়")}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Bookings Table (always accessible below calendar or standalone in LIST mode) */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3 text-sm font-bold text-slate-900">
          {L("All Bookings (", "সব বুকিং (")}{bookings.length})
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{L("Ref / Date", "রেফ / তারিখ")}</th>
              <th className="px-4 py-3">{L("Hall & Event", "হল ও অনুষ্ঠান")}</th>
              <th className="px-4 py-3">{L("Customer", "গ্রাহক")}</th>
              <th className="px-4 py-3">{L("Rent / Due", "ভাড়া / বাকি")}</th>
              <th className="px-4 py-3">{L("Status", "অবস্থা")}</th>
              <th className="px-4 py-3 text-right">{L("Actions", "কাজ")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-mono text-xs font-bold text-slate-900">
                    {b.referenceCode}
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <CalendarDays className="h-3 w-3" /> {b.eventDate} ({tr(SLOT_LABELS, b.timeSlot)}{L(", Bangladesh time)", ", বাংলাদেশ সময়)")}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{b.hall.name}</div>
                  <div className="text-xs text-slate-500">
                    {b.isBlockedDate
                      ? L("Maintenance / Block", "মেরামত / ব্লক")
                      : `${tr(EVENT_LABELS, b.eventType)} · ${b.guestCount} ${L("guests", "অতিথি")} · ${tr(SOURCE_LABELS, b.source)}`}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{b.customerName ?? b.customer.name}</div>
                  <div className="text-xs text-slate-500">{b.customer.phone}</div>
                  {b.representativePhone && (
                    <div className="text-xs text-slate-500">
                      {L("Representative:", "প্রতিনিধি:")} {b.representativeName}, {b.representativePhone}
                    </div>
                  )}
                  {b.videoCallRequested && (
                    <div className="text-xs font-semibold text-blue-700">{L("Wants a video call", "ভিডিও কল চান")}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  {b.isBlockedDate ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    <>
                      <div className="font-bold text-slate-900">
                        {formatBdt(b.totalRentPayable)}
                      </div>
                      <div className={b.ledger.rentDue > 0 ? "text-rose-600" : "text-emerald-700"}>
                        {L("Due:", "বাকি:")} {formatBdt(b.ledger.rentDue)}
                      </div>
                    </>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      BADGE_CLASS[b.status] || "bg-slate-100"
                    }`}
                  >
                    {tr(STATUS_LABELS, b.status)}
                  </span>
                  {b.status === "ON_HOLD" && b.holdExpiresAt && (
                    <div className="mt-0.5 text-[10px] text-blue-700">
                      {L("Exp:", "শেষ:")} {dateTimeInDhaka(b.holdExpiresAt)}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right">{renderBookingActions(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Walk-in / Block Modal */}
      {(showModal === "BOOKING" || showModal === "BLOCK") && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={createEntry}
            className="max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            {error && (
              <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm font-medium text-rose-700">
                {translateError(error, lang)}
              </p>
            )}
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {showModal === "BLOCK"
                  ? L("Block Date for Maintenance / Private Event", "মেরামত বা ব্যক্তিগত অনুষ্ঠানের জন্য তারিখ ব্লক")
                  : L("Add Walk-in / Phone Booking", "সরাসরি / ফোন বুকিং যোগ করুন")}
              </h2>
              <button type="button" onClick={() => setShowModal("NONE")}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                required
                value={form.hallId}
                onChange={(e) => setForm({ ...form, hallId: e.target.value })}
                className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {halls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={form.timeSlot}
                onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="DAY">{L("Day", "দিন")}</option>
                <option value="NIGHT">{L("Night", "রাত")}</option>
                <option value="FULL_DAY">{L("Full Day", "সারাদিন")}</option>
              </select>
              <p className="col-span-2 text-xs text-slate-500">{L("Date and slot are in Bangladesh time.", "তারিখ ও সময় বাংলাদেশ সময়ে।")}</p>
            </div>

            {showModal === "BOOKING" && (
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder={L("Customer Name", "গ্রাহকের নাম")}
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="tel"
                  placeholder={L("017XXXXXXXX or +44...", "017XXXXXXXX বা +44...")}
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <select
                  value={form.eventType}
                  onChange={(e) => setForm({ ...form, eventType: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="WEDDING">{L("Wedding", "বিয়ে")}</option>
                  <option value="RECEPTION">{L("Reception", "রিসেপশন")}</option>
                  <option value="HOLUD">{L("Holud", "হলুদ")}</option>
                  <option value="CORPORATE">{L("Corporate", "কর্পোরেট")}</option>
                  <option value="SEMINAR">{L("Seminar", "সেমিনার")}</option>
                </select>
                <input
                  type="number"
                  min={10}
                  placeholder={L("Guests (optional)", "অতিথি (ঐচ্ছিক)")}
                  value={form.guestCount}
                  onChange={(e) => setForm({ ...form, guestCount: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="CONFIRMED">{L("Confirmed (Lock slot)", "নিশ্চিত (সময় আটকে যাবে)")}</option>
                  <option value="ON_HOLD">{L("Temporary Hold (Auto-expire)", "সাময়িক হোল্ড (নিজে শেষ হবে)")}</option>
                </select>
                <select
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="WALK_IN">{L("Walk-in", "সরাসরি এসে")}</option>
                  <option value="PHONE">{L("Phone Booking", "ফোন বুকিং")}</option>
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder={L("Advance received (BDT)", "অগ্রিম পাওয়া গেছে (টাকা)")}
                  value={form.advanceAmount}
                  onChange={(e) => setForm({ ...form, advanceAmount: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <select
                  aria-label={L("Advance payment method", "অগ্রিমের মাধ্যম")}
                  value={form.advanceMethod}
                  onChange={(e) => setForm({ ...form, advanceMethod: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([value, l]) => (
                    <option key={value} value={value}>
                      {l[lang]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder={L("Agreed total rent with VAT (empty = list price)", "ঠিক করা মোট ভাড়া, ভ্যাটসহ (খালি = তালিকার দাম)")}
                  value={form.customTotalRent}
                  onChange={(e) => setForm({ ...form, customTotalRent: e.target.value })}
                  className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            )}

            <textarea
              rows={2}
              placeholder={L("Reason / internal booking notes", "কারণ / ভেতরের নোট")}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            {showModal !== "BLOCK" && (
              <label className="flex items-start gap-2 text-xs font-medium text-slate-700">
                <input type="checkbox" required checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                <span>
                  {L("The customer agreed to the", "গ্রাহক সম্মতি দিয়েছেন:")} <a className="underline" href="/legal/terms" target="_blank">{L("terms", "শর্তাবলি")}</a> {L("and", "ও")}{" "}
                  <a className="underline" href="/legal/privacy" target="_blank">{L("privacy policy", "গোপনীয়তা নীতি")}</a>.
                </span>
              </label>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {showModal === "BLOCK" ? L("Confirm Date Block", "ব্লক নিশ্চিত করুন") : L("Create Booking", "বুকিং তৈরি করুন")}
            </button>
          </form>
        </div>
      )}

      {/* Notebook import */}
      {showModal === "IMPORT" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={importNotebook}
            className="max-h-[92vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">{L("Import bookings from the notebook", "খাতা থেকে বুকিং আনুন")}</h2>
            <p className="text-sm text-slate-600">
              {L("One booking per line: date, slot (DAY, NIGHT or FULL_DAY), name, phone, advance, total rent. The last two can be empty. Write the date as DD-MM-YYYY (day first) or YYYY-MM-DD. Bangla digits work. You can also paste these columns from Excel.", "প্রতি লাইনে একটি বুকিং: তারিখ, সময় (DAY, NIGHT বা FULL_DAY), নাম, ফোন, অগ্রিম, মোট ভাড়া। শেষ দুটি খালি থাকতে পারে। তারিখ DD-MM-YYYY (আগে দিন) বা YYYY-MM-DD। বাংলা সংখ্যা চলবে। Excel থেকে কলামগুলো পেস্টও করতে পারেন।")}
            </p>
            <select
              required
              aria-label={L("Hall", "হল")}
              value={form.hallId}
              onChange={(e) => setForm({ ...form, hallId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <textarea
              required
              rows={8}
              aria-label={L("Booking lines", "বুকিংয়ের লাইন")}
              placeholder="2027-02-12, NIGHT, Rahim Uddin, 01712345678, 30000, 120000"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
            />
            {importResults.length > 0 && (
              <ul role="status" className="max-h-48 space-y-1 overflow-y-auto text-xs">
                {importResults.map((r) => (
                  <li key={r.line} className={r.ok ? "text-emerald-700" : "font-medium text-rose-700"}>
                    {r.line > 0 && `Line ${r.line}: `}
                    {r.ok ? `${L("added", "যোগ হয়েছে")} ${r.message}` : translateError(r.message, lang)}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowModal("NONE")}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-sm"
              >
                {L("Close", "বন্ধ করুন")}
              </button>
              <button
                type="submit"
                disabled={importing}
                className="flex-1 rounded-xl bg-brand-700 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {importing ? L("Importing...", "আনা হচ্ছে...") : L("Import", "আনুন")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateStatus(cancelTarget.id, "CANCELLED", cancelReason);
              setCancelTarget(null);
            }}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">{L("Cancel", "বাতিল")} {cancelTarget.referenceCode}</h2>
            <label className="block text-sm text-slate-700">
              {L("Why is it cancelled? This decides the refund.", "কেন বাতিল হচ্ছে? এর ওপর ফেরত নির্ভর করে।")}
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="CUSTOMER">{L("The customer cancelled", "গ্রাহক বাতিল করেছেন")}</option>
                <option value="VENUE">{L("The hall cancelled", "হল বাতিল করেছে")}</option>
                <option value="DISASTER">{L("Flood, curfew or other disaster", "বন্যা, কারফিউ বা অন্য দুর্যোগ")}</option>
              </select>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-sm"
              >
                {L("Keep booking", "বুকিং রাখুন")}
              </button>
              <button type="submit" className="flex-1 rounded-xl bg-rose-700 py-2 text-sm font-semibold text-white">
                {L("Cancel booking", "বুকিং বাতিল করুন")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitReschedule}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              {L("Reschedule", "তারিখ বদল")} {rescheduleTarget.referenceCode}
            </h2>
            <input
              type="date"
              required
              value={rescheduleDate}
              onChange={(e) => {
                setRescheduleDate(e.target.value);
                setPriceChange(null);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={rescheduleSlot}
              onChange={(e) => {
                setRescheduleSlot(e.target.value);
                setPriceChange(null);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="DAY">{L("Day", "দিন")}</option>
              <option value="NIGHT">{L("Night", "রাত")}</option>
              <option value="FULL_DAY">{L("Full Day", "সারাদিন")}</option>
            </select>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={disaster}
                onChange={(e) => {
                  setDisaster(e.target.checked);
                  setPriceChange(null);
                }}
              />
              {L("Moved because of a disaster. No price change if the agreed rules allow it.", "দুর্যোগের কারণে সরানো। নিয়মে থাকলে দাম বদলাবে না।")}
            </label>
            {error && <p role="alert" className="text-sm font-medium text-rose-700">{translateError(error, lang)}</p>}
            {priceChange && (
              <p role="status" className="rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">
                {L("Rent changes from", "ভাড়া বদলে")} {formatBdt(priceChange.oldTotal)} {L("to", "থেকে")} <strong>{formatBdt(priceChange.newTotal)}</strong>{L(". Tell the customer, then confirm.", "। গ্রাহককে জানিয়ে নিশ্চিত করুন।")}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-sm"
              >
                {L("Cancel", "বাতিল")}
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-brand-700 py-2 text-sm font-semibold text-white"
              >
                {priceChange ? L("Confirm new price", "নতুন দাম নিশ্চিত করুন") : L("Save Schedule", "নতুন সূচি রাখুন")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
