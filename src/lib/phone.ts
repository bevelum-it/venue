export function normalizeBdPhone(input: string): string {
  const digits = (input || "").replace(/\D/g, "");
  if (digits.startsWith("8801") && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith("88001") && digits.length === 14) {
    return digits.slice(3);
  }
  if (digits.startsWith("1") && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

export function isValidBdPhone(phone: string): boolean {
  const normalized = normalizeBdPhone(phone);
  return /^01[3-9]\d{8}$/.test(normalized);
}

/** Countries in the customer phone picker. `mobile` checks the number after the country code. */
export const COUNTRIES = [
  { code: "880", name: "Bangladesh", example: "017XXXXXXXX", mobile: /^1[3-9]\d{8}$/ },
  { code: "44", name: "United Kingdom", example: "07XXX XXXXXX", mobile: /^7\d{9}$/ },
  { code: "1", name: "USA / Canada", example: "XXX XXX XXXX", mobile: /^[2-9]\d{9}$/ },
  { code: "971", name: "UAE", example: "05X XXX XXXX", mobile: /^5\d{8}$/ },
  { code: "966", name: "Saudi Arabia", example: "05X XXX XXXX", mobile: /^5\d{8}$/ },
  { code: "974", name: "Qatar", example: "XXXX XXXX", mobile: /^\d{8}$/ },
  { code: "965", name: "Kuwait", example: "XXXX XXXX", mobile: /^\d{8}$/ },
  { code: "968", name: "Oman", example: "XXXX XXXX", mobile: /^\d{8}$/ },
  { code: "973", name: "Bahrain", example: "XXXX XXXX", mobile: /^\d{8}$/ },
  { code: "39", name: "Italy", example: "3XX XXX XXXX", mobile: /^3\d{8,9}$/ },
  { code: "60", name: "Malaysia", example: "01X XXX XXXX", mobile: /^1\d{8,9}$/ },
  { code: "65", name: "Singapore", example: "XXXX XXXX", mobile: /^[89]\d{7}$/ },
  { code: "61", name: "Australia", example: "04XX XXX XXX", mobile: /^4\d{8}$/ },
];

/**
 * Customer numbers are stored like +447911123456. Without a country code the number is read as Bangladeshi.
 * Returns null when it is not a usable mobile number.
 * shortcut: countries outside the list are only checked for length, add them to COUNTRIES when customers use them.
 */
export function toIntlPhone(input: string): string | null {
  const typed = toAsciiDigits(input).replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (!typed.startsWith("+") || typed.startsWith("+880")) {
    return isValidBdPhone(typed) ? `+88${normalizeBdPhone(typed)}` : null;
  }
  const country = COUNTRIES.find((c) => typed.startsWith(`+${c.code}`));
  if (!country) return /^\+[1-9]\d{7,14}$/.test(typed) ? typed : null;
  // People often keep the local first 0: +44 07911...
  const local = typed.slice(country.code.length + 1).replace(/^0/, "");
  return country.mobile.test(local) ? `+${country.code}${local}` : null;
}

export const isAbroad = (intlPhone: string) => !intlPhone.startsWith("+880");

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  if (!phone) return "";
  const normalized = normalizeBdPhone(phone);
  const intl = normalized.startsWith("01") ? `88${normalized}` : normalized;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function formatBdt(amount: number): string {
  return `৳${Math.round(amount).toLocaleString("en-IN")}`;
}

export function toBanglaDigits(value: string | number): string {
  const map: Record<string, string> = {
    "0": "০",
    "1": "১",
    "2": "২",
    "3": "৩",
    "4": "৪",
    "5": "৫",
    "6": "৬",
    "7": "৭",
    "8": "৮",
    "9": "৯",
  };
  return String(value).replace(/\d/g, (d) => map[d] ?? d);
}

/** ০-৯ as 0-9, for numbers typed on a Bangla keyboard. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** A jsonb column that should hold a list. */
export function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function getAppUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}
