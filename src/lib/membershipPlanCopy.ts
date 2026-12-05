import type { MembershipJourneyPlanId } from "@/lib/membershipJourney";

// What the plan cards on step 1 say. The prices are the same fixed amounts the
// application is created with (299 first year Founder; Teacher Pro 699/year or 79/month since 082).
export const PLAN_CARD_COPY: Record<MembershipJourneyPlanId, { title: string; price: string; priceNote: string | null }> = {
  founder: { title: "Founder 100", price: "299 บาท ปีแรก", priceNote: "(ปีต่อไป 599)" },
  teacher: { title: "Teacher Pro", price: "699 บาท/ปี", priceNote: "หรือ 79 บาท/เดือน" },
};

/** Three short lines for every plan; Founder also gets its badge. */
export function planBenefitLines(planId: MembershipJourneyPlanId): string[] {
  const lines = ["เล่นเกมและใช้สื่อ Pro ได้ทุกชิ้น", "ดาวน์โหลดไฟล์ Pro", "บันทึกสื่อโปรดไม่จำกัด"];
  return planId === "founder" ? [...lines, "ตรา Founder"] : lines;
}

/** Said once on step 1, under the button. */
export const START_HINT = "สิทธิ์เริ่มใช้ได้หลังครูอรรี่ตรวจยอดเงินแล้ว";

export type MembershipBillingInterval = "year" | "month";

/** Teacher Pro billing choices (082). Yearly saves 249 baht against 12 × 79. */
export const TEACHER_BILLING_OPTIONS: { value: MembershipBillingInterval; label: string; note: string }[] = [
  { value: "year", label: "รายปี 699 บาท", note: "คุ้มกว่า ประหยัด 249 บาท" },
  { value: "month", label: "รายเดือน 79 บาท", note: "จ่ายทีละเดือน" },
];

/** "Teacher Pro" or "Teacher Pro รายเดือน" for slips, summaries and history. */
export function membershipPlanWithInterval(planLabel: string, interval: MembershipBillingInterval | null | undefined): string {
  return interval === "month" ? `${planLabel} รายเดือน` : planLabel;
}

/** 083: free trial wording (one place so tests and pages agree). */
export const TRIAL_BUTTON_LABEL = "ทดลองฟรี 7 วัน";
export const TRIAL_HINT = "ใช้ได้ทุกอย่างเหมือน Teacher Pro · ไม่ต้องโอนเงิน · ครบ 7 วันกลับเป็นบัญชีฟรีเอง · ได้ครั้งเดียวต่อบัญชี";
export const TRIAL_SIGNED_OUT_HINT = "สมาชิกใหม่ทดลอง Teacher Pro ฟรี 7 วัน — สมัครฟรีแล้วกดทดลองได้เลย";

export function trialUnavailableMessage(status: string | null): string | null {
  if (status === "unconfirmed") return "ยืนยันอีเมลก่อน แล้วจะทดลองใช้ฟรี 7 วันได้";
  return null;
}
