"use client";

import { useCallback, useSyncExternalStore } from "react";
import { CLASS_LISTS_STORAGE_KEY, cleanClassLists, type ClassList } from "@/lib/classLists";

// The teacher's class lists, kept in this browser only. The parsed value is cached per raw
// string so React sees the same array until the lists actually change.
const listeners = new Set<() => void>();
const EMPTY: ClassList[] = [];
let memory: ClassList[] | null = null;
let cachedRaw: string | null = null;
let cachedValue: ClassList[] = EMPTY;

function read(): ClassList[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CLASS_LISTS_STORAGE_KEY);
  } catch {
    return memory ?? EMPTY;
  }
  if (raw === null) return memory ?? EMPTY;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = cleanClassLists(JSON.parse(raw));
    } catch {
      cachedValue = EMPTY;
    }
  }
  return cachedValue;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CLASS_LISTS_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useClassLists(): [ClassList[], (next: ClassList[]) => void] {
  const lists = useSyncExternalStore(subscribe, read, () => EMPTY);
  const save = useCallback((next: ClassList[]) => {
    const clean = cleanClassLists(next);
    memory = clean;
    try {
      window.localStorage.setItem(CLASS_LISTS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // private browsing: keep the lists for this visit only
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [lists, save];
}
