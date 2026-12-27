"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, KeyRound, ShieldCheck } from "lucide-react";
import { translateError } from "@/lib/i18n-errors";
import { useLang } from "@/lib/lang";
export default function LoginPage() {
  const router = useRouter();
  const { lang, L, toggle } = useLang();
const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [requires2FA, setRequires2FA] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, otpCode: requires2FA ? otpCode : undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      if (data.requires2FA) {
        setRequires2FA(true);
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stitched flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5 text-white">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 shadow">
          <Building2 className="h-5 w-5" />
        </div>
        <div className="text-2xl font-bold tracking-tight">VenueFlow</div>
      </Link>

      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl">
        <button type="button" onClick={toggle} className="float-right text-xs font-semibold text-brand-700">
          {lang === "en" ? "বাংলা" : "English"}
        </button>
        <h1 className="text-2xl font-bold text-slate-900">{L("Sign in to VenueFlow", "VenueFlow-তে লগইন")}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {L("Use your email or Bangladeshi mobile number.", "আপনার ইমেইল বা বাংলাদেশি মোবাইল নম্বর দিন।")}
</p>

        <form onSubmit={submitLogin} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700">
              {L("Email or Mobile Number", "ইমেইল বা মোবাইল নম্বর")}
</label>
            <input
              type="text"
              required
              placeholder="you@example.com or 01XXXXXXXXX"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">{L("Password", "পাসওয়ার্ড")}</label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          {requires2FA && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <ShieldCheck className="h-4 w-4" />
                {L("6-digit code from your authenticator app", "অথেনটিকেটর অ্যাপের ৬ সংখ্যার কোড")}
</label>
              <input
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-sm outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
              {translateError(error, lang)}
</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? L("Signing in...", "লগইন হচ্ছে...") : requires2FA ? L("Verify & Sign In", "যাচাই করে লগইন") : L("Sign In", "লগইন")}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600">
          {L("Own a convention hall?", "আপনার কনভেনশন হল আছে?")}{" "}
<Link href="/register" className="font-semibold text-brand-700 hover:underline">
            {L("Register your venue", "হল নিবন্ধন করুন")}
</Link>
        </p>
      </div>
    </div>
  );
}
