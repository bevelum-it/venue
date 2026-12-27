import { formatBdt } from "@/lib/phone";
import type { PriceBreakdown } from "@/lib/pricing";

/** The one place that prints a price, so the quote, booking and receipt cannot disagree. */
export function PriceLines({ breakdown, lang }: { breakdown: PriceBreakdown; lang: "en" | "bn" | "both" }) {
  const text = (en: string, bn: string) =>
    lang === "en" ? en : lang === "bn" || en === bn ? bn : `${en} (${bn})`;
  return (
    <div className="space-y-1">
      {breakdown.lines.map((line, i) => (
        <div key={i} className="flex justify-between gap-3">
          <span>{text(line.label, line.labelBn)}</span>
          <span className="whitespace-nowrap">{formatBdt(line.amount)}</span>
        </div>
      ))}
      {!breakdown.vatIncluded && breakdown.vatAmount > 0 && (
        <div className="flex justify-between gap-3">
          <span>
            {text("VAT", "ভ্যাট")}
            {breakdown.vatPercent > 0 && ` ${breakdown.vatPercent}%`}
          </span>
          <span className="whitespace-nowrap">{formatBdt(breakdown.vatAmount)}</span>
        </div>
      )}
      <div className="flex justify-between gap-3 border-t border-current/20 pt-1.5 font-bold">
        <span>{text("Total rent", "মোট ভাড়া")}</span>
        <span className="whitespace-nowrap">{formatBdt(breakdown.total)}</span>
      </div>
      <p className="text-[11px] opacity-80">
        {breakdown.vatAmount === 0
          ? text("No VAT is added to this price.", "এই দামে ভ্যাট যোগ করা হয়নি।")
          : breakdown.vatIncluded
            ? text(
                `The total already includes ${formatBdt(breakdown.vatAmount)} VAT.`,
                `মোট দামের মধ্যেই ${formatBdt(breakdown.vatAmount)} ভ্যাট আছে।`
              )
            : text("VAT is shown on its own line.", "ভ্যাট আলাদা লাইনে দেখানো হয়েছে।")}
      </p>
    </div>
  );
}
