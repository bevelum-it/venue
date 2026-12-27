// Facts a family relies on when booking from far away. Shared by the owner form, the API, the admin check and the public page.
import { RuleError } from "./booking-rules";

export const HALL_FACTS = [
  { key: "acOnGenerator", type: "yesno", label: "AC runs on the generator", labelBn: "জেনারেটরে এসি চলে", tag: /generator.*\bac\b|\bac\b.*generator/i },
  { key: "parkingCount", type: "count", label: "Parking spaces (cars)", labelBn: "পার্কিং (গাড়ি)", tag: /parking/i },
  { key: "lift", type: "yesno", label: "Lift", labelBn: "লিফট", tag: /\blift\b|elevator/i },
  { key: "wheelchair", type: "yesno", label: "Wheelchair access", labelBn: "হুইলচেয়ার প্রবেশ", tag: /wheelchair/i },
  { key: "prayerRooms", type: "yesno", label: "Separate prayer rooms", labelBn: "আলাদা নামাজের ঘর", tag: /prayer/i },
  { key: "womenSeating", type: "yesno", label: "Separate seating for women", labelBn: "নারীদের আলাদা বসার ব্যবস্থা", tag: /women|ladies/i },
  { key: "bridalSuite", type: "yesno", label: "Bridal suite", labelBn: "ব্রাইডাল রুম", tag: /bridal/i },
  { key: "cctv", type: "yesno", label: "CCTV", labelBn: "সিসিটিভি", tag: /cctv/i },
  { key: "outsideFood", type: "text", label: "Outside food rule", labelBn: "বাইরের খাবারের নিয়ম" },
  { key: "monsoonRoad", type: "text", label: "Road in monsoon", labelBn: "বর্ষায় রাস্তার অবস্থা" },
] as const;

export type Facts = Record<string, string>;

export function parseFacts(json: string | null | undefined): Facts {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}

/** Keeps only known facts that were filled in. */
export function readFacts(input: unknown): Facts {
  const sent = (input ?? {}) as Record<string, unknown>;
  const facts: Facts = {};
  for (const { key, type, label } of HALL_FACTS) {
    const value = String(sent[key] ?? "").trim();
    if (!value) continue;
    const valid =
      type === "yesno" ? value === "yes" || value === "no" : type === "count" ? /^\d{1,5}$/.test(value) : value.length <= 200;
    if (!valid) throw new RuleError(`${label} is not valid.`);
    facts[key] = value;
  }
  return facts;
}

/** A changed answer has not been checked, so its verification is dropped. */
export function keepUnchanged(marks: Facts, before: Facts, after: Facts): Facts {
  return Object.fromEntries(Object.entries(marks).filter(([key]) => before[key] === after[key]));
}

/** Free-text tags about an answered fact are hidden: the answer is the one that gets checked. */
export function visibleTags(tags: string[], facts: Facts): string[] {
  return tags.filter((tag) => !HALL_FACTS.some((f) => "tag" in f && facts[f.key] && f.tag.test(tag)));
}

export function checkedOn(at: Date | string, lang: "en" | "bn" = "en"): string {
  return new Date(at).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium" });
}
