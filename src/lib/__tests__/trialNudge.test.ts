import { describe, expect, it } from "vitest";
import type { MemberSubscription } from "@/lib/memberAccount";
import { TEACHER_BILLING_OPTIONS } from "@/lib/membershipPlanCopy";
import { TRIAL_NUDGE_BUTTON, teacherPriceChoices, trialNudgeCopy, trialNudgeFor } from "@/lib/trialNudge";

const NOW = Date.parse("2026-12-10T05:00:00Z");
const DAY = 86_400_000;

function trial(endOffsetMs: number, extra: Partial<MemberSubscription> = {}): MemberSubscription {
  return {
    id: "t", planId: "teacher", planName: "Teacher Pro", status: "active", source: "trial",
    billingInterval: "none", currentPeriodEnd: new Date(NOW + endOffsetMs).toISOString(), createdAt: "2026-12-05T00:00:00Z",
    ...extra,
  };
}

describe("trial nudge on /membership", () => {
  it("stays quiet while more than 2 days are left", () => {
    expect(trialNudgeFor(trial(5 * DAY), false, NOW)).toBeNull();
    expect(trialNudgeFor(trial(2 * DAY + 3_600_000), false, NOW)).toBeNull();
  });

  it("invites to subscribe when about 2 days are left", () => {
    expect(trialNudgeFor(trial(2 * DAY), false, NOW)).toEqual({ kind: "ending", daysLeft: 2 });
    expect(trialNudgeFor(trial(3_600_000), false, NOW)).toEqual({ kind: "ending", daysLeft: 1 });
  });

  it("invites back after the trial has ended", () => {
    expect(trialNudgeFor(trial(-DAY), false, NOW)).toEqual({ kind: "ended" });
    expect(trialNudgeFor(trial(-DAY, { status: "expired" }), false, NOW)).toEqual({ kind: "ended" });
  });

  it("never shows once a paid membership is active", () => {
    expect(trialNudgeFor(trial(DAY), true, NOW)).toBeNull();
    expect(trialNudgeFor(trial(-DAY), true, NOW)).toBeNull();
    // the member's current subscription is the paid one
    expect(trialNudgeFor(trial(300 * DAY, { source: "upgrade_request", billingInterval: "year" }), false, NOW)).toBeNull();
  });

  it("does not invite back a trial that was cancelled (replaced by a paid plan) or revoked", () => {
    expect(trialNudgeFor(trial(-DAY, { status: "cancelled" }), false, NOW)).toBeNull();
    expect(trialNudgeFor(trial(DAY, { status: "revoked" }), false, NOW)).toBeNull();
  });

  it("has nothing to show without a subscription", () => {
    expect(trialNudgeFor(null, false, NOW)).toBeNull();
  });

  it("uses the plan step's real price options, not its own numbers", () => {
    const choices = teacherPriceChoices();
    for (const option of TEACHER_BILLING_OPTIONS) expect(choices).toContain(option.label);
    const ending = trialNudgeCopy({ kind: "ending", daysLeft: 2 });
    const ended = trialNudgeCopy({ kind: "ended" });
    expect(ending.body).toContain(choices);
    expect(ended.body).toContain(choices);
    expect(ending.title).toContain("2 วัน");
    expect(TRIAL_NUDGE_BUTTON).toContain("Teacher Pro");
  });

  it("says plainly that nothing is charged automatically", () => {
    expect(trialNudgeCopy({ kind: "ending", daysLeft: 1 }).body).toContain("ไม่มีการตัดเงินอัตโนมัติ");
    expect(trialNudgeCopy({ kind: "ended" }).body).toContain("ไม่มีการตัดเงินอัตโนมัติ");
  });
});
