import { ACCESS_TIER_LABEL_EN } from "@/lib/resourceAccess";
import { planAudienceLabel } from "@/lib/planDisplay";
import { SITE_EN } from "@/lib/siteText";
import type { PublicResource, PublicResourceAction, PublicResourceViewer } from "./catalog";
import { SIGNUP_TO_USE_LABEL, USE_WITH_FOUNDER_LABEL, USE_WITH_PRO_LABEL } from "./catalog";
import type { ResourceAccessCopy } from "./detailCopy";

/*
 * The English resource page's buttons (เว็บ 2 ภาษา). What a button does is decided by
 * publicResourceAction, exactly as on the Thai page; only its words change, plus two English
 * doors: "Sign up free to use" opens the English sign-up, and "Log in to check my plan" opens the
 * English sign-in and comes back to this English page. The membership buttons open the English
 * membership page (/en/membership, the same wizard as Thai) with the same plan and way back as the
 * Thai button. The words live in siteText.ts.
 */
const A = SITE_EN.actions;
const LOG_IN_TO_CHECK = "เข้าสู่ระบบเพื่อตรวจสอบสิทธิ์เดิม";

const ACTION_LABEL_EN: Record<string, string> = {
  "เริ่มเล่นฟรี": A.playFree,
  "เริ่มเล่น": A.play,
  "เปิดใช้ฟรี": A.openFree,
  "เปิดใช้งาน": A.open,
  "ทำสำเนาไปยัง Drive ของฉัน": A.copy,
  "เปิดแบบฟอร์ม": A.form,
  "ดาวน์โหลดไฟล์": A.download,
  "ยังไม่เปิดให้ใช้งาน": A.notAvailable,
  [SIGNUP_TO_USE_LABEL]: A.signUpToUse,
  "ติดตามคำขออัปเกรด": A.followUpgrade,
  "ตรวจสอบสิทธิ์สมาชิกเดิม": A.checkPlan,
  [LOG_IN_TO_CHECK]: A.logInToCheck,
  [USE_WITH_PRO_LABEL]: A.getPro,
  [USE_WITH_FOUNDER_LABEL]: A.getFounder,
};

export const ENGLISH_ACTION_LABELS = ACTION_LABEL_EN;

/** The same action with English words; `englishPath` is this resource's English page. */
export function englishResourceAction(action: PublicResourceAction, englishPath: string): PublicResourceAction {
  const label = ACTION_LABEL_EN[action.label] ?? action.label;
  const href = action.label === SIGNUP_TO_USE_LABEL
    ? "/en/login?mode=signup"
    : action.label === LOG_IN_TO_CHECK
      ? `/en/login?next=${encodeURIComponent(englishPath)}`
      : action.href.startsWith("/download/")
        ? `/en${action.href}`
        : action.href === "/membership" || action.href.startsWith("/membership?")
          ? `/en${action.href}`
          : action.href;
  return { ...action, label, href };
}

function plansLabelEn(item: PublicResource): string {
  if (item.accessMode === "public") return ACCESS_TIER_LABEL_EN.free;
  if (item.accessMode === "authenticated") return ACCESS_TIER_LABEL_EN.member;
  if (item.accessMode === "locked") return ACCESS_TIER_LABEL_EN.unavailable;
  // Same audience as the Thai page ("Teacher Pro" or "Founder 100").
  return planAudienceLabel(item.requiredPlanNames) ?? ACCESS_TIER_LABEL_EN.pro;
}

/** English twin of resourceAccessCopy: the same cases, in the same order. */
export function resourceAccessCopyEn(
  item: PublicResource,
  viewer: PublicResourceViewer,
  action: PublicResourceAction,
): ResourceAccessCopy {
  const C = SITE_EN.accessCopy;
  const planLabel = plansLabelEn(item);
  const upgradePending = item.accessMode === "plans"
    && item.requiredPlanIds.some((planId) => (viewer.pendingPlanIds ?? []).includes(planId));

  const coverCaption = item.accessMode === "public"
    ? C.caption.free
    : item.accessMode === "authenticated"
      ? C.caption.member
      : item.accessMode === "locked"
        ? C.caption.unavailable
        : C.caption.plans(planLabel);

  const heading = action.canUse
    ? viewer.authenticated ? C.heading.canUseMember : C.heading.canUseGuest
    : upgradePending
      ? C.heading.pending
      : item.accessMode === "locked"
        ? C.heading.unavailable
        : item.accessMode === "authenticated"
          ? C.heading.member
          : C.heading.plans(planLabel);

  const description = action.canUse
    ? item.accessMode === "public" ? C.description.canUseFree : C.description.canUseAccount
    : upgradePending
      ? C.description.pending
      : item.accessMode === "locked"
        ? C.description.unavailable
        : item.accessMode === "authenticated"
          ? C.description.member
          : `${viewer.authenticated ? C.description.plansMember : C.description.plansGuest} ${C.payment}`;

  return { coverCaption, heading, description, upgradePending };
}
