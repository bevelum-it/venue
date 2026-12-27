import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { LangProvider } from "@/lib/lang";
import { getAppUrl } from "@/lib/phone";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VenueFlow — Convention Hall Booking & SaaS Platform",
    template: "%s | VenueFlow",
  },
  description:
    "Search verified convention halls and party centres in Bangladesh. Check real-time available dates, view hall galleries, capacities, pricing estimates, and book directly.",
  metadataBase: new URL(getAppUrl()),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = (await cookies()).get("lang")?.value === "bn" ? "bn" : "en";
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased">
        <LangProvider initial={lang}>{children}</LangProvider>
        <footer className="flex flex-wrap justify-center gap-4 px-4 py-4 text-xs text-slate-500 print:hidden">
          <Link href="/legal/terms">Terms · শর্তাবলি</Link>
          <Link href="/legal/privacy">Privacy · গোপনীয়তা</Link>
          <Link href="/legal/refund">Refunds · ফেরত</Link>
        </footer>
      </body>
    </html>
  );
}
