import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const panel = readFileSync(new URL("../AdminMembersPanel.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
const migration = readFileSync(new URL("../../../../supabase/migrations/20261018090000_068_admin_unconfirmed_emails.sql", import.meta.url), "utf8");

describe("unconfirmed e-mail warning in the admin member list", () => {
  it("loads the status from the staff-only RPC and treats a failure as unknown", () => {
    expect(page).toContain('supabase.rpc("admin_unconfirmed_member_ids")');
    expect(page).toContain("setUnconfirmedMemberIds(null);");
    expect(page).toContain("memberPlanChangeConfirmation(currentName, nextName, subscription, emailUnconfirmed)");
  });

  it("shows a badge and a resend button only for unconfirmed accounts", () => {
    expect(panel).toContain("unconfirmedMemberIds?.has(member.id)");
    expect(panel).toContain("ยังไม่ยืนยันอีเมล");
    expect(panel).toContain("ส่งลิงก์ยืนยันอีกครั้ง");
  });

  it("the RPC checks staff first and returns no e-mail", () => {
    expect(migration).toMatch(/if not coalesce\(public\.is_admin\(\), false\) then/);
    expect(migration).toContain("returns table (user_id uuid, signed_up_at timestamptz)");
    expect(migration).toContain("revoke all on function public.admin_unconfirmed_member_ids() from public, anon;");
  });
});
