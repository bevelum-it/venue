"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, CheckCircle2 } from "lucide-react";
import { HALL_REQUIRED_FIELDS } from "@/lib/hall-fields";

export default function RegisterVenuePage() {
  const router = useRouter();
  const [form, setForm] = useState<Record<string, string>>({
    ownerName: "",
    phone: "",
    email: "",
    password: "",
    venueName: "",
    venueNameBn: "",
    city: "Sylhet",
    area: "",
    address: "",
    kycTradeLicense: "",
    kycTinNumber: "",
  });
  const [loading, setLoading] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState("");

  function update(key: string, val: string) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register-venue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, acceptTerms }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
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
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-slate-900">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold">VenueFlow</span>
          </Link>
          <Link href="/login" className="text-sm font-semibold text-brand-700 hover:underline">
            Already registered? Login
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Register Your Convention Hall</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create your isolated SaaS workspace now. Your branded public page goes live on Google & VenueFlow search once Bevelum IT approves your KYC.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-brand-800">
                1. Owner Account
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Owner full name"
                  value={form.ownerName}
                  onChange={(e) => update("ownerName", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  required
                  placeholder="BD Mobile (017XXXXXXXX)"
                  value={form.phone}
                  onChange={(e) => update("phone", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  type="email"
                  placeholder="Email address (optional)"
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  required
                  type="password"
                  minLength={8}
                  placeholder="Password (8+ chars)"
                  value={form.password}
                  onChange={(e) => update("password", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-brand-800">
                2. Convention Hall Details
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Venue name (English)"
                  value={form.venueName}
                  onChange={(e) => update("venueName", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  placeholder="ভেন্যুর নাম (বাংলা - ঐচ্ছিক)"
                  value={form.venueNameBn}
                  onChange={(e) => update("venueNameBn", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 font-bn text-sm outline-none focus:border-brand-500"
                />
                <input
                  required
                  placeholder="City (e.g. Sylhet)"
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  required
                  placeholder="Area (e.g. Zindabazar)"
                  value={form.area}
                  onChange={(e) => update("area", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  required
                  placeholder="Full street address"
                  value={form.address}
                  onChange={(e) => update("address", e.target.value)}
                  className="sm:col-span-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                {HALL_REQUIRED_FIELDS.map(({ key, label }) => (
                  <input
                    key={key}
                    required
                    type="number"
                    min={1}
                    placeholder={label}
                    aria-label={label}
                    value={form[key] ?? ""}
                    onChange={(e) => update(key, e.target.value)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                  />
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-brand-800">
                3. KYC Verification (for Bevelum IT Review)
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  placeholder="Trade License No."
                  value={form.kycTradeLicense}
                  onChange={(e) => update("kycTradeLicense", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <input
                  placeholder="TIN Number (optional)"
                  value={form.kycTinNumber}
                  onChange={(e) => update("kycTinNumber", e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
              <span>
                I agree to the <a className="underline" href="/legal/terms" target="_blank">terms</a> and{" "}
                <a className="underline" href="/legal/privacy" target="_blank">privacy policy</a>.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {loading ? "Creating workspace..." : "Create Venue Workspace"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
