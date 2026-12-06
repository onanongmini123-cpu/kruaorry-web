"use client";

import { useState, useSyncExternalStore } from "react";
import { Globe, X } from "lucide-react";
import { offersEnglish } from "@/lib/libraryText";
import { chosenLiveLang } from "@/lib/useLiveLang";
import { chooseSiteLang, useSiteLang } from "@/components/SiteLang";
import type { SiteLang } from "@/lib/siteLang";
import "./LangSwitch.css";

/**
 * ไทย | English (เว็บ 2 ภาษา, ครูเลือก 6 ธ.ค.: แปลหน้าเดิม แบบ Kahoot). Pressing one changes the
 * language of this page where it is: the address, what was typed and chosen all stay, and the
 * choice is remembered for every page (SiteLang.tsx). Pages whose words all live in the browser
 * (`inPlace`: membership, member area, sign-in) just re-draw; pages drawn on the server load again
 * at the same address (the proxy draws them in the chosen language). While that happens the buttons
 * wait, so a second press cannot send the page back.
 */

/** A page drawn on the server: load this same address again, now in the chosen language. */
function loadAgainHere() {
  window.location.reload();
}
export function LangSwitch({ label, shortOnPhones = false, inPlace = false }: {
  label: string;
  /** TH | EN on narrow phones, where the header holds more buttons. */
  shortOnPhones?: boolean;
  /** The page re-draws itself in the other language (no server refresh). */
  inPlace?: boolean;
}) {
  const current = useSiteLang();
  const [pending, setPending] = useState(false);
  const pick = (next: SiteLang) => {
    if (next === current || pending) return;
    chooseSiteLang(next);
    if (inPlace) return;
    setPending(true);
    loadAgainHere();
  };
  const words = (full: string, short: string) => (shortOnPhones
    ? <><span className="kru-langswitch__full">{full}</span><span className="kru-langswitch__short" aria-hidden="true">{short}</span></>
    : full);
  return (
    <nav className={`kru-langswitch${shortOnPhones ? " kru-langswitch--short" : ""}${pending ? " is-busy" : ""}`} aria-label={label} aria-busy={pending || undefined}>
      <Globe size={16} aria-hidden="true" />
      <button type="button" lang="th" aria-pressed={current === "th"} className={current === "th" ? "is-on" : ""} disabled={pending} onClick={() => pick("th")}>
        {words("ไทย", "TH")}
      </button>
      <button type="button" lang="en" aria-pressed={current === "en"} className={current === "en" ? "is-on" : ""} disabled={pending} onClick={() => pick("en")}>
        {words("English", "EN")}
      </button>
    </nav>
  );
}

/** One button to the other language (the Thai home page's small "English"), at the same address. */
export function LangButton({ to, className, label, inPlace = false, children }: {
  to: SiteLang;
  className?: string;
  label?: string;
  /** The page re-draws itself in the other language (no server refresh), as in LangSwitch. */
  inPlace?: boolean;
  children: React.ReactNode;
}) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      lang={to}
      aria-label={label}
      className={className}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => {
        chooseSiteLang(to);
        if (inPlace) return;
        setPending(true);
        loadAgainHere();
      }}
    >
      {children}
    </button>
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
export function EnglishOffer({ inPlace = false }: { inPlace?: boolean } = {}) {
  const offer = useSyncExternalStore(subscribe, shouldOffer, () => false);
  const [pending, setPending] = useState(false);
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
      <button type="button" className="kru-langoffer__go" disabled={pending} onClick={() => {
        // The same page in English, here (no other page opens).
        chooseSiteLang("en");
        if (inPlace) return;
        setPending(true);
        loadAgainHere();
      }}>View in English</button>
      <button type="button" className="kru-langoffer__close" onClick={close} aria-label="Close">
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
