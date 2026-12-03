"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A small setting remembered per browser (localStorage), shared by every component that
 * uses it and kept in memory when storage is refused (private browsing).
 */
export function createPersistedChoice<T extends string>(key: string, isValid: (value: unknown) => value is T, fallback: T) {
  const listeners = new Set<() => void>();
  let remembered: T | null = null;

  const read = (): T => {
    try {
      const stored = window.localStorage.getItem(key);
      if (isValid(stored)) return stored;
    } catch {
      // fall through to the in-memory choice
    }
    return remembered ?? fallback;
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  return function usePersistedChoice(): [T, (next: T) => void] {
    const value = useSyncExternalStore(subscribe, read, () => fallback);
    const setValue = useCallback((next: T) => {
      remembered = next;
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // keep the in-memory choice
      }
      listeners.forEach((listener) => listener());
    }, []);
    return [value, setValue];
  };
}
