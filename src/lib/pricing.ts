import { parseCharges } from "./booking-rules";

export type TimeSlotType = "DAY" | "NIGHT" | "FULL_DAY" | "CUSTOM";
export const isTimeSlot = (value: string): value is TimeSlotType =>
  ["DAY", "NIGHT", "FULL_DAY", "CUSTOM"].includes(value);
export type SpecialDateTag = "LOGNO" | "PEAK" | "OFF_SEASON";

export interface PricingHall {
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
  chargesJson: unknown;
}

export interface PricingVenue {
  vatPercent: number;
  pricesIncludeVat: boolean;
  defaultSecurityDeposit: number;
  specialDatesJson: unknown;
}

export interface PricingPackage {
  name: string;
  price: number;
  outsideCateringCharge?: number;
  lightingCharge?: number;
  decorationCharge?: number;
}

export type PricingAddons = {
  outsideCatering?: number;
  lighting?: number;
  decoration?: number;
  extraAcHours?: number;
  overtimeHours?: number;
  discountAmount?: number;
  optionalChargeIds?: string[];
};

export type PriceLine = {
  label: string;
  labelBn: string;
  amount: number;
};

/** Saved with the booking, so the quote, booking and receipt always show the same lines. */
export type PriceBreakdown = {
  lines: PriceLine[];
  vatPercent: number;
  vatAmount: number;
  vatIncluded: boolean;
  total: number;
};

export interface DateTierInfo {
  tag: SpecialDateTag | "WEEKEND" | "REGULAR";
  label: string;
  labelBn: string;
  percentDelta: number;
  isWeekend: boolean;
  isWinterPeak: boolean;
}

export interface PriceEstimateBreakdown {
  baseSlotRent: number;
  tierInfo: DateTierInfo;
  tierAdjustment: number;
  adjustedBaseRent: number;
  outsideCateringCharge: number;
  lightingCharge: number;
  decorationCharge: number;
  extraAcCharge: number;
  overtimeCharge: number;
  addonsTotal: number;
  subtotalBeforeDiscount: number;
  discountAmount: number;
  taxableAmount: number;
  vatPercent: number;
  vatAmount: number;
  totalRentPayable: number;
  securityDepositRequired: number;
  estimatedGrandTotalWithDeposit: number;
  breakdown: PriceBreakdown;
}

/** Today's date in Bangladesh as YYYY-MM-DD, whatever timezone the server runs in. */
export function todayInDhaka(): string {
  return dateInDhaka(new Date());
}

export function dateInDhaka(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(at);
}

/** Date and clock time for people who may be reading from another country. */
export function dateTimeInDhaka(at: Date | string): string {
  const text = new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });
  return `${text} (Bangladesh time)`;
}

/** True only for real calendar dates written as YYYY-MM-DD (rejects 2027-02-31). */
/** A "YYYY-MM-DD" day as Prisma wants it for a date column. */
export const dbDay = (day: string) => new Date(`${day}T00:00:00Z`);

