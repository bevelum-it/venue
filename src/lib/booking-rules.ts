// Hall and venue booking rules. Pure functions, shared by the server and the browser.
import { safeJsonParse } from "./phone";

export class RuleError extends Error {}

const DAY_MS = 86_400_000;
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const addDaysTo = (date: string, days: number) =>
  new Date(toMs(date) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY_MS);

const isWhole = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

export function hallMaxGuests(h: { capacityDining: number; capacityWaiting: number; capacitySeminar: number }) {
  return Math.max(h.capacityDining, h.capacityWaiting, h.capacitySeminar);
}

// --- Slot times ---

export interface SlotTimes {
  dayStart: string;
  dayEnd: string;
  nightStart: string;
  nightEnd: string;
  cleaningGapMinutes: number;
}

/** Returns the problem with these times, or null. A night slot may end after midnight. */
export function slotTimesProblem(t: SlotTimes): string | null {
  const minutes = [t.dayStart, t.dayEnd, t.nightStart, t.nightEnd].map((v) => {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  });
  if (minutes.some(Number.isNaN)) return "Slot times must look like 10:00 or 18:30.";
  if (!isWhole(t.cleaningGapMinutes, 0, 720)) return "The cleaning gap must be between 0 and 720 minutes.";
  const [dayStart, dayEnd, nightStart, end] = minutes;
  const nightEnd = end <= nightStart ? end + 1440 : end;
  if (dayEnd <= dayStart) return "The day slot must end after it starts.";
  if (nightStart - dayEnd < t.cleaningGapMinutes) {
    return `Leave at least ${t.cleaningGapMinutes} minutes between the day and night slots.`;
  }
  if (dayStart + 1440 - nightEnd < t.cleaningGapMinutes) {
    return `Leave at least ${t.cleaningGapMinutes} minutes between the night slot and the next morning.`;
  }
  return null;
}

export function slotHours(t: SlotTimes, slot: string): string {
  if (slot === "DAY") return `${t.dayStart}–${t.dayEnd}`;
  if (slot === "NIGHT") return `${t.nightStart}–${t.nightEnd}`;
  return `${t.dayStart}–${t.nightEnd}`;
}

// --- Hall charges (generator, chairs, cleaning...) ---

export interface HallCharge {
  id: string;
  label: string;
  amount: number;
  optional: boolean;
}

export function parseCharges(raw: string | null | undefined): HallCharge[] {
  const list = safeJsonParse<HallCharge[]>(raw, []);
  if (!Array.isArray(list) || list.length > 20) throw new RuleError("A hall can have up to 20 charges.");
  return list.map((c, i) => {
    const label = String(c?.label ?? "").trim().slice(0, 60);
    if (!label || !isWhole(c.amount, 0, 10_000_000)) {
      throw new RuleError("Each charge needs a name and a whole amount in BDT.");
    }
    return { id: String(c.id || `c${i}`).slice(0, 40), label, amount: c.amount, optional: Boolean(c.optional) };
  });
}

// --- Cancellation and refund rules ---

export const CANCEL_REASONS = ["CUSTOMER", "VENUE", "DISASTER"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export interface RefundPolicy {
  tiers: { daysBefore: number; percent: number }[]; // most days first
  venueCancelPercent: number;
  disasterPercent: number;
  freeDisasterReschedule: boolean;
}

/** Null means the hall has not written its rules yet. */
export function parsePolicy(raw: string | null | undefined): RefundPolicy | null {
  if (!raw) return null;
  const p = safeJsonParse<RefundPolicy | null>(raw, null);
  const valid =
    p &&
    Array.isArray(p.tiers) &&
    p.tiers.length <= 10 &&
    p.tiers.every((t) => isWhole(t?.daysBefore, 0, 730) && isWhole(t?.percent, 0, 100)) &&
    isWhole(p.venueCancelPercent, 0, 100) &&
    isWhole(p.disasterPercent, 0, 100);
  if (!valid) throw new RuleError("Refund rules need whole days (0-730) and percentages (0-100).");
  return {
    tiers: [...p.tiers].sort((a, b) => b.daysBefore - a.daysBefore),
    venueCancelPercent: p.venueCancelPercent,
    disasterPercent: p.disasterPercent,
    freeDisasterReschedule: Boolean(p.freeDisasterReschedule),
  };
}

export function refundPercent(policy: RefundPolicy, reason: CancelReason, daysBefore: number): number {
  if (reason === "VENUE") return policy.venueCancelPercent;
  if (reason === "DISASTER") return policy.disasterPercent;
  return policy.tiers.find((t) => daysBefore >= t.daysBefore)?.percent ?? 0;
}

export function describePolicy(policy: RefundPolicy, lang: "en" | "bn"): string[] {
  const bn = lang === "bn";
  return [
    ...policy.tiers.map((t) =>
      bn
        ? `অনুষ্ঠানের ${t.daysBefore} দিন বা তার বেশি আগে বাতিল করলে ভাড়ার ${t.percent}% ফেরত`
        : `Cancel ${t.daysBefore} or more days before the event: ${t.percent}% of paid rent back`
    ),
    bn ? "এর পরে বাতিল করলে ভাড়া ফেরত নেই" : "Cancel later than that: no rent refund",
    bn
      ? `হল কর্তৃপক্ষ বাতিল করলে ${policy.venueCancelPercent}% ফেরত`
      : `If the hall cancels: ${policy.venueCancelPercent}% back`,
    bn
      ? `দুর্যোগ বা কারফিউতে বাতিল হলে ${policy.disasterPercent}% ফেরত${policy.freeDisasterReschedule ? ", অথবা বাড়তি খরচ ছাড়া তারিখ বদল" : ""}`
      : `Disaster or curfew: ${policy.disasterPercent}% back${policy.freeDisasterReschedule ? ", or a free date change" : ""}`,
  ];
}

// --- Instalments ---

export interface InstalmentRule {
  percent: number;
  daysBefore: number;
}

export function parseInstalmentPlan(raw: string | null | undefined): InstalmentRule[] {
  const plan = safeJsonParse<InstalmentRule[]>(raw, []);
  if (!Array.isArray(plan) || plan.length > 12) throw new RuleError("Use up to 12 instalments.");
  if (plan.length === 0) return [];
  if (!plan.every((p) => isWhole(p?.percent, 1, 100) && isWhole(p?.daysBefore, 0, 730))) {
    throw new RuleError("Each instalment needs a whole percentage and number of days before the event.");
  }
  if (plan.reduce((sum, p) => sum + p.percent, 0) !== 100) {
    throw new RuleError("Instalment percentages must add up to 100.");
  }
  return plan
    .map(({ percent, daysBefore }) => ({ percent, daysBefore }))
    .sort((a, b) => b.daysBefore - a.daysBefore);
}

export interface Instalment {
  dueDate: string;
  amount: number;
  remaining: number;
}

/** Worked out from the total each time, so it always agrees with the ledger. */
export function instalmentSchedule(
  plan: InstalmentRule[],
  total: number,
  eventDate: string,
  bookedOn: string,
  paid: number
): Instalment[] {
  let allocated = 0;
  let paidLeft = paid;
  return plan.map((rule, i) => {
    const amount = i === plan.length - 1 ? total - allocated : Math.round((total * rule.percent) / 100);
    allocated += amount;
    const covered = Math.min(amount, Math.max(0, paidLeft));
    paidLeft -= covered;
    const due = addDaysTo(eventDate, -rule.daysBefore);
    return { dueDate: due < bookedOn ? bookedOn : due, amount, remaining: amount - covered };
  });
}
