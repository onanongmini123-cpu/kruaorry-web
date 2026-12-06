import { isMembershipExpired, membershipDaysRemaining, type MemberSubscription } from "@/lib/memberAccount";
import { PLAN_CARD_COPY, TEACHER_BILLING_OPTIONS } from "@/lib/membershipPlanCopy";

/**
 * On-page invitation for a member whose free 7-day trial (083) is ending or has ended.
 * Web page only: there is no stored consent to marketing email/LINE, so nothing here is sent out.
 * The member chooses a plan and pays themselves — nothing is charged or opened automatically.
 */
export type TrialNudge =
  | { kind: "ending"; daysLeft: number }
  | { kind: "ended" };

/** Days left at which the "ending" invitation replaces the plain "you are on a trial" note. */
export const TRIAL_NUDGE_DAYS = 2;

export function trialNudgeFor(
  subscription: MemberSubscription | null,
  hasPaidMembership: boolean,
  now = Date.now(),
): TrialNudge | null {
  // The subscription shown is the member's current one: once a paid plan is active it is chosen
  // over the old trial, and activation cancels the trial row. hasPaidMembership is a second guard.
  if (!subscription || subscription.source !== "trial" || hasPaidMembership) return null;
  // A trial an admin revoked is not invited back from here.
  if (subscription.status === "revoked" || subscription.status === "cancelled") return null;
  if (isMembershipExpired(subscription, now)) return { kind: "ended" };
  const daysLeft = membershipDaysRemaining(subscription.currentPeriodEnd, now);
  if (daysLeft === null || daysLeft > TRIAL_NUDGE_DAYS) return null;
  return { kind: "ending", daysLeft: Math.max(1, daysLeft) };
}

/** "รายปี 699 บาท หรือ รายเดือน 79 บาท" — from the same options the plan step shows. */
export function teacherPriceChoices(): string {
  return TEACHER_BILLING_OPTIONS.map((option) => option.label).join(" หรือ ");
}

export const TRIAL_NUDGE_BUTTON = `เลือกแพ็ก ${PLAN_CARD_COPY.teacher.title}`;

export function trialNudgeCopy(nudge: TrialNudge): { title: string; body: string } {
  const plan = PLAN_CARD_COPY.teacher.title;
  if (nudge.kind === "ending") {
    return {
      title: `⏳ ทดลองฟรีเหลืออีก ${nudge.daysLeft} วัน`,
      body: `ชอบแล้วสมัคร ${plan} ต่อได้เลย: ${teacherPriceChoices()} · ไม่มีการตัดเงินอัตโนมัติ ครูเลือกแพ็กและโอนเอง สิทธิ์ต่อเนื่องเมื่อครูอรรี่ตรวจยอดแล้ว`,
    };
  }
  return {
    title: "สิทธิ์ทดลองฟรีหมดแล้ว",
    body: `บัญชีกลับเป็นบัญชีฟรี งานที่สร้างไว้ยังอยู่ครบ · กลับมาใช้ ${plan} ได้: ${teacherPriceChoices()} · ไม่มีการตัดเงินอัตโนมัติ`,
  };
}
