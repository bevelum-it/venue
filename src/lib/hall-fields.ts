import { RuleError } from "./booking-rules";

// Shared by the owner forms and the API, so a new hall field is added in one place.
export const HALL_REQUIRED_FIELDS = [
  { key: "capacityDining", label: "Dining capacity (seated)" },
  { key: "capacityWaiting", label: "Waiting capacity" },
  { key: "capacitySeminar", label: "Seminar capacity" },
  { key: "basePriceDay", label: "Day rent (BDT)" },
  { key: "basePriceNight", label: "Night rent (BDT)" },
  { key: "basePriceFullDay", label: "Full-day rent (BDT)" },
] as const;

/** Left blank, these are saved as 0: no surcharge, no extra rate, size not shown. */
export const HALL_OPTIONAL_FIELDS = [
  { key: "weekendSurchargePercent", label: "Weekend surcharge (%)" },
  { key: "peakSeasonSurchargePercent", label: "Peak season surcharge (%)" },
  { key: "lognoSurchargePercent", label: "Logno date surcharge (%)" },
  { key: "offSeasonDiscountPercent", label: "Off-season discount (%)" },
  { key: "acIncludedHours", label: "AC hours included" },
  { key: "acExtraHourRate", label: "Extra AC rate (BDT/hour)" },
  { key: "overtimeHourRate", label: "Overtime rate (BDT/hour)" },
  { key: "sizeSqFt", label: "Size (sq ft)" },
] as const;

type HallFieldKey =
  | (typeof HALL_REQUIRED_FIELDS)[number]["key"]
  | (typeof HALL_OPTIONAL_FIELDS)[number]["key"];
export type HallNumbers = Record<HallFieldKey, number>;

export const MAX_INT = 2_147_483_647; // PostgreSQL integer column limit

/** Blank gives the fallback; anything else must be a whole number in range, never silently changed. */
export function wholeNumber(value: unknown, label: string, min: number, max: number, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new RuleError(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
}

const ALL_FIELDS = [...HALL_REQUIRED_FIELDS, ...HALL_OPTIONAL_FIELDS];

function readFields(body: Record<string, unknown>, fields: typeof ALL_FIELDS) {
  const values: Partial<HallNumbers> = {};
  for (const { key, label } of fields) {
    const required = HALL_REQUIRED_FIELDS.some((f) => f.key === key);
    const isPercent = key.endsWith("Percent");
    const raw = String(body[key] ?? "").trim();
    if (required && !raw) return { error: `${label} is required.` };

    const value = Number(raw);
    const max = isPercent ? 100 : MAX_INT;
    // NaN fails every comparison, so text is refused here too.
    const valid = value >= (required ? 1 : 0) && value <= max;
    if (!valid || (!isPercent && !Number.isInteger(value))) {
      return { error: `${label} is not a valid number.` };
    }
    values[key] = value;
  }
  return { values };
}

/** For a new hall: every required number must be there. */
export const readHallNumbers = (body: Record<string, unknown>) =>
  readFields(body, ALL_FIELDS) as { values: HallNumbers } | { error: string };

/** For a change: checks only the numbers that were sent, so the others stay as they are. */
export const readSentHallNumbers = (body: Record<string, unknown>) =>
  readFields(body, ALL_FIELDS.filter(({ key }) => body[key] !== undefined));
