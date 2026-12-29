"use client";

import { MessageCircle, Printer } from "lucide-react";

export function ReceiptPrintActions({ whatsappUrl }: { whatsappUrl: string }) {
  return (
    <div className="no-print mb-6 flex flex-wrap items-center justify-end gap-3">
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        <MessageCircle className="h-4 w-4" />
        হোয়াটসঅ্যাপে পাঠান / Share
</a>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
      >
        <Printer className="h-4 w-4" />
        প্রিন্ট বা PDF / Print
</button>
    </div>
  );
}
