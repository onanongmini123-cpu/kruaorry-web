"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Crown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchMyTeacherTrialStatus, type TeacherTrialStatus } from "@/lib/data";
import { initialPublicAuthState, observePublicAuthState, type PublicAuthState } from "@/lib/publicAuthState";
import { trialInviteAudience, trialInviteHref } from "@/lib/trialInvite";
import { TrialRenewBar } from "@/components/TrialRenewBar";
import "./TrialInvite.css";

const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Small, client-personalized offer so public pages keep their existing server cache. */
export function TrialInvite({ lang = "th", hideGuestAction = false }: { lang?: "th" | "en"; hideGuestAction?: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [auth, setAuth] = useState<PublicAuthState>(() => initialPublicAuthState(configured));
  const [authVersion, setAuthVersion] = useState(0);
  const [status, setStatus] = useState<TeacherTrialStatus | null>(null);

  useEffect(() => {
    if (!configured) return;
    return observePublicAuthState(supabase.auth, (next) => {
      setStatus(null);
      setAuth(next);
      setAuthVersion((version) => version + 1);
    });
  }, [supabase]);

  useEffect(() => {
    if (auth !== "member") return;
    let active = true;
    void fetchMyTeacherTrialStatus(supabase).then((next) => {
      if (active) setStatus(next);
    });
    return () => { active = false; };
  }, [auth, authVersion, supabase]);

  // A member who already used the trial: invite them to keep Teacher Pro instead (10 Dec 2026).
  if (auth === "member" && status === "used") return <TrialRenewBar supabase={supabase} lang={lang} />;

  const audience = trialInviteAudience(auth, status);
  const href = trialInviteHref(audience, lang);
  if (!href) return null;

  const en = lang === "en";
  const title = en ? "Try Teacher Pro free for 7 days" : "ทดลอง Teacher Pro ฟรี 7 วัน";
  const detail = en
    ? "No bank transfer · No automatic charge"
    : "ไม่ต้องโอนเงิน · ไม่มีการตัดเงินอัตโนมัติ";
  const steps = audience === "unconfirmed"
    ? en ? "Confirm your email first, then start your trial · Once per account"
      : "ยืนยันอีเมลก่อน แล้วกดเริ่มทดลอง · ใช้ได้ครั้งเดียวต่อบัญชี"
    : en ? "Sign up free → Confirm your email → Start the trial · Once per account"
      : "สมัครบัญชีฟรี → ยืนยันอีเมล → กดเริ่มทดลอง · ใช้ได้ครั้งเดียวต่อบัญชี";
  const action = audience === "guest"
    ? en ? "Sign up to try" : "สมัครฟรีเพื่อทดลอง"
    : audience === "unconfirmed"
      ? en ? "How to start" : "ดูวิธีเริ่มทดลอง"
      : en ? "Start free trial" : "เริ่มทดลองฟรี";

  return (
    <aside className="kru-trial-invite" aria-label={title} lang={lang}>
      <div className="kru-trial-invite__copy">
        <strong>
          <span className="kru-trial-invite__crown" aria-hidden="true"><Crown size={20} strokeWidth={2.2} /></span>
          {title}
        </strong>
        <span>{detail}</span>
        <small>{steps}</small>
      </div>
      {!(audience === "guest" && hideGuestAction) && <Link className="kru-trial-invite__action" href={href}>
        <span>{action}</span>
        <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
      </Link>}
    </aside>
  );
}
