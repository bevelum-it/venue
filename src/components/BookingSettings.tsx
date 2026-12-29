"use client";

import { useLang } from "@/lib/lang";
import { translateError } from "@/lib/i18n-errors";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  HallCharge,
  InstalmentRule,
  parseCharges,
  parseInstalmentPlan,
  parsePolicy,
  RefundPolicy,
  SlotTimes,
} from "@/lib/booking-rules";
import { checkedOn, HALL_FACTS, parseFacts } from "@/lib/hall-facts";

const input = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";
const label = "text-xs font-medium text-slate-700";
const addBtn = "inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline";
const saveBtn = "rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60";

function useSave(url: string) {
  const [state, setState] = useState({ saving: false, error: "", saved: false });
  async function save(body: object) {
    setState({ saving: true, error: "", saved: false });
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setState({ saving: false, error: res.ok ? "" : data.error || "Could not save.", saved: res.ok });
      return res.ok ? data : null;
    } catch {
      setState({ saving: false, error: "Network error. Please try again.", saved: false });
    }
  }
  const { L, lang } = useLang();
  const status = (
    <span role="status" className={`text-xs font-medium ${state.error ? "text-rose-700" : "text-emerald-700"}`}>
      {state.error ? translateError(state.error, lang) : state.saved ? L("Saved.", "রাখা হয়েছে।") : ""}
    </span>
  );
  return { save, saving: state.saving, status };
}

function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={`Remove ${name}`} onClick={onClick} className="p-1.5 text-rose-600 hover:text-rose-800">
      <X className="h-4 w-4" />
    </button>
  );
}

export interface HallSettings extends SlotTimes {
  id: string;
  name: string;
  holdHours: number;
  plateCostEstimate: number | null;
  chargesJson: unknown;
  factsJson: unknown;
  verifiedJson: unknown;
}

export function HallFactsForm({ hall }: { hall: HallSettings }) {
  const { L } = useLang();
  const { save, saving, status } = useSave("/api/dashboard/halls");
  const [facts, setFacts] = useState(() => parseFacts(hall.factsJson));
  const [server, setServer] = useState(hall);
  const saved = parseFacts(server.factsJson);
  const dates = parseFacts(server.verifiedJson);

  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer text-xs font-semibold text-brand-800">{L("Hall details for families", "পরিবারের জন্য হলের তথ্য")}</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = await save({ id: hall.id, facts });
          if (data) setServer(data.hall);
        }}
      >
        <p className="text-xs text-slate-500">{L("VenueFlow checks these answers. Changing one removes its verification.", "VenueFlow এই উত্তরগুলো যাচাই করে। কোনোটি বদলালে তার যাচাই মুছে যায়।")}</p>
        {HALL_FACTS.map((f) => {
          const set = (value: string) => setFacts((all) => ({ ...all, [f.key]: value }));
          return (
            <label key={f.key} className={`block ${label}`}>
              {L(f.label, f.labelBn)}
              {f.type === "yesno" ? (
                <select className={input} value={facts[f.key] ?? ""} onChange={(e) => set(e.target.value)}>
                  <option value="">{L("Not stated", "জানানো হয়নি")}</option>
                  <option value="yes">{L("Yes", "আছে")}</option>
                  <option value="no">{L("No", "নেই")}</option>
                </select>
              ) : (
                <input
                  className={input}
                  type={f.type === "count" ? "number" : "text"}
                  min={0}
                  maxLength={200}
                  value={facts[f.key] ?? ""}
                  onChange={(e) => set(e.target.value)}
                />
              )}
              {dates[f.key] && (facts[f.key] ?? "") === saved[f.key] && (
                <span className="text-emerald-700">{L("Verified", "ভেরিফায়েড")} {checkedOn(dates[f.key])}</span>
              )}
            </label>
          );
        })}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className={saveBtn}>
            {saving ? L("Saving...", "রাখা হচ্ছে...") : L("Save details", "তথ্য রাখুন")}
          </button>
          {status}
        </div>
      </form>
    </details>
  );
}

