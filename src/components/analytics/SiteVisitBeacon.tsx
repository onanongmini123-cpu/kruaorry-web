"use client";

import { useEffect } from "react";

const SENT_KEY = "kru:visit-sent-day";

function thaiDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/**
 * Tells the server "someone visited today" once per Thai day, after the page has loaded.
 * Renders nothing, so it never changes a page's HTML or its cache. Any failure is ignored.
 */
/** The day already sent, from localStorage, else this tab's sessionStorage (when localStorage is blocked). */
function sentDay(): string | null {
  for (const storage of ["localStorage", "sessionStorage"] as const) {
    try {
      const value = window[storage].getItem(SENT_KEY);
      if (value) return value;
    } catch {
      // This storage is blocked: try the next one.
    }
  }
  return null;
}

function rememberDay(day: string): void {
  for (const storage of ["localStorage", "sessionStorage"] as const) {
    try {
      window[storage].setItem(SENT_KEY, day);
      return;
    } catch {
      // Blocked: try the next one. With neither, the server still counts a viewer once a day.
    }
  }
}

export function SiteVisitBeacon() {
  useEffect(() => {
    const day = thaiDay();
    // Once a day per browser; where localStorage is blocked, once per tab, not once per page.
    if (sentDay() === day) return undefined;
    let cancelled = false;
    const send = () => {
      if (cancelled) return;
      fetch("/api/visit", { method: "POST", credentials: "same-origin", keepalive: true })
        .then((response) => {
          if (response.status !== 204 || response.headers.get("x-visit-accepted") !== "1") return;
          rememberDay(day);
        })
        .catch(() => { /* offline or blocked: ignore */ });
    };
    const timer = window.setTimeout(send, 1500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);
  return null;
}
