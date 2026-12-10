"use client";

import { createContext, useContext, type ReactNode } from "react";
import { MEMBERSHIP_H1, MEMBERSHIP_INTRO, teacherProPriceText, type TeacherProPricing } from "@/lib/membershipIntro";

/*
 * The H1 and short intro of /membership (ครูสั่ง 10 ธ.ค. 2569). The Thai layout reads Teacher Pro's
 * price from the plans table on the server and hands it down here; the page draws this intro both
 * in the server-rendered loading state (so it is in the page source search engines read) and
 * above the wizard once it has loaded, so there is always exactly one H1. The English page has no
 * provider and therefore no intro. General words only: nothing about the visitor, no links.
 */

type IntroState = { pricing: TeacherProPricing | null };

const IntroContext = createContext<IntroState | null>(null);

export function MembershipIntroProvider({ pricing, children }: { pricing: TeacherProPricing | null; children: ReactNode }) {
  return <IntroContext.Provider value={{ pricing }}>{children}</IntroContext.Provider>;
}

/** The intro for this page, or null where no layout provides one (the English page, tests). */
export function useMembershipIntro(): IntroState | null {
  return useContext(IntroContext);
}

export function MembershipIntro({ pricing }: IntroState) {
  const price = teacherProPriceText(pricing);
  return (
    <section className="kru-membership-intro" aria-labelledby="kru-membership-h1">
      <h1 id="kru-membership-h1">{MEMBERSHIP_H1}</h1>
      <p>{MEMBERSHIP_INTRO.lead}</p>
      <ul>
        {MEMBERSHIP_INTRO.points.map((point) => <li key={point}>{point}</li>)}
      </ul>
      <p className="kru-membership-intro__terms">
        {price ? <><strong>{price}</strong> · </> : null}
        {MEMBERSHIP_INTRO.trial}
      </p>
      <style>{`
        .kru-membership-intro { max-width: 640px; margin: var(--sp-6) auto var(--sp-4); padding: 0 var(--sp-5); color: var(--text-default, inherit); }
        .kru-membership-intro h1 { margin: 0 0 var(--sp-2); font-family: var(--font-display); font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.3; color: var(--text-strong); }
        .kru-membership-intro p { margin: 0; font-size: var(--fs-16); line-height: 1.6; color: var(--text-muted); }
        .kru-membership-intro ul { margin: var(--sp-3) 0; padding-left: 1.25em; list-style: disc; display: grid; gap: var(--sp-1); font-size: var(--fs-15, 15px); line-height: 1.55; }
        .kru-membership-intro__terms strong { color: var(--purple-700); }
      `}</style>
    </section>
  );
}
