"use client";

import { useCallback, useSyncExternalStore } from "react";
import { LIVE_LANG_STORAGE_KEY, defaultLiveLang, isLiveLang, type LiveLang } from "@/lib/liveQuizText";
import { siteLangCookie } from "@/lib/siteLang";

// The chosen language is remembered per browser. If storage is blocked (private mode),
// the choice still holds until the page is closed.
const listeners = new Set<() => void>();
let remembered: LiveLang | null = null;

function read(): LiveLang {
  try {
    const stored = window.localStorage.getItem(LIVE_LANG_STORAGE_KEY);
    if (isLiveLang(stored)) return stored;
  } catch {
    // fall through
  }
  if (remembered) return remembered;
  const languages = typeof navigator === "undefined" ? undefined : navigator.languages?.length ? navigator.languages : [navigator.language];
  return defaultLiveLang(languages);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === LIVE_LANG_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The live quiz language for this browser, and a setter that remembers it. */
/** Remembers a language the visitor chose (the live quiz, or the ไทย | English switch on the library pages). */
export function rememberLiveLang(next: LiveLang): void {
  remembered = next;
  try {
    window.localStorage.setItem(LIVE_LANG_STORAGE_KEY, next);
  } catch {
    // keep the in-memory choice
  }
  listeners.forEach((listener) => listener());
}

/** The language the visitor chose before, or null when they never chose one. */
export function chosenLiveLang(): LiveLang | null {
  try {
    const stored = window.localStorage.getItem(LIVE_LANG_STORAGE_KEY);
    if (isLiveLang(stored)) return stored;
  } catch {
    // fall through
  }
  return remembered;
}

export function useLiveLang(): [LiveLang, (lang: LiveLang) => void] {
  const lang = useSyncExternalStore(subscribe, read, () => "th" as const);
  // Picking a language in the live quiz is the visitor's choice for the whole site too (เว็บ 2 ภาษา).
  const setLang = useCallback((next: LiveLang) => {
    rememberLiveLang(next);
    try {
      document.cookie = siteLangCookie(next, window.location.protocol === "https:");
    } catch {
      // Cookies blocked: the live quiz still remembers it.
    }
  }, []);
  return [lang, setLang];
}
