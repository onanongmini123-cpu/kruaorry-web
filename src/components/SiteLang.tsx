"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { siteLangCookie, type SiteLang } from "@/lib/siteLang";
import { rememberLiveLang } from "@/lib/useLiveLang";

/*
 * The language on screen (เว็บ 2 ภาษา, แปลหน้าเดิม). The server renders a page in one language
 * (the proxy picks the Thai or English twin; see siteLang.ts) and each layout says which one with
 * <LangScope>. Pressing ไทย | English remembers the choice (cookie), and pages whose words all live
 * in the browser (membership, member area, sign-in) change language on the spot through
 * `useSiteLang`, keeping what was typed and chosen. Pages drawn on the server load again at the
 * same address. Moving to another page drops the on-the-spot choice; the cookie has it.
 */

const RouteLangContext = createContext<SiteLang | null>(null);

let override: SiteLang | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setOverride(next: SiteLang | null) {
  if (override === next) return;
  override = next;
  listeners.forEach((listener) => listener());
}

/**
 * The language shown here: the visitor's choice made on this page, else the page's own (its
 * layout's), else `fallback` (a component drawn outside the layouts, as in tests).
 */
export function useSiteLang(fallback: SiteLang = "th"): SiteLang {
  const routeLang = useContext(RouteLangContext);
  const chosen = useSyncExternalStore(subscribe, () => override, () => null);
  return chosen ?? routeLang ?? fallback;
}

/**
 * Remembers the visitor's language (cookie for every page and after signing in; the live quiz's
 * own setting too) and shows it on this page at once. Writes nothing anywhere else.
 */
export function chooseSiteLang(lang: SiteLang): void {
  try {
    document.cookie = siteLangCookie(lang, window.location.protocol === "https:");
  } catch {
    // Cookies blocked: the page still changes; the next page falls back to the browser language.
  }
  rememberLiveLang(lang);
  setOverride(lang);
}

/* <html lang>: the deepest layout's language wins, or the visitor's on-the-spot choice. */
const scopes = new Map<number, SiteLang>();

function applyDocumentLang() {
  if (typeof document === "undefined") return;
  const depth = Math.max(-1, ...scopes.keys());
  const lang = override ?? (depth >= 0 ? scopes.get(depth) : undefined);
  if (lang) document.documentElement.lang = lang;
}
listeners.add(applyDocumentLang);

/** The language on screen right now, for code that runs outside rendering (an effect's redirect). */
export function currentSiteLang(): SiteLang {
  const depth = Math.max(-1, ...scopes.keys());
  return override ?? (depth >= 0 ? scopes.get(depth) : undefined) ?? "th";
}

/**
 * Marks the language a layout renders in (root: Thai, /en: English). Wraps the content in an
 * element with that `lang` (screen readers and translators read it) and keeps <html lang> right.
 */
export function LangScope({ lang, depth, children }: { lang: SiteLang; depth: number; children: ReactNode }) {
  const shown = useSyncExternalStore(subscribe, () => override, () => null) ?? lang;
  const pathname = usePathname();

  useEffect(() => {
    scopes.set(depth, lang);
    applyDocumentLang();
    return () => {
      scopes.delete(depth);
      applyDocumentLang();
    };
  }, [depth, lang]);

  // A new page shows its own language (the proxy already used the remembered choice for it).
  useEffect(() => {
    if (depth === 0) setOverride(null);
  }, [depth, pathname]);

  return (
    <RouteLangContext.Provider value={lang}>
      <div lang={shown} style={{ display: "contents" }}>{children}</div>
    </RouteLangContext.Provider>
  );
}