export function HallBookingSettings({ hall }: { hall: HallSettings }) {
  const { L } = useLang();
  const { save, saving, status } = useSave("/api/dashboard/halls");
  const [form, setForm] = useState(hall);
  const [charges, setCharges] = useState<HallCharge[]>(() => parseCharges(hall.chargesJson));
  const setCharge = (id: string, patch: Partial<HallCharge>) =>
    setCharges((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer text-xs font-semibold text-brand-800">{L("Slot times, hold and extra charges", "সময়সূচি, হোল্ড ও বাড়তি খরচ")}</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          // Only these fields: "form" is a copy of the whole hall, and its old prices would undo a newer edit.
          const { id, dayStart, dayEnd, nightStart, nightEnd, cleaningGapMinutes, holdHours } = form;
          save({
            id, dayStart, dayEnd, nightStart, nightEnd, cleaningGapMinutes, holdHours,
            plateCostEstimate: form.plateCostEstimate ?? 0,
            chargesJson: charges,
          });
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["dayStart", L("Day starts", "দিন শুরু")],
              ["dayEnd", L("Day ends", "দিন শেষ")],
              ["nightStart", L("Night starts", "রাত শুরু")],
              ["nightEnd", L("Night ends", "রাত শেষ")],
            ] as const
          ).map(([key, text]) => (
            <label key={key} className={label}>
              {text}
              <input
                type="time"
                required
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className={input}
              />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2">
          <label className={label}>
            {L("Cleaning gap (minutes)", "পরিষ্কারের বিরতি (মিনিট)")}
            <input
              type="number"
              required
              min={0}
              max={720}
              value={form.cleaningGapMinutes}
              onChange={(e) => setForm({ ...form, cleaningGapMinutes: Number(e.target.value) })}
              className={input}
            />
          </label>
          <label className={label}>
            {L("Hold a date for (hours)", "তারিখ হোল্ড থাকবে (ঘণ্টা)")}
            <input
              type="number"
              required
              min={1}
              max={720}
              value={form.holdHours}
              onChange={(e) => setForm({ ...form, holdHours: Number(e.target.value) })}
              className={input}
            />
          </label>
          <label className={label}>
            {L("Food per plate, estimate (BDT)", "প্রতি প্লেট খাবারের আনুমানিক দাম (টাকা)")}
            <input
              type="number"
              min={0}
              placeholder={L("Not shown", "দেখানো হবে না")}
              value={form.plateCostEstimate ?? ""}
              onChange={(e) => setForm({ ...form, plateCostEstimate: e.target.value ? Number(e.target.value) : null })}
              className={input}
            />
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-800">
            {L("Extra charges, such as generator fuel, tables and chairs, cleaning", "বাড়তি খরচ, যেমন জেনারেটরের জ্বালানি, টেবিল-চেয়ার, পরিষ্কার")}
          </legend>
          {charges.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2">
              <input
                required
                aria-label={L("Charge name", "খরচের নাম")}
                placeholder="জেনারেটর ও তেল"
                value={c.label}
                onChange={(e) => setCharge(c.id, { label: e.target.value })}
                className={`${input} mt-0 min-w-32 flex-1`}
              />
              <input
                type="number"
                required
                min={0}
                aria-label={L("Amount in BDT", "টাকার পরিমাণ")}
                value={c.amount}
                onChange={(e) => setCharge(c.id, { amount: Number(e.target.value) })}
                className={`${input} mt-0 !w-28`}
              />
              <label className="flex items-center gap-1 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={c.optional}
                  onChange={(e) => setCharge(c.id, { optional: e.target.checked })}
                />
                {L("Customer chooses", "গ্রাহক বাছাই করেন")}
              </label>
              <RemoveButton name={c.label || "charge"} onClick={() => setCharges(charges.filter((x) => x.id !== c.id))} />
            </div>
          ))}
          <button
            type="button"
            className={addBtn}
            onClick={() =>
              setCharges([...charges, { id: `c${Date.now()}`, label: "", amount: 0, optional: false }])
            }
          >
            <Plus className="h-3.5 w-3.5" /> {L("Add charge", "খরচ যোগ করুন")}
          </button>
        </fieldset>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className={saveBtn}>
            {L("Save", "রাখুন")} {hall.name}
          </button>
          {status}
        </div>
      </form>
    </details>
  );
}

