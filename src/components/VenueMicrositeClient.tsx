"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { DICT, Lang } from "@/lib/i18n";
import { buildWhatsAppUrl, formatBdt, isAbroad, safeJsonParse, toIntlPhone } from "@/lib/phone";
import { calculateBookingEstimate, TimeSlotType, todayInDhaka } from "@/lib/pricing";
import { describePolicy, parseCharges, parsePolicy, slotHours, SlotTimes } from "@/lib/booking-rules";
import { PhoneInput } from "./PhoneInput";
import { PriceLines } from "./PriceLines";

export interface MicrositeHall extends SlotTimes {
  id: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  imagesJson: string;
  capacityDining: number;
  capacityWaiting: number;
  capacitySeminar: number;
  sizeSqFt: number;
  facilitiesJson: string;
  basePriceDay: number;
  basePriceNight: number;
  basePriceFullDay: number;
  weekendSurchargePercent: number;
  peakSeasonSurchargePercent: number;
  lognoSurchargePercent: number;
  offSeasonDiscountPercent: number;
  acIncludedHours: number;
  acExtraHourRate: number;
  overtimeHourRate: number;
  chargesJson: string;
  plateCostEstimate: number | null;
}

export interface MicrositePackage {
  id: string;
  hallId: string | null;
  name: string;
  nameBn: string | null;
  eventType: string;
  slotType: string;
  price: number;
  outsideCateringCharge: number;
  lightingCharge: number;
  decorationCharge: number;
  inclusionsJson: string;
}

export interface MicrositeVenue {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  city: string;
  area: string;
  address: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  description: string;
  descriptionBn: string | null;
  coverImageUrl: string | null;
  galleryJson: string;
  operatingHours: string;
  priceVisibility: string;
  vatPercent: number;
  pricesIncludeVat: boolean;
  refundPolicyJson: string | null;
  defaultSecurityDeposit: number;
  specialDatesJson: string;
  halls: MicrositeHall[];
  packages: MicrositePackage[];
}

interface DayAvail {
  date: string;
  day: number;
  status: "AVAILABLE" | "PARTIAL" | "BOOKED";
  dayLocked: boolean;
  nightLocked: boolean;
  freeSlots: ("DAY" | "NIGHT")[];
  tierTag: string;
  tierLabel: string;
  tierLabelBn: string;
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function VenueMicrositeClient({ venue }: { venue: MicrositeVenue }) {
  const [lang, setLang] = useState<Lang>("en");
  const t = DICT[lang];

  const gallery = useMemo(
    () => safeJsonParse<string[]>(venue.galleryJson, venue.coverImageUrl ? [venue.coverImageUrl] : []),
    [venue.galleryJson, venue.coverImageUrl]
  );

  const [selectedHallId, setSelectedHallId] = useState(venue.halls[0]?.id || "");
  const [month, setMonth] = useState(() => todayInDhaka().slice(0, 7));
  const [days, setDays] = useState<DayAvail[]>([]);
  const [loadingCal, setLoadingCal] = useState(false);

  const [selectedDate, setSelectedDate] = useState("");
  const [timeSlot, setTimeSlot] = useState<TimeSlotType>("NIGHT");
  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [eventType, setEventType] = useState("WEDDING");
  const [guestCount, setGuestCount] = useState(400);

  const [includeOutsideCatering, setIncludeOutsideCatering] = useState(false);
  const [includeLighting, setIncludeLighting] = useState(false);
  const [includeDecoration, setIncludeDecoration] = useState(false);
  const [extraAcHours, setExtraAcHours] = useState(0);
  const [optionalChargeIds, setOptionalChargeIds] = useState<string[]>([]);
  const [acceptPolicy, setAcceptPolicy] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [representativePhone, setRepresentativePhone] = useState("");
  const [videoCallRequested, setVideoCallRequested] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmedResult, setConfirmedResult] = useState<{
    referenceCode: string;
    trackingUrl: string;
    whatsappVenueUrl: string;
    quoteUrl: string | null;
  } | null>(null);

  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  const selectedHall = venue.halls.find((h) => h.id === selectedHallId) || venue.halls[0];
  const hallPackages = venue.packages.filter(
    (p) => p.slotType === timeSlot && (!p.hallId || p.hallId === selectedHall?.id)
  );
  const selectedPkg = hallPackages.find((p) => p.id === selectedPackageId) || null;

