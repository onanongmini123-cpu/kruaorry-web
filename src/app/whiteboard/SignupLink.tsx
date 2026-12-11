"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";

/** "สมัครฟรี" on the whiteboard's guest page; reports the click (no personal data). */
export function SignupLink({ href, lang, className, children }: { href: string; lang: "th" | "en"; className: string; children: ReactNode }) {
  return (
    <a href={href} className={className} onClick={() => trackEvent("wb_guest_signup_click", { lang })}>
      {children}
    </a>
  );
}
