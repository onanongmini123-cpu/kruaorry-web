import { describe, expect, it } from "vitest";
import {
  buildSchoolSummary, countGrants, defaultGrantUntil, grantDateProblem, grantLabel, parseEmailList, parseGridRows, parseHistory,
  type GrantRow,
} from "../membershipGrants";

const row = (over: Partial<GrantRow>): GrantRow => ({ email: "a@x.test", fullName: null, action: "new", oldEnd: null, newEnd: "2027-12-12T16:59:59Z", confirmed: true, willEmail: true, batchId: null, ...over });

describe("membershipGrants", () => {
  it("splits pasted lists on lines, commas, semicolons and spaces", () => {
    expect(parseEmailList("a@x.test,\nB@x.test ; c@x.test   d@x.test\n\n")).toEqual(["a@x.test", "B@x.test", "c@x.test", "d@x.test"]);
    expect(parseEmailList("  ")).toEqual([]);
  });
  it("defaults to today + 12 months in Bangkok time", () => {
    expect(defaultGrantUntil(Date.parse("2026-12-12T10:00:00Z"))).toBe("2027-12-12");
    expect(defaultGrantUntil(Date.parse("2028-02-29T10:00:00Z"))).toBe("2029-02-28");
    expect(defaultGrantUntil(Date.parse("2026-12-31T18:00:00Z"))).toBe("2028-01-01"); // already Jan 1 in Bangkok
  });
  it("checks the date window", () => {
    const now = Date.parse("2026-12-12T05:00:00Z");
    expect(grantDateProblem("2026-12-12", now)).toMatch(/อนาคต/);
    expect(grantDateProblem("2026-12-13", now)).toBeNull();
    expect(grantDateProblem("2029-12-12", now)).toBeNull();
    expect(grantDateProblem("2029-12-13", now)).toMatch(/3 ปี/);
    expect(grantDateProblem("", now)).toMatch(/เลือก/);
  });
  it("labels every outcome", () => {
    expect(grantLabel(row({ action: "new" }))).toMatch(/^ได้ Pro ถึง/);
    expect(grantLabel(row({ action: "extended_paid", oldEnd: "2027-01-01T00:00:00Z" }))).toMatch(/^ต่อเวลา: .* → /);
    for (const a of ["extended_free", "unchanged", "already_granted", "not_found", "skipped_role", "invalid_email", "duplicate", "too_long", "founder_skip", "replaced_trial"] as const) expect(grantLabel(row({ action: a })).length).toBeGreaterThan(3);
  });
  it("parses rpc rows defensively", () => {
    const parsed = parseGridRows([{ g_email: "a@x.test", g_action: "new", g_confirmed: false, g_will_email: true, g_batch_id: "b" }, { g_email: "b", g_action: "weird" }, null]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ email: "a@x.test", confirmed: false, willEmail: true, batchId: "b" });
    expect(parseGridRows("nope")).toEqual([]);
  });
  it("parses history and drops bad items", () => {
    const h = parseHistory([{ batch_id: "b", created_at: "2026-12-12T00:00:00Z", reason: "comp", total: 2, granted: 1, emails_queued: 1, items: [{ email: "a@x.test", action: "new" }, { email: 1, action: "new" }] }, { nope: 1 }]);
    expect(h).toHaveLength(1);
    expect(h[0].items).toHaveLength(1);
  });
  it("counts outcomes and unconfirmed accounts", () => {
    const c = countGrants([row({}), row({ action: "replaced_trial", confirmed: false }), row({ action: "extended_paid" }), row({ action: "unchanged" }), row({ action: "already_granted" }), row({ action: "not_found" }), row({ action: "duplicate" })]);
    expect(c).toEqual({ total: 7, granted: 2, extended: 1, unchanged: 2, skipped: 1, notFound: 1, unconfirmed: 1 });
  });
  it("builds the school summary with sign-up note only when someone is missing", () => {
    const text = buildSchoolSummary([row({ email: "a@x.test" }), row({ email: "b@x.test", action: "not_found", newEnd: null })], "รร.ทดสอบ", "2027-12-12");
    expect(text).toContain("เปิดสิทธิ์แล้ว 1 คน");
    expect(text).toContain("- b@x.test");
    expect(text).toContain("ให้คุณครูสมัครบัญชีฟรีที่ kruaorry.com ด้วยอีเมลนี้ แล้วแจ้งกลับ");
    expect(buildSchoolSummary([row({})], null, "2027-12-12")).not.toContain("ยังไม่ได้สมัคร");
  });
});
