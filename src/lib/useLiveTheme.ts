"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_THEME, LIVE_THEME_STORAGE_KEY, isLiveThemeId, type LiveThemeId } from "@/lib/liveQuizThemes";

// The teacher's chosen theme, remembered per browser (falls back to memory in private mode).
const listeners = new Set<() => void>();
let remembered: LiveThemeId | null = null;

function read(): LiveThemeId {
  try {
    const stored = window.localStorage.getItem(LIVE_THEME_STORAGE_KEY);
    if (isLiveThemeId(stored)) return stored;
  } catch {
    // fall through
  }
  return remembered ?? DEFAULT_THEME;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === LIVE_THEME_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLiveTheme(): [LiveThemeId, (theme: LiveThemeId) => void] {
  const theme = useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
  const setTheme = useCallback((next: LiveThemeId) => {
    remembered = next;
    try {
      window.localStorage.setItem(LIVE_THEME_STORAGE_KEY, next);
    } catch {
      // keep the in-memory choice
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [theme, setTheme];
}
