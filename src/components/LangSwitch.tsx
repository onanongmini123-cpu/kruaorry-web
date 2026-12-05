"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Globe, X } from "lucide-react";
import type { LiveLang } from "@/lib/liveQuizText";
import { offersEnglish } from "@/lib/libraryText";
import { chosenLiveLang, rememberLiveLang } from "@/lib/useLiveLang";
import "./LangSwitch.css";

/**
 * ไทย | English on the "เกมจากเพื่อนครู" pages (ครูเลือก 5 ธ.ค.). Each side is a real link to the
 * same page in that language (/games… or /en/games…); pressing one also remembers the choice,
 * so "สร้างเกมเอง" and the live quiz open in the same language.
 */
export function LangSwitch({ current, thHref, enHref, label, shortOnPhones = false }: {
  current: LiveLang;
  thHref: string;
  enHref: string;
  label: string;
  /** TH | EN on narrow phones, where the header holds more buttons (the English home page). */
  shortOnPhones?: boolean;
}) {
  const words = (full: string, short: string) => (shortOnPhones
    ? <><span className="kru-langswitch__full">{full}</span><span className="kru-langswitch__short" aria-hidden="true">{short}</span></>
    : full);
  return (
    <nav className={shortOnPhones ? "kru-langswitch kru-langswitch--short" : "kru-langswitch"} aria-label={label}>
      <Globe size={16} aria-hidden="true" />
      <Link href={thHref} lang="th" hrefLang="th" aria-current={current === "th" ? "page" : undefined} className={current === "th" ? "is-on" : ""} onClick={() => rememberLiveLang("th")}>
        {words("ไทย", "TH")}
      </Link>
      <Link href={enHref} lang="en" hrefLang="en" aria-current={current === "en" ? "page" : undefined} className={current === "en" ? "is-on" : ""} onClick={() => rememberLiveLang("en")}>
        {words("English", "EN")}
      </Link>
    </nav>
  );
}

const CLOSED_KEY = "kruaorry.library.englishOfferClosed";
const listeners = new Set<() => void>();

function shouldOffer(): boolean {
  try {
    if (window.localStorage.getItem(CLOSED_KEY) === "1") return false;
  } catch {
    // Private mode: decide from the browser language alone.
  }
  if (chosenLiveLang()) return false;
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  return offersEnglish(languages.filter(Boolean), timeZone);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * On a Thai page, a visitor from abroad (no Thai in the browser's languages, not on Thai time,
 * and who never picked a language) is offered the English page. Nothing moves on its own: search engines and Thai teachers abroad
 * still get the page they asked for.
 */
export function EnglishOffer({ enHref }: { enHref: string }) {
  const offer = useSyncExternalStore(subscribe, shouldOffer, () => false);
  if (!offer) return null;
  const close = () => {
    try {
      window.localStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // Private mode: hide for this visit only.
    }
    listeners.forEach((listener) => listener());
  };
  return (
    <aside className="kru-langoffer" lang="en" aria-label="Language">
      <Globe size={18} aria-hidden="true" />
      <p>This page is in Thai.</p>
      <Link href={enHref} hrefLang="en" className="kru-langoffer__go" onClick={() => rememberLiveLang("en")}>View in English</Link>
      <button type="button" className="kru-langoffer__close" onClick={close} aria-label="Close">
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
