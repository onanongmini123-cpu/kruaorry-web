import { describe, expect, it } from "vitest";
import type { MemberSubscription } from "@/lib/memberAccount";
import { TRIAL_RENEW_SHOW_DAYS_AFTER_END, bangkokDay, trialRenewCopy, trialRenewFor } from "@/lib/trialRenew";

const DAY = 86_400_000;
const now = Date.parse("2026-12-12T03:00:00Z"); // 10:00 Bangkok
const trial = (endOffset: number, over: Partial<MemberSubscription> = {}): MemberSubscription => ({
  id: "s", planId: "teacher", planName: "Teacher Pro", status: "active", source: "trial",
  billingInterval: "none", currentPeriodEnd: new Date(now + endOffset).toISOString(), createdAt: new Date(now - 6 * DAY).toISOString(),
  ...over,
} as MemberSubscription);
const base = { hasPaidMembership: false, hasOpenApplication: false, dismissedOn: null, now };

describe("trial renew bar", () => {
  it("shows 'ending' with ≤2 days left and nothing earlier", () => {
    expect(trialRenewFor({ ...base, subscription: trial(1 * DAY - 1000) })).toEqual({ kind: "ending", daysLeft: 1 });
    expect(trialRenewFor({ ...base, subscription: trial(5 * DAY) })).toBeNull();
  });
  it("shows 'ended' for 30 days after the end, then stops", () => {
    expect(trialRenewFor({ ...base, subscription: trial(-1 * DAY) })).toEqual({ kind: "ended" });
    expect(trialRenewFor({ ...base, subscription: trial(-(TRIAL_RENEW_SHOW_DAYS_AFTER_END + 1) * DAY) })).toBeNull();
  });
  it("is hidden for paid members, open applications, non-trials and revoked trials", () => {
    expect(trialRenewFor({ ...base, subscription: trial(-DAY), hasPaidMembership: true })).toBeNull();
    expect(trialRenewFor({ ...base, subscription: trial(-DAY), hasOpenApplication: true })).toBeNull();
    expect(trialRenewFor({ ...base, subscription: trial(-DAY, { source: "upgrade_request" } as Partial<MemberSubscription>) })).toBeNull();
    expect(trialRenewFor({ ...base, subscription: trial(-DAY, { status: "revoked" } as Partial<MemberSubscription>) })).toBeNull();
    expect(trialRenewFor({ ...base, subscription: null })).toBeNull();
  });
  it("closing hides it for the rest of the Bangkok day only", () => {
    expect(trialRenewFor({ ...base, subscription: trial(-DAY), dismissedOn: bangkokDay(now) })).toBeNull();
    expect(trialRenewFor({ ...base, subscription: trial(-DAY), dismissedOn: bangkokDay(now - DAY) })).toEqual({ kind: "ended" });
  });
  it("uses the approved wording and prices", () => {
    const ended = trialRenewCopy({ kind: "ended" }, null, "th");
    expect(ended.title).toBe("ทดลอง Teacher Pro ครบ 7 วันแล้ว ขอบคุณที่ลองใช้นะคะ 💜");
    expect(ended.detail).toBe("ใช้ต่อเดือนละ 79 บาท · หรือรายปี 699 บาท (คุ้มกว่า)");
    expect(ended.action).toBe("สมัครใช้ต่อ");
    const ending = trialRenewCopy({ kind: "ending", daysLeft: 1 }, "2026-12-13T02:58:00Z", "th");
    expect(ending.title).toMatch(/^ทดลอง Teacher Pro เหลืออีก 1 วัน \(หมด .*09:58 น\.\)$/);
    expect(ending.action).toBe("เลือกแพ็กเกจ");
    expect(trialRenewCopy({ kind: "ended" }, null, "en").action).toBe("Keep using Pro");
  });
});
