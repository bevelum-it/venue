"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  ExternalLink,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { checkedOn, HALL_FACTS, parseFacts } from "@/lib/hall-facts";
import { dateTimeInDhaka } from "@/lib/pricing";

interface AdminVenue {
  id: string;
  name: string;
  slug: string;
  area: string;
  city: string;
  status: string;
  kycTradeLicense: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  tradeLicenceCheckedAt: string | null;
  tradeLicenceCheckedBy: string | null;
  halls: { id: string; name: string; factsJson: unknown; verifiedJson: unknown; verifiedByJson: unknown }[];
  kycTinNumber: string | null;
  subscriptionPlan: string;
  subscriptionStatus: string;
  _count: { halls: number; bookings: number; users: number; customers: number };
}

interface AuditEntry {
  id: string;
  actorName: string;
  action: string;
  details: string | null;
  createdAt: string;
  venue?: { name: string } | null;
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [venues, setVenues] = useState<AdminVenue[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [dataRequests, setDataRequests] = useState<{ id: string; name: string; phone: string; note: string | null; createdAt: string }[]>([]);
  const [stats, setStats] = useState({
    totalVenues: 0,
    verifiedVenues: 0,
    pendingVenues: 0,
    totalUsers: 0,
    totalBookings: 0,
  });
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const res = await fetch("/api/admin/venues");
    if (!res.ok) {
      setError(
        res.status === 401 || res.status === 403
          ? "Bevelum IT Super Admin login required."
          : "Could not load the admin panel. Please reload the page."
      );
      return;
    }
    const data = await res.json();
    setStats(data.stats);
    setVenues(data.venues || []);
    setAuditLogs(data.auditLogs || []);
    setDataRequests(data.dataRequests || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function updateVenue(venueId: string, patch: Record<string, string | boolean>) {
    setMsg("");
    const res = await fetch("/api/admin/venues", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId, ...patch }),
    });
    if (res.ok) {
      setMsg(patch.dataRequestId ? "Request marked handled." : "Venue updated & recorded in audit log.");
      load();
    } else {
      setMsg((await res.json()).error || "Could not save.");
      load();
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">{error}</h1>
          <Link
            href="/login"
            className="mt-5 inline-flex rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-500 text-slate-950">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold">Bevelum IT — Super Admin</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                VenueFlow Platform Governance
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/" className="text-xs font-semibold text-slate-300 hover:text-white">
              Public Site
            </Link>
            <Link href="/account" className="text-xs font-semibold hover:underline">
              Account security
            </Link>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {msg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
            {msg}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Venues", val: stats.totalVenues },
            { label: "Verified (Live SEO)", val: stats.verifiedVenues },
            { label: "Pending KYC", val: stats.pendingVenues },
            { label: "Platform Users", val: stats.totalUsers },
            { label: "Total Bookings", val: stats.totalBookings },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">{s.label}</div>
              <div className="mt-1 text-3xl font-bold text-slate-900">{s.val}</div>
            </div>
          ))}
        </div>

        {/* Venue KYC Queue */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4 text-base font-bold text-slate-900">
            Registered Venues & KYC Verification
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Venue</th>
                <th className="px-4 py-3">KYC Docs</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {venues.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      {v.name}
                      {v.status === "VERIFIED" && (
                        <Link href={`/v/${v.slug}`} target="_blank" className="text-brand-600">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {v.area}, {v.city} · <code>/v/{v.slug}</code>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>TL: {v.kycTradeLicense || "Not provided"}</div>
                    <div>TIN: {v.kycTinNumber || "—"}</div>
                    {v.tradeLicenceCheckedAt && (
                      <div className="text-emerald-700">
                        TL checked {checkedOn(v.tradeLicenceCheckedAt)} by {v.tradeLicenceCheckedBy}
                      </div>
                    )}
                    {v.kycTradeLicense && (
                      <button
                        type="button"
                        onClick={() =>
                          updateVenue(v.id, { tradeLicenceChecked: !v.tradeLicenceCheckedAt, value: v.kycTradeLicense! })
                        }
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        {v.tradeLicenceCheckedAt ? "Remove licence check" : "Mark licence checked"}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {v._count.halls} halls · {v._count.bookings} bookings · {v._count.users} users
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={v.subscriptionPlan}
                      onChange={(e) => updateVenue(v.id, { subscriptionPlan: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      <option value="PILOT">PILOT</option>
                      <option value="GROWTH">GROWTH</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        v.status === "VERIFIED"
                          ? "bg-emerald-100 text-emerald-800"
                          : v.status === "PENDING_KYC"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {v.status === "VERIFIED" && <BadgeCheck className="h-3 w-3" />}
                      {v.status}
                    </span>
                    {v.verifiedAt && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        {checkedOn(v.verifiedAt)} by {v.verifiedBy}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      {v.status !== "VERIFIED" && (
                        <button
                          type="button"
                          onClick={() => updateVenue(v.id, { status: "VERIFIED" })}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Verify
                        </button>
                      )}
                      {v.status === "PENDING_KYC" && (
                        <button
                          type="button"
                          onClick={() => updateVenue(v.id, { status: "REJECTED" })}
                          className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700"
                        >
                          Reject
                        </button>
                      )}
                      {v.status === "VERIFIED" && (
                        <button
                          type="button"
                          onClick={() => updateVenue(v.id, { status: "SUSPENDED" })}
                          className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Hall details to check</h2>
          {venues.flatMap((v) =>
            v.halls.map((h) => {
              const facts = parseFacts(h.factsJson);
              const dates = parseFacts(h.verifiedJson);
              const names = parseFacts(h.verifiedByJson);
              const filled = HALL_FACTS.filter((f) => facts[f.key]);
              if (!filled.length) return null;
              return (
                <details key={h.id} className="mt-3 rounded-xl border border-slate-200 p-3 text-xs">
                  <summary className="cursor-pointer font-semibold text-slate-900">
                    {v.name} · {h.name} ({filled.filter((f) => dates[f.key]).length}/{filled.length} verified)
                  </summary>
                  <ul className="mt-2 divide-y divide-slate-100">
                    {filled.map((f) => (
                      <li key={f.key} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                        <span>
                          {f.label}: <strong>{facts[f.key]}</strong>
                        </span>
                        <span className="flex items-center gap-2">
                          {dates[f.key] ? (
                            <span className="text-emerald-700">
                              Verified {checkedOn(dates[f.key])} by {names[f.key]}
                            </span>
                          ) : (
                            <span className="text-slate-500">Not verified</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateVenue(v.id, { hallId: h.id, fact: f.key, value: facts[f.key], verified: !dates[f.key] })
                            }
                            className="font-semibold text-brand-700 hover:underline"
                          >
                            {dates[f.key] ? "Remove" : "Verify"}
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })
          )}
        </div>

        {dataRequests.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Data deletion requests</h2>
            <p className="text-xs text-slate-500">Call the number first. Marking a request handled does not delete anything.</p>
            <ul className="mt-2 divide-y divide-slate-100 text-xs">
              {dataRequests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <strong>{r.name}</strong> {r.phone} · {dateTimeInDhaka(r.createdAt)}
                    {r.note && <span className="block text-slate-600">{r.note}</span>}
                  </span>
                  <button type="button" onClick={() => updateVenue("", { dataRequestId: r.id })} className="font-semibold text-brand-700 hover:underline">
                    Mark handled
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Audit Logs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">System Audit Log</h2>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                    {log.action}
                  </span>{" "}
                  <strong className="text-slate-900">{log.actorName}</strong> — {log.details}
                </div>
                <span className="text-slate-400">
                  {dateTimeInDhaka(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
