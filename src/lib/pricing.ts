import { safeJsonParse } from "./phone";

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
}

export interface PricingVenue {
  vatPercent: number;
  defaultSecurityDeposit: number;
  specialDatesJson: string;
}

export interface PricingPackage {
  name: string;
  price: number;
  outsideCateringCharge?: number;
  lightingCharge?: number;
  decorationCharge?: number;
}

export interface PricingAddons {
  outsideCatering?: number;
  lighting?: number;
  decoration?: number;
  extraAcHours?: number;
  overtimeHours?: number;
  discountAmount?: number;
}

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
}

/** Today's date in Bangladesh as YYYY-MM-DD, whatever timezone the server runs in. */
export function todayInDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}

/** True only for real calendar dates written as YYYY-MM-DD (rejects 2027-02-31). */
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
  specialDatesJson: string
): DateTierInfo {
  const specialMap = safeJsonParse<Record<string, SpecialDateTag>>(specialDatesJson, {});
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

  const addonsTotal =
    outsideCateringCharge +
    lightingCharge +
    decorationCharge +
    extraAcCharge +
    overtimeCharge;

  const subtotalBeforeDiscount = adjustedBaseRent + addonsTotal;
  const discountAmount = Math.min(
    subtotalBeforeDiscount,
    Math.max(0, Math.round(addons?.discountAmount ?? 0))
  );
  const taxableAmount = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const vatPercent = Math.max(0, venue.vatPercent || 0);
  const vatAmount = Math.round((taxableAmount * vatPercent) / 100);
  const totalRentPayable = taxableAmount + vatAmount;
  const securityDepositRequired = Math.max(0, venue.defaultSecurityDeposit || 0);

  return {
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