/** A notebook's DD-MM-YYYY or DD/MM/YYYY (day first) as YYYY-MM-DD. Anything else is returned unchanged. */
export function fromNotebookDate(value: string): string {
  const m = value.match(/^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/);
  return m ? `${m[4]}-${m[3].padStart(2, "0")}-${m[1].padStart(2, "0")}` : value;
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const PEAK_MONTHS = new Set([1, 2, 11, 12]); // Bangladesh winter wedding peak season (Nov-Feb)

export function getDateTierInfo(
  eventDate: string,
  hall: Pick<
    PricingHall,
    | "weekendSurchargePercent"
    | "peakSeasonSurchargePercent"
    | "lognoSurchargePercent"
    | "offSeasonDiscountPercent"
  >,
  specialDatesJson: unknown
): DateTierInfo {
  const specialMap = (specialDatesJson ?? {}) as Record<string, SpecialDateTag>;
  const explicit = specialMap[eventDate];

  const [y, m, d] = eventDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dayOfWeek = dt.getUTCDay(); // 5 = Fri, 6 = Sat (Bangladesh weekend)
  const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
  const isWinterPeak = PEAK_MONTHS.has(m || 0);

  if (explicit === "LOGNO") {
    return {
      tag: "LOGNO",
      label: `Logno Date (+${hall.lognoSurchargePercent}%)`,
      labelBn: `লগ্ন তারিখ (+${hall.lognoSurchargePercent}%)`,
      percentDelta: hall.lognoSurchargePercent,
      isWeekend,
      isWinterPeak,
    };
  }

  if (explicit === "OFF_SEASON") {
    return {
      tag: "OFF_SEASON",
      label: `Off-Season (-${hall.offSeasonDiscountPercent}%)`,
      labelBn: `অফ-সিজন (-${hall.offSeasonDiscountPercent}%)`,
      percentDelta: -hall.offSeasonDiscountPercent,
      isWeekend,
      isWinterPeak,
    };
  }

  if (explicit === "PEAK") {
    return {
      tag: "PEAK",
      label: `Peak Season (+${hall.peakSeasonSurchargePercent}%)`,
      labelBn: `পিক সিজন (+${hall.peakSeasonSurchargePercent}%)`,
      percentDelta: hall.peakSeasonSurchargePercent,
      isWeekend,
      isWinterPeak,
    };
  }

  if (isWeekend) {
    return {
      tag: "WEEKEND",
      label: `Weekend Fri/Sat (+${hall.weekendSurchargePercent}%)`,
      labelBn: `সাপ্তাহিক ছুটি শুক্র/শনি (+${hall.weekendSurchargePercent}%)`,
      percentDelta: hall.weekendSurchargePercent,
      isWeekend,
      isWinterPeak,
    };
  }

  if (isWinterPeak) {
    return {
      tag: "PEAK",
      label: `Winter Peak Season (+${hall.peakSeasonSurchargePercent}%)`,
      labelBn: `শীতকালীন পিক সিজন (+${hall.peakSeasonSurchargePercent}%)`,
      percentDelta: hall.peakSeasonSurchargePercent,
      isWeekend,
      isWinterPeak,
    };
  }

  return {
    tag: "REGULAR",
    label: "Regular Day",
    labelBn: "সাধারণ দিন",
    percentDelta: 0,
    isWeekend,
    isWinterPeak,
  };
}

export function calculateBookingEstimate(params: {
  hall: PricingHall;
  venue: PricingVenue;
  eventDate: string;
  timeSlot: TimeSlotType;
  packageItem?: PricingPackage | null;
  addons?: PricingAddons;
}): PriceEstimateBreakdown {
  const { hall, venue, eventDate, timeSlot, packageItem, addons } = params;

  const baseSlotRent = packageItem
    ? packageItem.price
    : timeSlot === "DAY"
      ? hall.basePriceDay
      : timeSlot === "NIGHT"
        ? hall.basePriceNight
        : hall.basePriceFullDay;

  const tierInfo = getDateTierInfo(eventDate, hall, venue.specialDatesJson);
  const tierAdjustment = Math.round((baseSlotRent * tierInfo.percentDelta) / 100);
  const adjustedBaseRent = Math.max(0, baseSlotRent + tierAdjustment);

  const outsideCateringCharge = Math.max(0, Math.round(addons?.outsideCatering ?? 0));
  const lightingCharge = Math.max(0, Math.round(addons?.lighting ?? 0));
  const decorationCharge = Math.max(0, Math.round(addons?.decoration ?? 0));
  const extraAcCharge = Math.max(
    0,
    Math.round((addons?.extraAcHours ?? 0) * hall.acExtraHourRate)
  );
  const overtimeCharge = Math.max(
    0,
    Math.round((addons?.overtimeHours ?? 0) * hall.overtimeHourRate)
  );

  const charges = parseCharges(hall.chargesJson).filter(
    (c) => !c.optional || addons?.optionalChargeIds?.includes(c.id)
  );

  const addonsTotal =
    outsideCateringCharge +
    lightingCharge +
    decorationCharge +
    extraAcCharge +
    overtimeCharge +
    charges.reduce((sum, c) => sum + c.amount, 0);

  const subtotalBeforeDiscount = adjustedBaseRent + addonsTotal;
  const discountAmount = Math.min(
    subtotalBeforeDiscount,
    Math.max(0, Math.round(addons?.discountAmount ?? 0))
  );
  const taxableAmount = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const vatPercent = Math.max(0, venue.vatPercent || 0);
  const vatAmount = venue.pricesIncludeVat
    ? Math.round((taxableAmount * vatPercent) / (100 + vatPercent))
    : Math.round((taxableAmount * vatPercent) / 100);
  const totalRentPayable = venue.pricesIncludeVat ? taxableAmount : taxableAmount + vatAmount;
  const securityDepositRequired = Math.max(0, venue.defaultSecurityDeposit || 0);

  const lines: PriceLine[] = [
    packageItem
      ? { label: `Package: ${packageItem.name}`, labelBn: `প্যাকেজ: ${packageItem.name}`, amount: baseSlotRent }
      : { label: "Hall rent", labelBn: "হল ভাড়া", amount: baseSlotRent },
    { label: tierInfo.label, labelBn: tierInfo.labelBn, amount: adjustedBaseRent - baseSlotRent },
    { label: "Outside catering fee", labelBn: "বাইরের ক্যাটারিং ফি", amount: outsideCateringCharge },
    { label: "Lighting", labelBn: "আলোকসজ্জা", amount: lightingCharge },
    { label: "Stage decoration", labelBn: "স্টেজ সাজসজ্জা", amount: decorationCharge },
    { label: "Extra AC hours", labelBn: "অতিরিক্ত এসি ঘণ্টা", amount: extraAcCharge },
    { label: "Extra hours", labelBn: "অতিরিক্ত সময়", amount: overtimeCharge },
    ...charges.map((c) => ({ label: c.label, labelBn: c.label, amount: c.amount })),
    { label: "Discount", labelBn: "ছাড়", amount: -discountAmount },
  ].filter((line, i) => i === 0 || line.amount !== 0);

  return {
    breakdown: {
      lines,
      vatPercent,
      vatAmount,
      vatIncluded: venue.pricesIncludeVat,
      total: totalRentPayable,
    },
    baseSlotRent,
    tierInfo,
    tierAdjustment,
    adjustedBaseRent,
    outsideCateringCharge,
    lightingCharge,
    decorationCharge,
    extraAcCharge,
    overtimeCharge,
    addonsTotal,
    subtotalBeforeDiscount,
    discountAmount,
    taxableAmount,
    vatPercent,
    vatAmount,
    totalRentPayable,
    securityDepositRequired,
    estimatedGrandTotalWithDeposit: totalRentPayable + securityDepositRequired,
  };
}

const linesTotal = (b: PriceBreakdown) =>
  b.lines.reduce((sum, line) => sum + line.amount, 0) + (b.vatIncluded ? 0 : b.vatAmount);

/** Changes the breakdown to a new total by adding one line that explains the difference. */
export function adjustBreakdown(
  b: PriceBreakdown,
  total: number,
  vatAmount: number,
  label: string,
  labelBn: string
): PriceBreakdown {
  const next = { ...b, vatAmount, total };
  const amount = total - linesTotal(next);
  return amount === 0 ? next : { ...next, lines: [...b.lines, { label, labelBn, amount }] };
}

/** A negotiated total. It includes VAT. */
export function withAgreedTotal(b: PriceBreakdown, total: number): PriceBreakdown {
  if (total === b.total) return b;
  const vat = Math.round((total * b.vatPercent) / (100 + b.vatPercent));
  return adjustBreakdown(b, total, vat, "Agreed price adjustment", "আলোচনা সাপেক্ষে সমন্বয়");
}

/** Bookings made before breakdowns were saved get a single line that still adds up. */
export function readBreakdown(booking: {
  priceBreakdownJson: unknown;
  totalRentPayable: number;
  vatAmount: number;
}): PriceBreakdown {
  const saved = booking.priceBreakdownJson as PriceBreakdown | null;
  return (
    saved ?? {
      lines: [
        { label: "Hall rent and services", labelBn: "হল ভাড়া ও সেবা", amount: booking.totalRentPayable - booking.vatAmount },
      ],
      vatPercent: 0,
      vatAmount: booking.vatAmount,
      vatIncluded: false,
      total: booking.totalRentPayable,
    }
  );
}
