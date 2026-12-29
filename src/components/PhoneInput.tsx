"use client";

import { useState } from "react";
import { COUNTRIES } from "@/lib/phone";
import { useLang } from "@/lib/lang";

/** Country picker and number. Reports the full number, such as +447911123456. */
export function PhoneInput({ onChange, className }: { onChange: (phone: string) => void; className: string }) {
  const { L } = useLang();
  const [code, setCode] = useState("880");
  const [number, setNumber] = useState("");

  function update(nextCode: string, nextNumber: string) {
    setCode(nextCode);
    setNumber(nextNumber);
    const typed = nextNumber.trim();
    onChange(!typed || /^(\+|00)/.test(typed) ? typed : `+${nextCode}${typed}`);
  }

  return (
    <div className="flex gap-2">
      <select
        aria-label={L("Country code", "দেশের কোড")}
        value={code}
        onChange={(e) => update(e.target.value, number)}
        className={`${className} w-28 shrink-0`}
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            +{c.code} {c.name}
          </option>
        ))}
        <option value="">{L("Other country", "অন্য দেশ")}</option>
      </select>
      <input
        type="tel"
        required
        aria-label={L("Phone number", "ফোন নম্বর")}
        autoComplete="tel"
        placeholder={COUNTRIES.find((c) => c.code === code)?.example ?? "+353 85 123 4567"}
        value={number}
        onChange={(e) => update(code, e.target.value)}
        className={`${className} w-full min-w-0`}
      />
    </div>
  );
}
