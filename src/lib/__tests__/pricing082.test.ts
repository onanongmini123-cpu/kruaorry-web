import { describe, expect, it } from "vitest";
import { canRenewMember, renewalAmountThb, type AdminSubscription } from "../adminMembership";
import { TEACHER_BILLING_OPTIONS, membershipPlanWithInterval } from "../membershipPlanCopy";

const sub = (over: Partial<AdminSubscription>): AdminSubscription => ({
  id: "s", user_id: "u", plan_id: "teacher", status: "active", source: "upgrade_request",
  billing_interval: "year", current_period_end: "2026-12-10T00:00:00Z", founder_status: null, founder_price_lock: false,
  ...over,
});

describe("082 pricing: Teacher 699/year or 79/month, existing members 599 once", () => {
  it("renews at the amount the server stored for that member", () => {
    expect(renewalAmountThb(sub({ next_renewal_amount_thb: 599 }), 699)).toBe(599);
    expect(renewalAmountThb(sub({ next_renewal_amount_thb: 699 }), 699)).toBe(699);
    expect(renewalAmountThb(sub({ billing_interval: "month", next_renewal_amount_thb: 79 }), 699)).toBe(79);
  });

  it("falls back to the catalogue price when the server value is missing, and Founder stays 599", () => {
    expect(renewalAmountThb(sub({}), 699)).toBe(699);
    expect(renewalAmountThb(sub({ plan_id: "founder", next_renewal_amount_thb: 699 }), 699)).toBe(599);
  });

  it("lets an admin renew monthly members when they are due", () => {
    const now = Date.parse("2026-12-05T00:00:00Z");
    expect(canRenewMember(sub({ billing_interval: "month" }), now)).toBe(true);
    expect(canRenewMember(sub({ billing_interval: "one_time" }), now)).toBe(false);
  });

  it("offers yearly first with the saving, then monthly", () => {
    expect(TEACHER_BILLING_OPTIONS.map((o) => o.value)).toEqual(["year", "month"]);
    expect(TEACHER_BILLING_OPTIONS[0].note).toContain("249");
    expect(12 * 79 - 699).toBe(249);
    expect(membershipPlanWithInterval("Teacher Pro", "month")).toBe("Teacher Pro รายเดือน");
    expect(membershipPlanWithInterval("Teacher Pro", "year")).toBe("Teacher Pro");
  });
});
