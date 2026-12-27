"use client";

import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { label, type Lang } from "./i18n";

const LangContext = createContext<{ lang: Lang; toggle: () => void }>({ lang: "en", toggle: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLang] = useState(initial);
  const router = useRouter();
  function toggle() {
    const next: Lang = lang === "en" ? "bn" : "en";
    // The server reads this cookie too, so the choice holds on every page and after a reload.
    document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    setLang(next);
    router.refresh();
  }
  return <LangContext.Provider value={{ lang, toggle }}>{children}</LangContext.Provider>;
}

export function useLang() {
  const value = useContext(LangContext);
  return {
    ...value,
    L: (en: string, bn: string) => (value.lang === "bn" ? bn : en),
    tr: (map: Record<string, [string, string]>, key: string) => label(map, key, value.lang),
  };
}
