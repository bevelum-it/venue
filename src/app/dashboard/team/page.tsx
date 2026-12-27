"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";

interface StaffMember {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  role: string;
  twoFactorEnabled: boolean;
  isActive: boolean;
}

export default function DashboardTeamPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    role: "RECEPTIONIST",
    password: "",
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const res = await fetch("/api/dashboard/staff");
    const data = await res.json();
    if (res.ok) {
      setStaff(data.staff || []);
    } else {
      setErr(data.error || "Only Venue Owners and Managers can view team settings.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/dashboard/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Failed to add staff.");
      return;
    }
    setMsg(`Added ${data.user.name} (${data.user.role}).`);
    setForm({ name: "", phone: "", email: "", role: "RECEPTIONIST", password: "" });
    load();
  }

  async function updateStaff(id: string, change: { isActive?: boolean; resetTwoFactor?: boolean }) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/dashboard/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...change }),
    });
    if (!res.ok) setErr((await res.json()).error || "Update failed.");
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Team Roles & Security</h1>
        <p className="text-sm text-slate-600">
          Assign Receptionist, Venue Manager, and Finance Staff accounts. Each person turns on two-factor login from their own Account security page.
        </p>
      </div>

      {err && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{err}</div>}
      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      <form onSubmit={addStaff} className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-6">
        <input
          required
          placeholder="Staff Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="017XXXXXXXX"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          placeholder="Email (optional)"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="RECEPTIONIST">Receptionist</option>
          <option value="FINANCE_STAFF">Finance Staff</option>
          <option value="VENUE_MANAGER">Venue Manager</option>
        </select>
        <input
          required
          type="password"
          minLength={8}
          placeholder="Password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-700 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <UserPlus className="h-4 w-4" /> Add
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone / Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Two-factor login</th>
              <th className="px-4 py-3">Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3 font-semibold text-slate-900">{m.name}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{m.phone}</div>
                  <div>{m.email || "—"}</div>
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-brand-800">
                  {m.role.replace("_", " ")}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {m.twoFactorEnabled ? "On" : "Off"}
                  </span>
                  {m.twoFactorEnabled && m.role !== "VENUE_OWNER" && (
                    <button
                      type="button"
                      onClick={() => updateStaff(m.id, { resetTwoFactor: true })}
                      className="ml-2 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Reset (lost phone)
                    </button>
                  )}
                </td>
                <td className="px-4 py-3">
                  {m.role === "VENUE_OWNER" ? (
                    <span className="text-xs text-slate-600">Owner</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateStaff(m.id, { isActive: !m.isActive })}
                      className={`text-xs font-semibold hover:underline ${m.isActive ? "text-rose-700" : "text-emerald-700"}`}
                    >
                      {m.isActive ? "Deactivate" : "Activate"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
