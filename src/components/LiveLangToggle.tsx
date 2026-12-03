"use client";

import type { LiveLang } from "@/lib/liveQuizText";
import "./LiveLangToggle.css";

/** "ไทย | EN" switch for the live quiz pages. */
export function LiveLangToggle({ lang, onChange, className = "" }: { lang: LiveLang; onChange: (lang: LiveLang) => void; className?: string }) {
  return (
    <div className={`kru-langtoggle ${className}`} role="group" aria-label="ภาษา / Language">
      <button type="button" aria-pressed={lang === "th"} onClick={() => onChange("th")} lang="th">ไทย</button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => onChange("en")} lang="en">EN</button>
    </div>
  );
}