  useEffect(() => {
    if (!selectedHallId) return;
    let current = true;
    const load = () =>
      fetch(
        `/api/public/venues/${venue.slug}/availability?hallId=${encodeURIComponent(
          selectedHallId
        )}&month=${encodeURIComponent(month)}`
      )
        .then((r) => r.json())
        .then((d) => current && d.days && setDays(d.days))
        .catch(() => {}); // keep the last calendar; the server checks the slot again anyway
    setLoadingCal(true);
    setDays([]);
    load().finally(() => current && setLoadingCal(false));
    const timer = setInterval(() => !document.hidden && load(), 20_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [selectedHallId, month, venue.slug]);

  const selectedDayInfo = days.find((d) => d.date === selectedDate);
  const slotTaken = Boolean(
    selectedDayInfo &&
      ((timeSlot !== "NIGHT" && selectedDayInfo.dayLocked) || (timeSlot !== "DAY" && selectedDayInfo.nightLocked))
  );
  const intlPhone = toIntlPhone(customerPhone);
  const fromAbroad = intlPhone !== null && isAbroad(intlPhone);
  const policy = parsePolicy(venue.refundPolicyJson);
  const optionalCharges = parseCharges(selectedHall?.chargesJson).filter((c) => c.optional);
  const hallId = selectedHall?.id;
  useEffect(() => {
    setOptionalChargeIds([]);
  }, [hallId]);
  useEffect(() => {
    setWaitlisted(false);
  }, [hallId, selectedDate, timeSlot]);

  const estimate = useMemo(() => {
    if (!selectedHall || !selectedDate) return null;
    return calculateBookingEstimate({
      hall: selectedHall,
      venue,
      eventDate: selectedDate,
      timeSlot,
      packageItem: selectedPkg,
      addons: {
        outsideCatering: includeOutsideCatering ? selectedPkg?.outsideCateringCharge || 20000 : 0,
        lighting: includeLighting ? selectedPkg?.lightingCharge || 15000 : 0,
        decoration: includeDecoration ? selectedPkg?.decorationCharge || 25000 : 0,
        extraAcHours,
        optionalChargeIds,
      },
    });
  }, [
    selectedHall,
    venue,
    selectedDate,
    timeSlot,
    selectedPkg,
    includeOutsideCatering,
    includeLighting,
    includeDecoration,
    extraAcHours,
    optionalChargeIds,
  ]);

  const firstWeekdayOffset = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  }, [month]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    if (!selectedDate || !selectedHall) {
      setErrorMsg("Please select an available date on the calendar first.");
      return;
    }
    setSubmitting(true);
    try {
      if (slotTaken) {
        const res = await fetch("/api/public/waitlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hallId: selectedHall.id,
            eventDate: selectedDate,
            timeSlot,
            customerName,
            customerPhone,
          }),
        });
        const data = await res.json();
        if (res.ok) setWaitlisted(true);
        else setErrorMsg(data.error || "Could not join the waitlist.");
        return;
      }
      const res = await fetch("/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueSlug: venue.slug,
          hallId: selectedHall.id,
          packageId: selectedPkg?.id ?? null,
          eventDate: selectedDate,
          timeSlot,
          eventType,
          guestCount,
          includeOutsideCatering,
          includeLighting,
          includeDecoration,
          extraAcHours,
          optionalChargeIds,
          acceptPolicy,
          customerName,
          customerPhone,
          ...(fromAbroad ? { representativeName, representativePhone } : {}),
          videoCallRequested,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not submit booking request.");
        return;
      }
      setConfirmedResult({
        referenceCode: data.referenceCode,
        trackingUrl: data.trackingUrl,
        whatsappVenueUrl: data.whatsappVenueUrl,
        quoteUrl: data.quoteUrl,
      });
    } catch {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const venueWaUrl = buildWhatsAppUrl(
    venue.whatsapp || venue.phone,
    `Assalamu Alaikum ${venue.name}, I found your convention hall on VenueFlow and want to check available dates.`
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar lang={lang} onToggleLang={() => setLang(lang === "en" ? "bn" : "en")} />

      {/* Hero Cover */}
      <section className="relative bg-slate-900 text-white">
        <div className="relative h-72 w-full overflow-hidden sm:h-96">
          <img
            src={
              venue.coverImageUrl ||
              "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1600&q=80"
            }
            alt={venue.name}
            className="h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600/90 px-3 py-1 text-xs font-semibold text-white">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {t.verifiedBadge}
                </span>
                <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                  {lang === "bn" && venue.nameBn ? venue.nameBn : venue.name}
                </h1>
                {venue.nameBn && lang === "en" && (
                  <p className="font-bn text-lg text-slate-200">{venue.nameBn}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-brand-400" />
                    {venue.address}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-4 w-4 text-brand-400" />
                    {venue.operatingHours}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={`tel:${venue.phone}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow hover:bg-slate-100"
                >
                  <Phone className="h-4 w-4 text-brand-700" />
                  {t.callVenue}
                </a>
                <a
                  href={venueWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  {t.whatsappVenue}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Content: About, Gallery, Halls, Packages */}
          <div className="space-y-8 lg:col-span-7">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-slate-900">
                {lang === "bn" ? "ভেন্যু সম্পর্কে" : "About this Venue"}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                {lang === "bn" && venue.descriptionBn ? venue.descriptionBn : venue.description}
              </p>

              {gallery.length > 0 && (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {gallery.map((img, i) => (
                    <button
                      type="button"
                      key={i}
                      onClick={() => setLightboxImg(img)}
                      className="overflow-hidden rounded-xl border border-slate-200"
                    >
                      <img
                        src={img}
                        alt={`${venue.name} photo ${i + 1}`}
                        className="h-24 w-full object-cover transition hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Halls Section */}
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-slate-900">
                {lang === "bn" ? "হলসমূহ ও ধারণক্ষমতা" : "Halls & Capacities"}
              </h2>
              {venue.halls.map((hall) => {
                const imgs = safeJsonParse<string[]>(hall.imagesJson, []);
                const facs = safeJsonParse<string[]>(hall.facilitiesJson, []);
                const isSelected = hall.id === selectedHallId;
                return (
                  <div
                    key={hall.id}
                    onClick={() => {
                      setSelectedHallId(hall.id);
                      setSelectedPackageId("");
                    }}
                    className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-sm transition ${
                      isSelected
                        ? "border-brand-600 ring-2 ring-brand-500/20"
                        : "border-slate-200 hover:border-brand-300"
                    }`}
                  >
                    <div className="grid gap-4 sm:grid-cols-12">
                      {imgs[0] && (
                        <img
                          src={imgs[0]}
                          alt={hall.name}
                          className="h-36 w-full rounded-xl object-cover sm:col-span-4"
                        />
                      )}
                      <div className={imgs[0] ? "sm:col-span-8" : "sm:col-span-12"}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-bold text-slate-900">
                              {lang === "bn" && hall.nameBn ? hall.nameBn : hall.name}
                            </h3>
                            {hall.sizeSqFt > 0 && (
                              <p className="text-xs text-slate-500">{hall.sizeSqFt.toLocaleString()} sq ft</p>
                            )}
                          </div>
                          {isSelected && (
                            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                              Selected
                            </span>
                          )}
                        </div>
                        {hall.description && (
                          <p className="mt-1.5 text-sm text-slate-600">{hall.description}</p>
                        )}
                        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                          <div>
                            <div className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                              <Users className="h-3.5 w-3.5 text-brand-600" />
                              {hall.capacityDining}
                            </div>
                            <div className="text-[11px] text-slate-500">{t.diningCap} (Seated)</div>
                          </div>
                          <div className="border-x border-slate-200">
                            <div className="text-sm font-bold text-slate-900">{hall.capacityWaiting}</div>
                            <div className="text-[11px] text-slate-500">{t.waitingCap}</div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-900">{hall.capacitySeminar}</div>
                            <div className="text-[11px] text-slate-500">{t.seminarCap}</div>
                          </div>
                        </div>

                        {venue.priceVisibility === "EXACT" && (
                          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-700">
                            <span>Day: <strong>{formatBdt(hall.basePriceDay)}</strong></span>
                            <span>Night: <strong>{formatBdt(hall.basePriceNight)}</strong></span>
                            <span>Full Day: <strong>{formatBdt(hall.basePriceFullDay)}</strong></span>
                          </div>
                        )}
                        {venue.priceVisibility === "STARTING_FROM" && (
                          <p className="mt-3 text-xs text-slate-700">
                            Starting from <strong>{formatBdt(Math.min(hall.basePriceDay, hall.basePriceNight))}</strong>
                          </p>
                        )}
                        {venue.priceVisibility === "QUOTE_ON_REQUEST" && (
                          <p className="mt-3 text-xs font-medium text-amber-700">{t.quoteOnRequest}</p>
                        )}

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {facs.map((f) => (
                            <span
                              key={f}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Event Packages */}
            {venue.packages.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                  <Package className="h-5 w-5 text-brand-700" />
                  {lang === "bn" ? "ইভেন্ট প্যাকেজসমূহ" : "Event Packages"}
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {venue.packages.map((pkg) => {
                    const inc = safeJsonParse<string[]>(pkg.inclusionsJson, []);
                    return (
                      <div
                        key={pkg.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-slate-900">
                            {lang === "bn" && pkg.nameBn ? pkg.nameBn : pkg.name}
                          </h3>
                          <span className="rounded bg-gold-100 px-2 py-0.5 text-[11px] font-semibold text-gold-700">
                            {pkg.eventType}
                          </span>
                        </div>
                        {venue.priceVisibility !== "QUOTE_ON_REQUEST" && (
                          <div className="mt-1 text-lg font-bold text-brand-800">
                            {formatBdt(pkg.price)}
                          </div>
                        )}
                        <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                          {inc.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Live Availability Calendar + Price Calculator + Booking Form */}
          <aside className="lg:col-span-5">
            <div className="sticky top-20 space-y-5">
              {/* Calendar Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <CalendarIcon className="h-5 w-5 text-brand-700" />
                    {lang === "bn" ? "ফাঁকা তারিখ দেখুন" : "Availability Calendar"}
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setMonth(shiftMonth(month, -1))}
                      className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[116px] text-center text-xs font-semibold text-slate-700">
                      {formatMonthLabel(month)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMonth(shiftMonth(month, 1))}
                      className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Hall Selector */}
                <div className="mt-3">
                  <select
                    value={selectedHallId}
                    onChange={(e) => {
                      setSelectedHallId(e.target.value);
                      setSelectedDate("");
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium outline-none focus:border-brand-500"
                  >
                    {venue.halls.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} (Dining {h.capacityDining})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Weekday Headers */}
                <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
                  {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="mt-1 grid grid-cols-7 gap-1">
                  {Array.from({ length: firstWeekdayOffset }).map((_, i) => (
                    <div key={`empty-${i}`} />
                  ))}
                  {days.map((d) => {
                    const isSelected = d.date === selectedDate;
                    const cls =
                      d.status === "BOOKED"
                        ? `bg-rose-100 text-rose-700 line-through ${isSelected ? "border-rose-600 ring-1 ring-rose-600" : "border-rose-200"}`
                        : d.status === "PARTIAL"
                          ? isSelected
                            ? "bg-amber-600 text-white border-amber-700"
                            : "bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200"
                          : isSelected
                            ? "bg-brand-700 text-white border-brand-800 shadow"
                            : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100";

                    return (
                      <button
                        type="button"
                        key={d.date}
                        disabled={d.date < todayInDhaka() || loadingCal}
                        onClick={() => {
                          setSelectedDate(d.date);
                          if (d.dayLocked && !d.nightLocked) setTimeSlot("NIGHT");
                          if (d.nightLocked && !d.dayLocked) setTimeSlot("DAY");
                        }}
                        title={`${d.date}: ${d.status} • ${d.tierLabel}`}
                        className={`relative flex h-10 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition disabled:opacity-40 ${cls}`}
                      >
                        <span>{d.day}</span>
                        {d.tierTag === "LOGNO" && (
                          <span className="h-1 w-1 rounded-full bg-gold-500" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-emerald-200" /> {t.available}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-amber-300" /> {t.partial}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-rose-200" /> {t.booked}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-gold-500" /> Logno
                  </span>
                </div>
              </div>

              {/* Price Calculator & Booking Request Form */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === "bn" ? "মূল্য হিসাব ও বুকিং রিকোয়েস্ট" : "Price Estimator & Request"}
                </h2>

                {confirmedResult ? (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                    <h3 className="mt-2 text-lg font-bold text-emerald-900">
                      Booking Request Submitted!
                    </h3>
                    <p className="mt-1 text-xs text-emerald-800">
                      Your unique tracking reference:
                    </p>
                    <div className="mt-2 inline-block rounded-lg bg-white px-4 py-2 font-mono text-lg font-bold text-slate-900 shadow-sm">
                      {confirmedResult.referenceCode}
                    </div>
                    <div className="mt-4 flex flex-col gap-2">
                      <a
                        href={confirmedResult.whatsappVenueUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Notify Venue on WhatsApp
                      </a>
                      {confirmedResult.quoteUrl && (
                        <Link
                          href={confirmedResult.quoteUrl}
                          className="inline-flex items-center justify-center rounded-xl border border-emerald-300 bg-white px-4 py-2.5 font-bn text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          বাংলা কোটেশন দেখুন
                        </Link>
                      )}
                      <Link
                        href={confirmedResult.trackingUrl}
                        className="inline-flex items-center justify-center rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Track Booking Status
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                    {!selectedDate && (
                      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                        {t.selectDatePrompt}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-xs font-medium text-slate-700">{t.eventDateLabel}</label>
                        <input
                          type="date"
                          required
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-700">{t.timeSlotLabel}</label>
                        <select
                          value={timeSlot}
                          onChange={(e) => setTimeSlot(e.target.value as TimeSlotType)}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        >
                          <option value="DAY">
                            Day {selectedHall && slotHours(selectedHall, "DAY")} {selectedDayInfo?.dayLocked ? "(Booked)" : ""}
                          </option>
                          <option value="NIGHT">
                            Night {selectedHall && slotHours(selectedHall, "NIGHT")} {selectedDayInfo?.nightLocked ? "(Booked)" : ""}
                          </option>
                          <option value="FULL_DAY">
                            Full Day {selectedHall && slotHours(selectedHall, "FULL_DAY")}{" "}
                            {selectedDayInfo?.dayLocked || selectedDayInfo?.nightLocked ? "(Booked)" : ""}
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-xs font-medium text-slate-700">Event Type</label>
                        <select
                          value={eventType}
                          onChange={(e) => setEventType(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        >
                          <option value="WEDDING">Wedding / Biye</option>
                          <option value="RECEPTION">Walima / Reception</option>
                          <option value="HOLUD">Gaye Holud</option>
                          <option value="CORPORATE">Corporate Event</option>
                          <option value="SEMINAR">Seminar / Conference</option>
                          <option value="BIRTHDAY">Birthday / Anniversary</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-700">Est. Guests</label>
                        <input
                          type="number"
                          min={20}
                          max={
                            selectedHall &&
                            Math.max(selectedHall.capacityDining, selectedHall.capacityWaiting, selectedHall.capacitySeminar)
                          }
                          value={guestCount}
                          onChange={(e) => setGuestCount(Number(e.target.value))}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        />
                      </div>
                    </div>

                    {hallPackages.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-slate-700">Optional Package</label>
                        <select
                          value={selectedPkg?.id ?? ""}
                          onChange={(e) => setSelectedPackageId(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        >
                          <option value="">Base Hall Rent Only</option>
                          {hallPackages.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                      <div className="font-semibold text-slate-700">Optional Add-ons</div>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeOutsideCatering}
                          onChange={(e) => setIncludeOutsideCatering(e.target.checked)}
                        />
                        Outside catering fee ({formatBdt(selectedPkg?.outsideCateringCharge || 20000)})
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeLighting}
                          onChange={(e) => setIncludeLighting(e.target.checked)}
                        />
                        Additional lighting setup ({formatBdt(selectedPkg?.lightingCharge || 15000)})
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeDecoration}
                          onChange={(e) => setIncludeDecoration(e.target.checked)}
                        />
                        Stage decoration add-on ({formatBdt(selectedPkg?.decorationCharge || 25000)})
                      </label>
                      {optionalCharges.map((c) => (
                        <label key={c.id} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={optionalChargeIds.includes(c.id)}
                            onChange={(e) =>
                              setOptionalChargeIds((ids) =>
                                e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id)
                              )
                            }
                          />
                          {c.label} ({formatBdt(c.amount)})
                        </label>
                      ))}
                      {!!selectedHall?.acExtraHourRate && (
                        <div className="flex items-center justify-between pt-1">
                          <span>Extra AC hours ({formatBdt(selectedHall.acExtraHourRate)}/hr)</span>
                          <input
                            type="number"
                            min={0}
                            max={8}
                            value={extraAcHours}
                            onChange={(e) => setExtraAcHours(Number(e.target.value))}
                            className="w-14 rounded border border-slate-200 px-2 py-0.5 text-right"
                          />
                        </div>
                      )}
                    </div>

                    {/* Estimate Summary */}
                    {estimate && venue.priceVisibility !== "QUOTE_ON_REQUEST" && (
                      <div className="rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-xs">
                        <PriceLines breakdown={estimate.breakdown} lang={lang} />
                        <div className="mt-1.5 flex justify-between text-slate-700">
                          <span>{t.depositLabel}</span>
                          <span className="font-semibold">{formatBdt(estimate.securityDepositRequired)}</span>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-500">{t.depositNote}</p>
                        {selectedHall.plateCostEstimate && (
                          <p className="mt-1.5 text-slate-700">
                            {lang === "bn" ? "খাবারের আনুমানিক খরচ (ভাড়ার বাইরে): " : "Estimated food cost (not in the rent): "}
                            {formatBdt(selectedHall.plateCostEstimate)} × {guestCount} ={" "}
                            <strong>{formatBdt(selectedHall.plateCostEstimate * guestCount)}</strong>
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2.5 pt-1">
                      <input
                        type="text"
                        required
                        placeholder="Your full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                      />
                      <PhoneInput
                        onChange={setCustomerPhone}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                      />
                    </div>
                    {!slotTaken && fromAbroad && (
                      <fieldset className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                        <legend className="px-1 text-xs font-semibold text-slate-700">{t.representativeTitle}</legend>
                        <input
                          type="text"
                          required
                          aria-label={t.representativeName}
                          placeholder={t.representativeName}
                          value={representativeName}
                          onChange={(e) => setRepresentativeName(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        />
                        <input
                          type="tel"
                          required
                          aria-label={t.representativePhone}
                          placeholder="017XXXXXXXX"
                          value={representativePhone}
                          onChange={(e) => setRepresentativePhone(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                        />
                      </fieldset>
                    )}
                    {!slotTaken && (
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={videoCallRequested}
                          onChange={(e) => setVideoCallRequested(e.target.checked)}
                        />
                        {t.videoCall}
                      </label>
                    )}
                    <textarea
                      rows={2}
                      placeholder="Special requirements or preferred call time (optional)"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                    />

                    {!slotTaken &&
                      (policy ? (
                        <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-700">
                          <div className="font-semibold text-slate-900">
                            {lang === "bn" ? "বাতিল ও ফেরতের নিয়ম" : "Cancellation and refund rules"}
                          </div>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            {describePolicy(policy, lang).map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                          <label className="mt-2 flex items-center gap-2 font-semibold">
                            <input
                              type="checkbox"
                              required
                              checked={acceptPolicy}
                              onChange={(e) => setAcceptPolicy(e.target.checked)}
                            />
                            {lang === "bn" ? "আমি নিয়মগুলো পড়েছি ও মানি" : "I have read and accept these rules"}
                          </label>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600">
                          {lang === "bn"
                            ? "এই হল এখনো লিখিত ফেরতের নিয়ম দেয়নি। টাকা দেওয়ার আগে জেনে নিন।"
                            : "This hall has no written refund rules yet. Ask before you pay."}
                        </p>
                      ))}

                    {slotTaken && (
                      <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                        {waitlisted
                          ? lang === "bn"
                            ? "আপনি অপেক্ষার তালিকায় আছেন। তারিখটি খালি হলে হল আপনাকে জানাবে।"
                            : "You are on the waitlist. The hall will contact you if this date becomes free."
                          : lang === "bn"
                            ? "এই সময়টি আগেই নেওয়া হয়েছে। নাম ও ফোন দিয়ে অপেক্ষার তালিকায় থাকতে পারেন।"
                            : "This slot is already taken. Leave your name and phone to join the waitlist."}
                      </p>
                    )}

                    {errorMsg && (
                      <div className="rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || waitlisted}
                      className="w-full rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 disabled:opacity-60"
                    >
                      {submitting
                        ? "Submitting..."
                        : slotTaken
                          ? lang === "bn"
                            ? "অপেক্ষার তালিকায় যোগ দিন"
                            : "Join the waitlist"
                          : t.submitRequest}
                    </button>
                    <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                      {t.noAccountNeeded}
                    </p>
                  </form>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setLightboxImg(null)}
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxImg}
            alt="Gallery preview"
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
