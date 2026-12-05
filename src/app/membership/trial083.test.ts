import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EMPTY_ENTITLEMENTS } from "@/lib/entitlement";
import { hasCurrentPaidMembership } from "@/lib/membershipJourney";
import type { MemberSubscription } from "@/lib/memberAccount";
import { PLAN_CARD_COPY, TEACHER_BILLING_OPTIONS, TRIAL_BUTTON_LABEL, TRIAL_HINT, TRIAL_SIGNED_OUT_HINT, trialUnavailableMessage } from "@/lib/membershipPlanCopy";
import { PlanStep } from "./WizardSteps";

const el = React.createElement;
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const card = (id: "founder" | "teacher", selected = false) => ({
  id, title: PLAN_CARD_COPY[id].title, price: PLAN_CARD_COPY[id].price, priceNote: PLAN_CARD_COPY[id].priceNote,
  badge: null, unavailableLabel: null, selected,
});
const step = (extra: Record<string, unknown>) => textOf(renderToStaticMarkup(el(PlanStep, {
  cards: [card("founder"), card("teacher", true)],
  benefits: ["a"],
  cta: { kind: "button", label: "สมัครแพ็กนี้", loading: false, disabled: false, onClick: () => {} },
  onSelect: () => {},
  focusHeading: false,
  ...extra,
})));

describe("083 free 7-day trial + 082 billing choice on step 1", () => {
  it("shows the trial button with its rules when the account may use it", () => {
    const text = step({ trial: { label: TRIAL_BUTTON_LABEL, hint: TRIAL_HINT, loading: false, onClick: () => {} } });
    expect(text).toContain("ทดลองฟรี 7 วัน");
    expect(text).toContain("ไม่ต้องโอนเงิน");
    expect(text).toContain("ได้ครั้งเดียวต่อบัญชี");
  });

  it("only hints (no button) for signed-out visitors and unconfirmed emails, and nothing when not eligible", () => {
    expect(step({ trial: { label: null, hint: TRIAL_SIGNED_OUT_HINT } })).toContain("ทดลอง Teacher Pro ฟรี 7 วัน");
    expect(trialUnavailableMessage("unconfirmed")).toContain("ยืนยันอีเมล");
    expect(trialUnavailableMessage("used")).toBeNull();
    expect(trialUnavailableMessage("member")).toBeNull();
    expect(step({ trial: null })).not.toContain("ทดลองฟรี 7 วัน");
  });

  it("shows yearly (with the saving) and monthly when Teacher Pro is selected", () => {
    const text = step({ billing: { value: "year", options: TEACHER_BILLING_OPTIONS, onChange: () => {} } });
    expect(text).toContain("รายปี 699 บาท");
    expect(text).toContain("ประหยัด 249 บาท");
    expect(text).toContain("รายเดือน 79 บาท");
  });

  it("a running trial is not a paid membership, so the member can still apply", () => {
    const trial: MemberSubscription = {
      id: "s", planId: "teacher", status: "active", source: "trial", billingInterval: "none",
      currentPeriodEnd: new Date(Date.now() + 3 * 86400000).toISOString(), createdAt: new Date().toISOString(), planName: "Teacher Pro",
    } as MemberSubscription;
    expect(hasCurrentPaidMembership({ ...EMPTY_ENTITLEMENTS, planId: "teacher" }, trial)).toBe(false);
    expect(hasCurrentPaidMembership({ ...EMPTY_ENTITLEMENTS, planId: "teacher" }, { ...trial, source: "upgrade_request" })).toBe(true);
  });
});
