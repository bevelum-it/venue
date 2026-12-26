"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, KeyRound, ShieldCheck } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", id: "admin@bevelum.it", pass: "Admin@123", role: "Bevelum IT" },
  { label: "Venue Owner", id: "owner@amanullah.bd", pass: "Venue@123", role: "Aman Ullah" },
  { label: "Receptionist", id: "reception@amanullah.bd", pass: "Venue@123", role: "Aman Ullah" },
  { label: "Finance Staff", id: "finance@amanullah.bd", pass: "Venue@123", role: "Aman Ullah" },
  { label: "Tenant #2 Owner", id: "owner@kushiara.bd", pass: "Venue@123", role: "Kushiara" },
];

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [requires2FA, setRequires2FA] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [demoHint, setDemoHint] = useState("");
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
        setError(data.error || "Login failed.");
        return;
      }
      if (data.requires2FA) {
        setRequires2FA(true);
        setDemoHint(data.demoHint || "Demo OTP: 123456");
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5 text-white">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 shadow">
          <Building2 className="h-5 w-5" />
        </div>
        <div className="text-2xl font-bold tracking-tight">VenueFlow</div>
      </Link>

      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to VenueFlow</h1>
        <p className="mt-1 text-sm text-slate-600">
          Use your email or Bangladeshi mobile number to access your isolated venue workspace.
        </p>

        <form onSubmit={submitLogin} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700">
              Email or Mobile Number
            </label>
            <input
              type="text"
              required
              placeholder="owner@amanullah.bd or 01711000001"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Password</label>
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
                Two-Factor OTP Code ({demoHint})
              </label>
              <input
                type="text"
                required
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-sm outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? "Signing in..." : requires2FA ? "Verify & Sign In" : "Sign In"}
          </button>
        </form>

        {/* Demo Quick Login Pills */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Pilot Demo Quick-Fill
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  setIdentifier(acc.id);
                  setPassword(acc.pass);
                  setRequires2FA(false);
                  setError("");
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-800"
              >
                <span className="font-semibold">{acc.label}</span>{" "}
                <span className="text-slate-400">({acc.role})</span>
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-600">
          Own a convention hall?{" "}
          <Link href="/register" className="font-semibold text-brand-700 hover:underline">
            Register your venue
          </Link>
        </p>
      </div>
    </div>
  );
}