export interface VenueRuleSettings {
  pricesIncludeVat: boolean;
  quoteValidDays: number;
  refundPolicyJson: unknown;
  instalmentPlanJson: unknown;
}

const BLANK_POLICY: RefundPolicy = {
  tiers: [],
  venueCancelPercent: 100,
  disasterPercent: 100,
  freeDisasterReschedule: true,
};

export function VenueRules({ venue }: { venue: VenueRuleSettings }) {
  const { L } = useLang();
  const { save, saving, status } = useSave("/api/dashboard/venue");
  const [vatIncluded, setVatIncluded] = useState(venue.pricesIncludeVat);
  const [quoteDays, setQuoteDays] = useState(venue.quoteValidDays);
  const [policy, setPolicy] = useState<RefundPolicy | null>(() => parsePolicy(venue.refundPolicyJson));
  const [plan, setPlan] = useState<InstalmentRule[]>(() => parseInstalmentPlan(venue.instalmentPlanJson));
  const planTotal = plan.reduce((sum, p) => sum + p.percent, 0);

  const pairRow = (
    key: number,
    percent: number,
    daysBefore: number,
    text: string,
    change: (patch: { percent?: number; daysBefore?: number }) => void,
    remove: () => void
  ) => (
    <div key={key} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
      <input
        type="number"
        required
        min={0}
        max={100}
        aria-label={L("Percent", "শতাংশ")}
        value={percent}
        onChange={(e) => change({ percent: Number(e.target.value) })}
        className={`${input} mt-0 !w-20`}
      />
      {text}
      <input
        type="number"
        required
        min={0}
        max={730}
        aria-label={L("Days before the event", "অনুষ্ঠানের কত দিন আগে")}
        value={daysBefore}
        onChange={(e) => change({ daysBefore: Number(e.target.value) })}
        className={`${input} mt-0 !w-20`}
      />
      {L("days before the event", "দিন আগে (অনুষ্ঠানের)")}
      <RemoveButton name={`${percent}% row`} onClick={remove} />
    </div>
  );

  return (
    <form
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        save({
          pricesIncludeVat: vatIncluded,
          quoteValidDays: quoteDays,
          refundPolicyJson: policy,
          instalmentPlanJson: plan,
        });
      }}
    >
      <div>
        <h2 className="text-lg font-bold text-slate-900">{L("Refund rules, instalments and VAT", "ফেরতের নিয়ম, কিস্তি ও ভ্যাট")}</h2>
        <p className="text-sm text-slate-600">
          {L("Changes apply to new bookings only. Every booking keeps the rules it was made with.", "বদল শুধু নতুন বুকিংয়ে খাটবে। আগের বুকিং তার নিয়মেই থাকবে।")}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-5">
        <label className="flex items-center gap-2 text-sm text-slate-800">
          <input type="checkbox" checked={vatIncluded} onChange={(e) => setVatIncluded(e.target.checked)} />
          {L("Listed prices already include VAT", "তালিকার দামে ভ্যাট ধরা আছে")}
        </label>
        <label className={label}>
          {L("Quotation valid for (days)", "কোটেশনের মেয়াদ (দিন)")}
          <input
            type="number"
            required
            min={1}
            max={60}
            value={quoteDays}
            onChange={(e) => setQuoteDays(Number(e.target.value))}
            className={input}
          />
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold text-slate-800">{L("Cancellation and refund", "বাতিল ও ফেরত")}</legend>
        {policy ? (
          <>
            {policy.tiers.map((t, i) =>
              pairRow(
                i,
                t.percent,
                t.daysBefore,
                L("% of paid rent back if cancelled at least", "% পরিশোধিত ভাড়া ফেরত, বাতিল করলে অন্তত"),
                (patch) =>
                  setPolicy({ ...policy, tiers: policy.tiers.map((x, n) => (n === i ? { ...x, ...patch } : x)) }),
                () => setPolicy({ ...policy, tiers: policy.tiers.filter((_, n) => n !== i) })
              )
            )}
            <button
              type="button"
              className={addBtn}
              onClick={() => setPolicy({ ...policy, tiers: [...policy.tiers, { daysBefore: 30, percent: 50 }] })}
            >
              <Plus className="h-3.5 w-3.5" /> {L("Add refund step", "ফেরতের ধাপ যোগ করুন")}
            </button>
            <p className="text-xs text-slate-600">{L("A cancellation later than every step gets no rent back.", "সব ধাপের পরে বাতিল করলে ভাড়া ফেরত নেই।")}</p>
            <div className="flex flex-wrap gap-5">
              {(
                [
                  ["venueCancelPercent", L("If the hall cancels (% back)", "হল বাতিল করলে (% ফেরত)")],
                  ["disasterPercent", L("Flood, curfew or disaster (% back)", "বন্যা, কারফিউ বা দুর্যোগে (% ফেরত)")],
                ] as const
              ).map(([key, text]) => (
                <label key={key} className={label}>
                  {text}
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    value={policy[key]}
                    onChange={(e) => setPolicy({ ...policy, [key]: Number(e.target.value) })}
                    className={input}
                  />
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={policy.freeDisasterReschedule}
                onChange={(e) => setPolicy({ ...policy, freeDisasterReschedule: e.target.checked })}
              />
              {L("Free date change after a disaster", "দুর্যোগের পর বিনা খরচে তারিখ বদল")}
            </label>
            <button type="button" className="text-xs font-semibold text-rose-700 hover:underline" onClick={() => setPolicy(null)}>
              {L("Remove written rules", "লিখিত নিয়ম মুছুন")}
            </button>
          </>
        ) : (
          <div className="text-sm text-slate-600">
            {L("No written rules yet. Customers are told to ask you.", "এখনো লিখিত নিয়ম নেই। গ্রাহককে আপনার কাছে জেনে নিতে বলা হয়।")}{" "}
            <button type="button" className={addBtn} onClick={() => setPolicy(BLANK_POLICY)}>
              {L("Write rules", "নিয়ম লিখুন")}
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold text-slate-800">{L("Payment plan", "কিস্তির পরিকল্পনা")}</legend>
        {plan.length === 0 && <p className="text-sm text-slate-600">{L("No plan. The rent has no due dates.", "পরিকল্পনা নেই। ভাড়ার কোনো শেষ তারিখ নেই।")}</p>}
        {plan.map((p, i) =>
          pairRow(
            i,
            p.percent,
            p.daysBefore,
            L("% of the rent due", "% ভাড়া দিতে হবে"),
            (patch) => setPlan(plan.map((x, n) => (n === i ? { ...x, ...patch } : x))),
            () => setPlan(plan.filter((_, n) => n !== i))
          )
        )}
        <button
          type="button"
          className={addBtn}
          onClick={() => setPlan([...plan, { percent: Math.max(1, 100 - planTotal), daysBefore: 7 }])}
        >
          <Plus className="h-3.5 w-3.5" /> {L("Add instalment", "কিস্তি যোগ করুন")}
        </button>
        {plan.length > 0 && planTotal !== 100 && (
          <p className="text-xs font-medium text-rose-700">{L("The instalments add up to", "কিস্তির যোগফল")} {planTotal}{L("%. They must make 100%.", "%। মোট 100% হতে হবে।")}</p>
        )}
      </fieldset>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className={saveBtn}>
          {L("Save rules", "নিয়ম রাখুন")}
        </button>
        {status}
      </div>
    </form>
  );
}
