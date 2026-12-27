"use client";

import { useLang } from "@/lib/lang";
import { translateError } from "@/lib/i18n-errors";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const INPUT =
  "mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500";
const BUTTON =
  "rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60";

export function AccountSecurity({
  name,
  twoFactorEnabled,
  backHref,
}: {
  name: string;
  twoFactorEnabled: boolean;
  backHref: string;
}) {
  const { L, lang } = useLang();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(url: string, body: Record<string, string>) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, ...body }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || L("Request failed.", "কাজটি হয়নি।") });
        return null;
      }
      return data;
    } catch {
      setMessage({ ok: false, text: L("Network error. Please try again.", "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।") });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submitTwoFactor(e: React.FormEvent) {
    e.preventDefault();
    if (!twoFactorEnabled && !setup) {
      const data = await send("/api/auth/2fa", { action: "setup" });
      if (data) setSetup(data);
      return;
    }
    const data = await send("/api/auth/2fa", {
      action: twoFactorEnabled ? "disable" : "enable",
      code,
    });
    if (data) {
      setSetup(null);
      setCode("");
      setPassword("");
      setMessage({
        ok: true,
        text: data.twoFactorEnabled ? L("Two-factor login is on.", "দুই ধাপের লগইন চালু হয়েছে।") : L("Two-factor login is off.", "দুই ধাপের লগইন বন্ধ হয়েছে।"),
      });
      router.refresh();
    }
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    if (await send("/api/auth/password", { newPassword })) {
      setPassword("");
      setNewPassword("");
      setMessage({ ok: true, text: L("Password changed. Other devices were signed out.", "পাসওয়ার্ড বদলেছে। অন্য ডিভাইস থেকে লগআউট হয়েছে।") });
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
      <Link href={backHref} className="text-sm font-semibold text-brand-700 hover:underline">
        {L("← Back", "← ফিরুন")}
      </Link>
      <h1 className="text-2xl font-bold text-slate-900">{L("Account security:", "অ্যাকাউন্টের নিরাপত্তা:")} {name}</h1>

      {message && (
        <div
          role="status"
          className={`rounded-xl p-3 text-sm ${
            message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
          }`}
        >
          {translateError(message.text, lang)}
        </div>
      )}

      <label className="block text-xs font-semibold text-slate-700">
        {L("Current password (needed for any change)", "বর্তমান পাসওয়ার্ড (যেকোনো বদলে লাগবে)")}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={INPUT}
        />
      </label>

      <form onSubmit={submitTwoFactor} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">
          {L("Two-factor login:", "দুই ধাপের লগইন:")} {twoFactorEnabled ? "on" : "off"}
        </h2>
        {setup && (
          <div className="space-y-2 text-sm text-slate-700">
            <p>
              {L("In Google Authenticator or a similar app, choose \"Enter a setup key\" and type this key, or", "Google Authenticator বা এমন অ্যাপে \"Enter a setup key\" বেছে এই কী লিখুন, অথবা")} <a href={setup.uri} className="font-semibold text-brand-700 underline">{L("open it in the app", "অ্যাপে খুলুন")}</a> {L("on this phone.", "এই ফোনে।")}
            </p>
            <code className="block break-all rounded-lg bg-slate-100 p-3 font-mono">{setup.secret}</code>
          </div>
        )}
        {(setup || twoFactorEnabled) && (
          <label className="block text-xs font-semibold text-slate-700">
            {L("6-digit code from the app", "অ্যাপের ৬ সংখ্যার কোড")}
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={INPUT}
            />
          </label>
        )}
        <button type="submit" disabled={busy || !password} className={BUTTON}>
          {twoFactorEnabled ? L("Turn off", "বন্ধ করুন") : setup ? L("Confirm and turn on", "নিশ্চিত করে চালু করুন") : L("Set up", "চালু করতে শুরু করুন")}
        </button>
      </form>

      <form onSubmit={submitPassword} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">{L("Change password", "পাসওয়ার্ড বদলান")}</h2>
        <label className="block text-xs font-semibold text-slate-700">
          {L("New password (8 or more characters)", "নতুন পাসওয়ার্ড (৮ বা বেশি অক্ষর)")}
          <input
            required
            type="password"
            minLength={8}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={INPUT}
          />
        </label>
        <button type="submit" disabled={busy || !password} className={BUTTON}>
          {L("Change password", "পাসওয়ার্ড বদলান")}
        </button>
      </form>
    </main>
  );
}
