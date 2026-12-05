"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { librarySignupHref } from "@/lib/libraryShare";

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

/** For visitors who are not signed in (ครูเลือกแบบ 1 แถบบนสุด, 5 ธ.ค.). Closing it is remembered on this device. */
export function SignupBanner({ code }: { code: string }) {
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
    <aside className="kru-fg-join" aria-label="สมัครสมาชิกฟรี">
      <p>
        <b>🎁 ครูใช้ฟรี!</b>
        <span>สมัครแล้วสร้างเกมแบบนี้เอง + เปิดแข่งสดกับนักเรียน</span>
      </p>
      <Link href={librarySignupHref(code)} className="kru-fg-join__go" onClick={() => trackEvent("signup_start", { source: "library_banner" })}>
        สมัครฟรี
      </Link>
      <button type="button" className="kru-fg-join__close" onClick={close} aria-label="ปิดแถบนี้">
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
