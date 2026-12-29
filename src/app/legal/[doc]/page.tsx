import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { DataRequestForm } from "@/components/DataRequestForm";
import { LEGAL, LegalDoc } from "@/lib/legal-text";

type Props = { params: Promise<{ doc: string }>; searchParams: Promise<{ lang?: string }> };

async function read({ params, searchParams }: Props) {
  const { doc } = await params;
  if (!Object.hasOwn(LEGAL, doc)) notFound();
  const chosen = (await searchParams).lang ?? (await cookies()).get("lang")?.value;
  const lang = chosen === "bn" ? ("bn" as const) : ("en" as const);
  return { doc: doc as LegalDoc, lang, page: LEGAL[doc as LegalDoc][lang] };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await read(props)).page.title };
}

export default async function LegalPage(props: Props) {
  const { doc, lang, page } = await read(props);
  return (
    <main lang={lang} className="mx-auto max-w-2xl space-y-5 px-4 py-8 font-bn">
      <div className="flex justify-between text-sm font-semibold text-brand-700">
        <Link href="/">VenueFlow</Link>
        <Link href={`/legal/${doc}?lang=${lang === "en" ? "bn" : "en"}`}>{lang === "en" ? "বাংলা" : "English"}</Link>
      </div>
      <h1 className="text-2xl font-bold">{page.title}</h1>
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {lang === "bn" ? "খসড়া: এখনো কোনো আইনজীবী দেখেননি।" : "Draft: not yet reviewed by a lawyer."}
      </p>
      {page.sections.map((s) => (
        <section key={s.heading}>
          <h2 className="font-bold">{s.heading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">{s.body}</p>
        </section>
      ))}
      {doc === "privacy" && <DataRequestForm lang={lang} />}
    </main>
  );
}
