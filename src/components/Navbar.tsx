"use client";

import Link from "next/link";
import { Building2, Globe, Search } from "lucide-react";
import { Lang } from "@/lib/i18n";

interface NavbarProps {
  lang?: Lang;
  onToggleLang?: () => void;
}

export function Navbar({ lang = "en", onToggleLang }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-lg font-bold tracking-tight text-slate-900">
              Venue<span className="text-brand-700">Flow</span>
            </div>
            <div className="hidden text-[10px] font-medium uppercase tracking-wider text-slate-500 sm:block">
              by Bevelum IT
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/#search"
            className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:inline-flex"
          >
            <Search className="h-4 w-4" />
            {lang === "bn" ? "হল খুঁজুন" : "Find Halls"}
          </Link>
          <Link
            href="/track"
            className="rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            {lang === "bn" ? "বুকিং ট্র্যাক" : "Track Booking"}
          </Link>
          {onToggleLang && (
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
              aria-label="Switch language"
            >
              <Globe className="h-3.5 w-3.5" />
              {lang === "en" ? "বাংলা" : "EN"}
            </button>
          )}
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            {lang === "bn" ? "ভেন্যু লগইন" : "Venue Login"}
          </Link>
          <Link
            href="/register"
            className="hidden rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 sm:inline-flex"
          >
            {lang === "bn" ? "ভেন্যু নিবন্ধন" : "Register Venue"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
