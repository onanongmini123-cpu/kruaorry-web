import { ACCESS_TIER_LABEL_EN } from "@/lib/resourceAccess";
import { planAudienceLabel } from "@/lib/planDisplay";
import type { PublicResource, PublicResourceAction, PublicResourceViewer } from "./catalog";
import { SIGNUP_TO_USE_LABEL, USE_WITH_PRO_LABEL } from "./catalog";
import type { ResourceAccessCopy } from "./detailCopy";

/*
 * The English detail page's wording (เว็บ 2 ภาษา, 5 ธ.ค. 2569). What a button does is still decided
 * by publicResourceAction, the same as on the Thai page; only its words change here. Membership and
 * prices stay in Thai for now (ครู: ราคา "ค่อยว่ากัน"), so those buttons say so.
 */
const ACTION_LABEL_EN: Record<string, string> = {
  "เริ่มเล่นฟรี": "Play free",
  "เริ่มเล่น": "Play",
  "เปิดใช้ฟรี": "Open free",
  "เปิดใช้งาน": "Open",
  "ทำสำเนาไปยัง Drive ของฉัน": "Make a copy in my Drive",
  "เปิดแบบฟอร์ม": "Open the form",
  "ดาวน์โหลดไฟล์": "Download the file",
  "ยังไม่เปิดให้ใช้งาน": "Not available yet",
  [SIGNUP_TO_USE_LABEL]: "Sign up free to use",
  "ติดตามคำขออัปเกรด": "My upgrade request (in Thai)",
  "ตรวจสอบสิทธิ์สมาชิกเดิม": "Check my plan (in Thai)",
  "เข้าสู่ระบบเพื่อตรวจสอบสิทธิ์เดิม": "Log in to check my plan",
  [USE_WITH_PRO_LABEL]: "Get Teacher Pro (in Thai)",
};

export const ENGLISH_ACTION_LABELS = ACTION_LABEL_EN;

/** The same action with English words, and the English sign-up page for "sign up to use". */
export function englishResourceAction(action: PublicResourceAction): PublicResourceAction {
  const label = ACTION_LABEL_EN[action.label] ?? action.label;
  const href = action.label === SIGNUP_TO_USE_LABEL ? "/en/login?mode=signup" : action.label === "เข้าสู่ระบบเพื่อตรวจสอบสิทธิ์เดิม" ? "/en/login" : action.href;
  return { ...action, label, href };
}

function plansLabelEn(item: PublicResource): string {
  if (item.accessMode === "public") return ACCESS_TIER_LABEL_EN.free;
  if (item.accessMode === "authenticated") return ACCESS_TIER_LABEL_EN.member;
  if (item.accessMode === "locked") return ACCESS_TIER_LABEL_EN.unavailable;
  // Same audience as the Thai page ("Teacher Pro" or "Founder 100"); the names themselves are English.
  return planAudienceLabel(item.requiredPlanNames) ?? ACCESS_TIER_LABEL_EN.pro;
}

/** English twin of resourceAccessCopy: the same cases, in the same order. */
export function resourceAccessCopyEn(
  item: PublicResource,
  viewer: PublicResourceViewer,
  action: PublicResourceAction,
): ResourceAccessCopy {
  const planLabel = plansLabelEn(item);
  const upgradePending = item.accessMode === "plans"
    && item.requiredPlanIds.some((planId) => (viewer.pendingPlanIds ?? []).includes(planId));

  const coverCaption = item.accessMode === "public"
    ? "Cover and details of this resource · Opens right away, no sign-up"
    : item.accessMode === "authenticated"
      ? "Cover and details of this resource · Sign up free to use"
      : item.accessMode === "locked"
        ? "Cover and details of this resource · Not available yet"
        : `Cover and details of this resource · For ${planLabel} members`;

  const heading = action.canUse
    ? viewer.authenticated ? "Your account can open this resource" : "You can open this resource right away"
    : upgradePending
      ? "Your upgrade request is being processed"
      : item.accessMode === "locked"
        ? "This resource is not available yet"
        : item.accessMode === "authenticated"
          ? "Start using this resource with a free account"
          : `This resource is for ${planLabel} members`;

  const description = action.canUse
    ? item.accessMode === "public"
      ? "We check that the resource is still published before opening it. No account needed."
      : "We check your account's access again before opening or downloading the resource."
    : upgradePending
      ? "Follow the reference number, payment status and review on the member page (in Thai). Access is always checked again before a resource opens."
      : item.accessMode === "locked"
        ? "The team has not opened this resource yet, so it can't be unlocked by signing up or upgrading."
        : item.accessMode === "authenticated"
          ? "Sign up free to use it. No paid plan needed."
          : viewer.authenticated
            ? "This account has no plan that includes this resource yet. Membership details are in Thai for now."
            : "Log in if you have a plan that includes this resource. Membership details are in Thai for now.";

  return { coverCaption, heading, description, upgradePending };
}
