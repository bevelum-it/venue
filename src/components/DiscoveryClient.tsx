"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Calendar,
  CalendarCheck,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { DICT } from "@/lib/i18n";
import { useLang } from "@/lib/lang";
import { photo } from "@/lib/photo";
import { formatBdt } from "@/lib/phone";
import { checkedOn } from "@/lib/hall-facts";

export interface PublicVenueSummary {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  verifiedAt: string | null;
  city: string;
  area: string;
  address: string;
  coverImageUrl: string | null;
  phone: string;
  whatsapp: string | null;
  priceVisibility: string;
  hallCount: number;
  maxDining: number;
  maxWaiting: number;
  startingPrice: number | null;
  facilities: string[];
  dateStatus: "AVAILABLE" | "PARTIAL" | null;
}

export function DiscoveryClient({
  initialVenues,
}: {
  initialVenues: PublicVenueSummary[];
}) {
  const { lang, L } = useLang();
  const t = DICT[lang];

  const [venues, setVenues] = useState<PublicVenueSummary[]>(initialVenues);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [capacity, setCapacity] = useState("");
  const [date, setDate] = useState("");
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(false);

  async function runSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (area.trim()) params.set("area", area.trim());
      if (capacity) params.set("capacity", capacity);
      if (date) params.set("date", date);
      if (budget) params.set("budget", budget);
      const res = await fetch(`/api/public/venues?${params.toString()}`);
      const data = await res.json();
      setVenues(data.venues || []);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setQ("");
    setArea("");
    setCapacity("");
    setDate("");
    setBudget("");
    setVenues(initialVenues);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 text-white">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=800&q=50')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/40 bg-gold-500/15 px-3.5 py-1 text-xs font-semibold text-gold-200">
              <Sparkles className="h-3.5 w-3.5" />
              {lang === "bn"
                ? "সিলেট ও বাংলাদেশের ভেরিফায়েড কনভেনশন হল"
                : "Live Pilot in Sylhet, Bangladesh"}
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="mt-4 text-base text-slate-200 sm:text-lg">{t.heroSubtitle}</p>
          </div>

          {/* Search Form */}
          <form
            id="search"
            onSubmit={runSearch}
            className="mx-auto mt-10 max-w-5xl rounded-2xl bg-white p-3 text-slate-900 shadow-2xl sm:p-4"
          >
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
              <div className="relative md:col-span-2">
                <MapPin className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder={lang === "bn" ? "এলাকা" : "Area / City"}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
              <div className="relative md:col-span-2">
                <Users className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <select
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-2 text-sm outline-none transition focus:border-brand-500 focus:bg-white"
                >
                  <option value="">{t.guestsLabel}</option>
                  <option value="200">{L("200+ guests", "২০০+ অতিথি")}</option>
                  <option value="400">{L("400+ guests", "৪০০+ অতিথি")}</option>
                  <option value="600">{L("600+ guests", "৬০০+ অতিথি")}</option>
                  <option value="800">{L("800+ guests", "৮০০+ অতিথি")}</option>
                  <option value="1000">{L("1000+ guests", "১০০০+ অতিথি")}</option>
                </select>
              </div>
              <div className="relative md:col-span-2">
                <Calendar className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-2 text-sm outline-none transition focus:border-brand-500 focus:bg-white"
                />
              </div>
              <div className="relative md:col-span-2">
                <Wallet className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <select
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  aria-label={L("Budget", "বাজেট")}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-2 text-sm outline-none transition focus:border-brand-500 focus:bg-white"
                >
                  <option value="">{L("Any budget", "যেকোনো বাজেট")}</option>
                  {[50000, 80000, 120000, 200000].map((n) => (
                    <option key={n} value={n}>
                      {L(`Up to ${formatBdt(n)}`, `${formatBdt(n)} পর্যন্ত`)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 disabled:opacity-60 md:col-span-12"
              >
                <Search className="h-4 w-4" />
                {loading ? "..." : lang === "bn" ? "খুঁজুন" : "Search"}
              </button>
            </div>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <BadgeCheck className="h-4 w-4 text-brand-400" />
              {lang === "bn" ? "সকল হল KYC ভেরিফায়েড" : "KYC-Verified Venues"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="h-4 w-4 text-brand-400" />
              {lang === "bn" ? "ডাবল-বুকিং প্রতিরোধী ক্যালেন্ডার" : "Conflict-Free Live Calendar"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-brand-400" />
              {lang === "bn" ? "সরাসরি ভেন্যুতে পেমেন্ট" : "Direct Payment to Venue"}
            </span>
          </div>
        </div>
      </section>

      {/* Verified Venue Directory */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {lang === "bn" ? "ভেরিফায়েড কনভেনশন হলসমূহ" : "Verified Convention Halls"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {lang === "bn"
                ? `${venues.length}টি ভেরিফায়েড ভেন্যু পাওয়া গেছে`
                : `Showing ${venues.length} verified venue${venues.length === 1 ? "" : "s"}`}
              {date ? L(` available on ${date}`, ` · ${date} তারিখে ফাঁকা`) : ""}
            </p>
          </div>
          {(q || area || capacity || date || budget) && (
            <button
              type="button"
              onClick={reset}
              className="text-sm font-semibold text-brand-700 hover:underline"
            >
              {t.resetFilters}
            </button>
          )}
        </div>

        {venues.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-base font-medium text-slate-700">{t.noVenuesFound}</p>
            <button
              type="button"
              onClick={reset}
              className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {t.resetFilters}
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <article
                key={v.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="relative h-52 w-full overflow-hidden bg-slate-200">
                  <img
                    src={photo(v.coverImageUrl || "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop", 640)}
                    loading="lazy"
                    alt={v.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-brand-800 shadow">
                      <BadgeCheck className="h-3.5 w-3.5 text-brand-600" />
                      {t.verifiedBadge}
                      {v.verifiedAt && ` · ${checkedOn(v.verifiedAt, lang)}`}
                    </span>
                    {v.dateStatus && (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold shadow ${
                          v.dateStatus === "AVAILABLE"
                            ? "bg-emerald-600 text-white"
                            : "bg-amber-500 text-white"
                        }`}
                      >
                        {v.dateStatus === "AVAILABLE" ? t.available : t.partial}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {lang === "bn" && v.nameBn ? v.nameBn : v.name}
                      </h3>
                      {v.nameBn && lang === "en" && (
                        <p className="font-bn text-xs text-slate-500">{v.nameBn}</p>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-600">
                    <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
                    {v.area}, {v.city}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{v.hallCount}</div>
                      <div className="text-[11px] text-slate-500">{t.hallsCount}</div>
                    </div>
                    <div className="border-x border-slate-200">
                      <div className="text-sm font-bold text-slate-900">{v.maxDining}</div>
                      <div className="text-[11px] text-slate-500">{t.diningCap}</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{v.maxWaiting}</div>
                      <div className="text-[11px] text-slate-500">{t.waitingCap}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {v.facilities.slice(0, 4).map((f) => (
                      <span
                        key={f}
                        className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800"
                      >
                        {f}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto pt-5">
                    <div className="mb-3 flex items-baseline justify-between border-t border-slate-100 pt-3">
                      <span className="text-xs text-slate-500">
                        {v.priceVisibility === "QUOTE_ON_REQUEST"
                          ? t.quoteOnRequest
                          : t.startingFrom}
                      </span>
                      <span className="text-base font-bold text-brand-800">
                        {v.startingPrice !== null
                          ? formatBdt(v.startingPrice)
                          : lang === "bn"
                            ? "কোটেশন"
                            : "Contact Venue"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        href={`/v/${v.slug}`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
                      >
                        {t.viewHallBtn}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <a
                        href={`tel:${v.phone}`}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 text-slate-600 transition hover:bg-slate-50 hover:text-brand-700"
                        title={`${L("Call", "কল করুন")} ${v.phone}`}
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Two-sided Value Prop */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">{t.forHostsTitle}</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>• {L("Search any convention hall directly by name or area.", "নাম বা এলাকা দিয়ে যেকোনো কনভেনশন হল খুঁজুন।")}</li>
              <li>• {L("Check live Day, Night, and Full Day slot availability.", "দিন, রাত ও সারাদিনের ফাঁকা সময় সরাসরি দেখুন।")}</li>
              <li>• {L("Estimate wedding, holud, or seminar costs with Logno & weekend rules.", "লগ্ন ও সাপ্তাহিক ছুটির হিসাবসহ বিয়ে, হলুদ বা সেমিনারের খরচ জানুন।")}</li>
              <li>• {L("Track booking status and download bilingual PDF receipts with zero signup.", "অ্যাকাউন্ট ছাড়াই বুকিংয়ের অবস্থা দেখুন ও রসিদ নামান।")}</li>
            </ul>
            <Link
              href="/track"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
            >
              {t.trackBooking} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-7">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white">
              <Wallet className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">{t.forOwnersTitle}</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li>• {L("A private dashboard for owners, managers, reception and finance.", "মালিক, ম্যানেজার, রিসেপশন ও হিসাব বিভাগের জন্য আলাদা ড্যাশবোর্ড।")}</li>
              <li>• {L("Your own venue page that Google can find.", "গুগলে পাওয়া যায় এমন আপনার নিজের ভেন্যু পেজ।")}</li>
              <li>• {L("The same date and time cannot be booked twice.", "একই তারিখ ও সময় দুইবার বুক হয় না।")}</li>
              <li>• {L("Rent and refundable deposits are kept apart, with bKash/Nagad receipts.", "ভাড়া ও ফেরতযোগ্য জামানতের আলাদা হিসাব, বিকাশ/নগদ রসিদসহ।")}</li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
              >
                {t.listVenue}
              </Link>
              <Link
                href="/login"
                className="rounded-xl border border-brand-300 bg-white px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50"
              >
                {t.venueLogin}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-900 py-8 text-center text-xs text-slate-400">
        <p>© {new Date().getFullYear()} VenueFlow — Bevelum IT · {L("Sylhet, Bangladesh", "সিলেট, বাংলাদেশ")}</p>
        <p className="mt-1">
          {L("Customers pay convention halls directly. VenueFlow does not hold booking deposits.", "গ্রাহক সরাসরি হলকে টাকা দেন। VenueFlow কোনো অগ্রিম রাখে না।")}
        </p>
      </footer>
    </div>
  );
}
