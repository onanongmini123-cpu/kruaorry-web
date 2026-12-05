"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { librarySignupHref } from "@/lib/libraryShare";
import type { LiveLang } from "@/lib/liveQuizText";

const CLOSED_KEY = "kruaorry.library.signupBannerClosed";
const listeners = new Set<() => void>();

function readClosed(): boolean {
  try {
    return window.localStorage.getItem(CLOSED_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const WORDS = {
  th: { label: "สมัครสมาชิกฟรี", title: "🎁 ครูใช้ฟรี!", text: "สมัครแล้วสร้างเกมแบบนี้เอง + เปิดแข่งสดกับนักเรียน", go: "สมัครฟรี", close: "ปิดแถบนี้" },
  en: { label: "Sign up free", title: "🎁 Free for teachers!", text: "Sign up to make games like this + play live with your class", go: "Sign up free", close: "Close this bar" },
} as const;

/** For visitors who are not signed in (ครูเลือกแบบ 1 แถบบนสุด, 5 ธ.ค.). Closing it is remembered on this device. */
export function SignupBanner({ code, lang = "th" }: { code: string; lang?: LiveLang }) {
  const w = WORDS[lang];
  const closed = useSyncExternalStore(subscribe, readClosed, () => false);
  if (closed) return null;
  const close = () => {
    try {
      window.localStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // Private mode: hide for this visit only.
    }
    listeners.forEach((listener) => listener());
  };
  return (
    <aside className="kru-fg-join" aria-label={w.label}>
      <p>
        <b>{w.title}</b>
        <span>{w.text}</span>
      </p>
      <Link href={librarySignupHref(code, lang)} className="kru-fg-join__go" onClick={() => trackEvent("signup_start", { source: "library_banner", ...(lang === "en" ? { lang } : {}) })}>
        {w.go}
      </Link>
      <button type="button" className="kru-fg-join__close" onClick={close} aria-label={w.close}>
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
