import type { MemberSubscription } from "@/lib/memberAccount";
import { trialNudgeFor, type TrialNudge } from "@/lib/trialNudge";

/**
 * Site-wide "keep using Teacher Pro" bar for a member whose free 7-day trial (083) is ending or has
 * ended (owner chose design 1, 10 Dec 2026). A message on the web page only: nothing is sent out,
 * nothing is charged. Hidden while a membership application is open and once a paid plan is active.
 */
export const TRIAL_RENEW_SHOW_DAYS_AFTER_END = 30;
export const TRIAL_RENEW_DISMISS_KEY = "kruaorry.trialRenew.dismissedOn";

/** Bangkok calendar day (YYYY-MM-DD): a closed bar comes back the next day. */
export function bangkokDay(now: number): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

export function trialRenewFor(input: {
  subscription: MemberSubscription | null;
  hasPaidMembership: boolean;
  hasOpenApplication: boolean;
  dismissedOn: string | null;
  now?: number;
}): TrialNudge | null {
  const now = input.now ?? Date.now();
  if (input.hasOpenApplication) return null;
  if (input.dismissedOn === bangkokDay(now)) return null;
  const nudge = trialNudgeFor(input.subscription, input.hasPaidMembership, now);
  if (!nudge) return null;
  if (nudge.kind === "ended") {
    const end = Date.parse(input.subscription?.currentPeriodEnd ?? "");
    if (!Number.isFinite(end) || now - end > TRIAL_RENEW_SHOW_DAYS_AFTER_END * 86_400_000) return null;
  }
  return nudge;
}

function bangkokEnd(ts: string, en: boolean): string {
  return new Date(ts).toLocaleString(en ? "en-GB" : "th-TH", {
    timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export function trialRenewCopy(nudge: TrialNudge, periodEnd: string | null, lang: "th" | "en") {
  const en = lang === "en";
  const prices = en ? "Monthly 79 THB · or yearly 699 THB (better value)" : "ใช้ต่อเดือนละ 79 บาท · หรือรายปี 699 บาท (คุ้มกว่า)";
  if (nudge.kind === "ending") {
    const when = periodEnd ? ` (${en ? "ends" : "หมด"} ${bangkokEnd(periodEnd, en)}${en ? "" : " น."})` : "";
    return {
      title: en
        ? `Your Teacher Pro trial has ${nudge.daysLeft} day${nudge.daysLeft === 1 ? "" : "s"} left${when}`
        : `ทดลอง Teacher Pro เหลืออีก ${nudge.daysLeft} วัน${when}`,
      detail: prices,
      note: en ? "If you don't subscribe, your account returns to free · No charge" : "ถ้าไม่สมัคร บัญชีจะกลับเป็นสมาชิกฟรีเอง · ไม่มีการตัดเงิน",
      action: en ? "Choose a plan" : "เลือกแพ็กเกจ",
    };
  }
  return {
    title: en ? "Your 7-day Teacher Pro trial has ended. Thank you for trying it 💜" : "ทดลอง Teacher Pro ครบ 7 วันแล้ว ขอบคุณที่ลองใช้นะคะ 💜",
    detail: prices,
    note: en ? "Your account is free again · Free resources still work · No automatic charge" : "บัญชีกลับเป็นสมาชิกฟรี · สื่อฟรียังใช้ได้ตามเดิม · ไม่มีการตัดเงินอัตโนมัติ",
    action: en ? "Keep using Pro" : "สมัครใช้ต่อ",
  };
}
