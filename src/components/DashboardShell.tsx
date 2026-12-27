"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Users,
  Wallet,
} from "lucide-react";
import { SessionPayload } from "@/lib/auth";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, roles: ["VENUE_OWNER", "VENUE_MANAGER", "RECEPTIONIST", "FINANCE_STAFF"] },
  { href: "/dashboard/bookings", label: "Calendar & Bookings", icon: CalendarDays, roles: ["VENUE_OWNER", "VENUE_MANAGER", "RECEPTIONIST", "FINANCE_STAFF"] },
  { href: "/dashboard/customers", label: "Customers", icon: Users, roles: ["VENUE_OWNER", "VENUE_MANAGER", "RECEPTIONIST", "FINANCE_STAFF"] },
  { href: "/dashboard/finance", label: "Payments & Ledger", icon: Wallet, roles: ["VENUE_OWNER", "VENUE_MANAGER", "FINANCE_STAFF"] },
  { href: "/dashboard/halls", label: "Halls & Settings", icon: Settings, roles: ["VENUE_OWNER", "VENUE_MANAGER"] },
  { href: "/dashboard/team", label: "Team & Security", icon: Shield, roles: ["VENUE_OWNER", "VENUE_MANAGER"] },
];

export function DashboardShell({
  session,
  children,
}: {
  session: SessionPayload;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(session.role));

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 border-b border-slate-200 bg-brand-950 text-white md:w-64 md:border-b-0 md:border-r">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">{session.venueName || "VenueFlow"}</div>
            <div className="text-[10px] uppercase tracking-wider text-brand-300">
              {session.role.replace("_", " ")}
            </div>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-col">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-brand-700 text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto hidden space-y-2 border-t border-white/10 p-4 md:block">
          {session.venueSlug && (
            <Link
              href={`/v/${session.venueSlug}`}
              target="_blank"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Public Microsite <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
          <div className="pt-2 text-xs text-slate-300">
            <div className="truncate font-semibold text-white">{session.name}</div>
            <div className="truncate text-[11px] text-slate-400">{session.phone}</div>
            <Link href="/account" className="mt-1 inline-block font-semibold text-brand-300 hover:underline">
              Account security
            </Link>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/15"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <span className="truncate text-sm font-bold text-slate-900">
            {session.venueName}
          </span>
          <div className="flex items-center gap-2">
            {session.venueSlug && (
              <Link
                href={`/v/${session.venueSlug}`}
                className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800"
              >
                Public Page
              </Link>
            )}
            <Link href="/account" className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700">
              Security
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-600"
            >
              Logout
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
