"use client";

import { useState } from "react";
import { translateError } from "@/lib/i18n-errors";
const input = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";

export function DataRequestForm({ lang }: { lang: "en" | "bn" }) {
  const L = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const [state, setState] = useState({ sending: false, sent: false, error: "" });

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)));
    setState({ sending: true, sent: false, error: "" });
    try {
      const res = await fetch("/api/public/data-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      const data = await res.json();
      setState({ sending: false, sent: res.ok, error: res.ok ? "" : data.error });
    } catch {
      setState({ sending: false, sent: false, error: L("Network error. Please try again.", "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।") });
    }
  }

  if (state.sent) {
    return <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{L("Request received.", "অনুরোধ পাওয়া গেছে।")}</p>;
  }
  return (
    <form onSubmit={send} className="space-y-2.5 rounded-xl border border-slate-200 p-4">
      <h2 className="font-bold">{L("Ask us to delete your data", "আপনার তথ্য মুছতে অনুরোধ করুন")}</h2>
      <input name="name" required maxLength={100} aria-label={L("Your name", "আপনার নাম")} placeholder={L("Your name", "আপনার নাম")} className={input} />
      <input name="phone" type="tel" required aria-label={L("Phone used for booking", "বুকিংয়ে দেওয়া ফোন")} placeholder={L("Phone used for booking (+ for abroad)", "বুকিংয়ে দেওয়া ফোন (বিদেশ হলে + সহ)")} className={input} />
      <textarea name="note" rows={2} maxLength={500} aria-label={L("Anything else", "আর কিছু")} placeholder={L("Anything else (optional)", "আর কিছু (ঐচ্ছিক)")} className={input} />
      {state.error && <p role="alert" className="text-sm text-rose-700">{translateError(state.error, lang)}</p>}
      <button type="submit" disabled={state.sending} className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {L("Send request", "অনুরোধ পাঠান")}
      </button>
    </form>
  );
}
