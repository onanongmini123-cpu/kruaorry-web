"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Crown, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchEntitlementsResult } from "@/lib/data";
import { fetchMemberSubscription, type MemberSubscription } from "@/lib/memberAccount";
import { hasCurrentPaidMembership } from "@/lib/membershipJourney";
import { TRIAL_RENEW_DISMISS_KEY, bangkokDay, trialRenewCopy, trialRenewFor } from "@/lib/trialRenew";
import type { TrialNudge } from "@/lib/trialNudge";

function readDismissed(): string | null {
  try { return window.localStorage.getItem(TRIAL_RENEW_DISMISS_KEY); } catch { return null; }
}

/** Shown only to a signed-in member whose trial was used (see trialRenewFor). Fails closed: any read error hides it. */
export function TrialRenewBar({ supabase, lang }: { supabase: SupabaseClient; lang: "th" | "en" }) {
  const [state, setState] = useState<{ nudge: TrialNudge; subscription: MemberSubscription } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) return;
      const [subscriptionResult, entitlementResult, openApplication] = await Promise.all([
        fetchMemberSubscription(supabase, user.id),
        fetchEntitlementsResult(supabase),
        supabase.from("upgrade_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending"),
      ]);
      if (!active || subscriptionResult.error || entitlementResult.error || openApplication.error) return;
      const subscription = subscriptionResult.subscription;
      const nudge = trialRenewFor({
        subscription,
        hasPaidMembership: hasCurrentPaidMembership(entitlementResult.entitlements, subscription),
        hasOpenApplication: (openApplication.count ?? 0) > 0,
        dismissedOn: readDismissed(),
      });
      if (nudge && subscription) setState({ nudge, subscription });
    })();
    return () => { active = false; };
  }, [supabase]);

  if (!state) return null;
  const en = lang === "en";
  const copy = trialRenewCopy(state.nudge, state.subscription.currentPeriodEnd, lang);
  const href = `${en ? "/en" : ""}/membership?plan=teacher`;
  const dismiss = () => {
    try { window.localStorage.setItem(TRIAL_RENEW_DISMISS_KEY, bangkokDay(Date.now())); } catch { /* private mode: just hide */ }
    setState(null);
  };

  return (
    <aside className="kru-trial-invite kru-trial-invite--renew" aria-label={copy.title} lang={lang}>
      <div className="kru-trial-invite__copy">
        <strong>
          <span className="kru-trial-invite__crown" aria-hidden="true"><Crown size={20} strokeWidth={2.2} /></span>
          {copy.title}
        </strong>
        <span>{copy.detail}</span>
        <small>{copy.note}</small>
      </div>
      <div className="kru-trial-invite__actions">
        <Link className="kru-trial-invite__action" href={href}>
          <span>{copy.action}</span>
          <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
        </Link>
        <button type="button" className="kru-trial-invite__close" onClick={dismiss} aria-label={en ? "Close until tomorrow" : "ปิดไว้ถึงพรุ่งนี้"}>
          <X size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
