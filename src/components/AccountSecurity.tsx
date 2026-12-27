"use client";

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
        setMessage({ ok: false, text: data.error || "Request failed." });
        return null;
      }
      return data;
    } catch {
      setMessage({ ok: false, text: "Network error. Please try again." });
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
        text: data.twoFactorEnabled ? "Two-factor login is on." : "Two-factor login is off.",
      });
      router.refresh();
    }
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    if (await send("/api/auth/password", { newPassword })) {
      setPassword("");
      setNewPassword("");
      setMessage({ ok: true, text: "Password changed. Other devices were signed out." });
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
      <Link href={backHref} className="text-sm font-semibold text-brand-700 hover:underline">
        ← Back
      </Link>
      <h1 className="text-2xl font-bold text-slate-900">Account security: {name}</h1>

      {message && (
        <div
          role="status"
          className={`rounded-xl p-3 text-sm ${
            message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <label className="block text-xs font-semibold text-slate-700">
        Current password (needed for any change)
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
          Two-factor login: {twoFactorEnabled ? "on" : "off"}
        </h2>
        {setup && (
          <div className="space-y-2 text-sm text-slate-700">
            <p>
              In Google Authenticator or a similar app, choose &quot;Enter a setup key&quot; and type this key,
              or <a href={setup.uri} className="font-semibold text-brand-700 underline">open it in the app</a> on
              this phone.
            </p>
            <code className="block break-all rounded-lg bg-slate-100 p-3 font-mono">{setup.secret}</code>
          </div>
        )}
        {(setup || twoFactorEnabled) && (
          <label className="block text-xs font-semibold text-slate-700">
            6-digit code from the app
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
          {twoFactorEnabled ? "Turn off" : setup ? "Confirm and turn on" : "Set up"}
        </button>
      </form>

      <form onSubmit={submitPassword} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Change password</h2>
        <label className="block text-xs font-semibold text-slate-700">
          New password (8 or more characters)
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
          Change password
        </button>
      </form>
    </main>
  );
}
