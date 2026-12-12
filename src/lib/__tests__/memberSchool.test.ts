import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_HIDDEN_DISTRICTS,
  SCHOOL_PROMPT_SNOOZE_DAYS,
  SITE_USED_KEY,
  THAI_PROVINCES,
  TEACHING_LEVELS,
  TEACHING_LEVEL_GROUPS,
  ALLOWED_TEACHING_LEVELS,
  JOB_ROLES,
  initiallyOpenGroups,
  legacyLevelsFor,
  teachingGroupSummary,
  teachingLevelsSqlArray,
  toggleTeachingGroup,
  filterMemberSchools,
  likePattern,
  memberSchoolsCsv,
  parseMemberSchoolsReport,
  parseMySchoolInfo,
  schoolInputError,
  schoolResultLabel,
  searchSchools,
  shouldShowSchoolPrompt,
  siteUsedOnThisDevice,
  type MySchoolInfo,
} from "../memberSchool";
import { SITE_USE_EVENTS, trackEvent } from "../analytics";
import { QUOTE_MESSAGE, fillQuoteFields, fillQuoteHref, lineOaMessageUrl, lineShareUrl } from "../schoolPack";
import {
  decodeCsv,
  mapHeaders,
  normalizeProvince,
  parseCsv,
  readSchools,
  sqlLiteral,
  toSchoolRow,
  upsertSql,
} from "../../../scripts/import-schools";

vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-12T03:00:00Z");

function info(over: Partial<MySchoolInfo> = {}): MySchoolInfo {
  return {
    schoolId: null, schoolName: null, amphoe: null, districtOffice: null, schoolNameCustom: null,
    province: null, teachingLevels: [], jobRole: null, updatedAt: null, dismissedAt: null, hasActivity: false,
    ...over,
  };
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("school prompt card: when it shows", () => {
  it("does not show before the teacher has used anything", () => {
    expect(shouldShowSchoolPrompt(info(), false, NOW)).toBe(false);
  });

  it("shows after first use, seen on this device or by the server", () => {
    expect(shouldShowSchoolPrompt(info(), true, NOW)).toBe(true);
    expect(shouldShowSchoolPrompt(info({ hasActivity: true }), false, NOW)).toBe(true);
  });

  it("never shows when 091 is not applied / signed out (no info)", () => {
    expect(shouldShowSchoolPrompt(null, true, NOW)).toBe(false);
  });

  it("does not show once a school is saved (listed or typed)", () => {
    expect(shouldShowSchoolPrompt(info({ schoolId: "s1", schoolName: "x", hasActivity: true }), true, NOW)).toBe(false);
    expect(shouldShowSchoolPrompt(info({ schoolNameCustom: "โรงเรียนบ้านเรา", hasActivity: true }), true, NOW)).toBe(false);
  });

  it("stays hidden for 30 days after ไว้ทีหลัง, then comes back", () => {
    expect(SCHOOL_PROMPT_SNOOZE_DAYS).toBe(30);
    const at = (days: number) => info({ hasActivity: true, dismissedAt: new Date(NOW.getTime() - days * DAY).toISOString() });
    expect(shouldShowSchoolPrompt(at(0), true, NOW)).toBe(false);
    expect(shouldShowSchoolPrompt(at(29.9), true, NOW)).toBe(false);
    expect(shouldShowSchoolPrompt(at(30), true, NOW)).toBe(true);
    expect(shouldShowSchoolPrompt(at(45), true, NOW)).toBe(true);
  });

  it("a usage event marks the device as used; other events do not", () => {
    vi.stubGlobal("window", { localStorage: memoryStorage() });
    trackEvent("home_view");
    trackEvent("school_prompt_shown");
    expect(siteUsedOnThisDevice()).toBe(false);
    trackEvent("download", { stage: "completed" });
    expect(window.localStorage.getItem(SITE_USED_KEY)).toBe("1");
    expect(siteUsedOnThisDevice()).toBe(true);
    expect([...SITE_USE_EVENTS].sort()).toEqual(["download", "library_live", "outbound_game_open", "resource_start", "teaching_set_play"]);
  });

  it("blocked storage never throws", () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } });
    expect(siteUsedOnThisDevice()).toBe(false);
    expect(() => trackEvent("resource_start")).not.toThrow();
  });
});

describe("school prompt events carry no school", () => {
  it("the three events are sent without properties", () => {
    const source = read("src/components/MemberSchool.tsx");
    for (const name of ["school_prompt_shown", "school_prompt_saved", "school_prompt_dismissed"]) {
      expect(source).toContain(`trackEvent("${name}")`);
      expect(source).not.toMatch(new RegExp(`trackEvent\\("${name}",`));
    }
  });
});

describe("parse my_school_info", () => {
  it("reads the RPC json and ignores unknown roles", () => {
    const parsed = parseMySchoolInfo({
      school_id: "s1", school_name: "โรงเรียนก", amphoe: "เมือง", district_office: "สพป.เลย เขต 1", school_name_custom: null,
      province: "เลย", teaching_levels: ["ป.3", 4, "ป.4"], job_role: "hacker", updated_at: null, dismissed_at: null, has_activity: true,
    });
    expect(parsed).toMatchObject({ schoolId: "s1", province: "เลย", teachingLevels: ["ป.3", "ป.4"], jobRole: null, hasActivity: true });
    expect(parseMySchoolInfo(null)).toBeNull();
  });
});

describe("school search", () => {
  it("does not query with fewer than 2 characters", async () => {
    const from = vi.fn();
    const supabase = { from } as never;
    expect(await searchSchools(supabase, "")).toEqual([]);
    expect(await searchSchools(supabase, " ก ")).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  it("queries 20 rows by name from 2 characters, and shows ชื่อ · อำเภอ · จังหวัด", async () => {
    const calls: unknown[][] = [];
    const chain = {
      select: (...a: unknown[]) => (calls.push(["select", ...a]), chain),
      ilike: (...a: unknown[]) => (calls.push(["ilike", ...a]), chain),
      order: (...a: unknown[]) => (calls.push(["order", ...a]), chain),
      limit: async (...a: unknown[]) => (calls.push(["limit", ...a]), { data: [{ id: 1, name: "โรงเรียนบ้านนา", amphoe: "วังสะพุง", province: "เลย", district_office: null }], error: null }),
    };
    const supabase = { from: () => chain } as never;
    const found = await searchSchools(supabase, "บ้าน");
    expect(calls).toContainEqual(["ilike", "name", "%บ้าน%"]);
    expect(calls).toContainEqual(["limit", 20]);
    expect(schoolResultLabel(found[0])).toBe("โรงเรียนบ้านนา · วังสะพุง · เลย");
    expect(schoolResultLabel({ name: "ก", amphoe: null, province: "เลย" })).toBe("ก · เลย");
  });

  it("escapes LIKE wildcards", () => {
    expect(likePattern("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });

  it("a typed school needs a name and a province", () => {
    const base = { schoolId: null, schoolNameCustom: null, province: null, teachingLevels: [], jobRole: null };
    expect(schoolInputError(base)).toMatch(/ชื่อโรงเรียน/);
    expect(schoolInputError({ ...base, schoolNameCustom: "โรงเรียนเรา" })).toMatch(/จังหวัด/);
    expect(schoolInputError({ ...base, schoolNameCustom: "โรงเรียนเรา", province: "เลย" })).toBeNull();
    expect(schoolInputError({ ...base, schoolId: "s1" })).toBeNull();
  });

  it("lists 77 provinces", () => {
    expect(new Set(THAI_PROVINCES).size).toBe(77);
  });
});

describe("teaching levels (092)", () => {
  const migration = read("supabase/migrations/20261212050000_092_teaching_level_groups.sql");
  const rollback = read("supabase/rollbacks/20261212050000_092_teaching_level_groups.rollback.sql");
  const verify = read("supabase/verification/092-verify.sql");

  it("has the six groups and 24 choices, no duplicates", () => {
    expect(TEACHING_LEVEL_GROUPS.map((g) => g.label)).toEqual(["ปฐมวัย", "ประถม", "มัธยมต้น", "มัธยมปลาย", "อาชีวะ", "อื่น ๆ"]);
    expect(TEACHING_LEVELS).toHaveLength(24);
    expect(new Set(ALLOWED_TEACHING_LEVELS).size).toBe(25);
    expect(ALLOWED_TEACHING_LEVELS).toContain("อนุบาล");
  });

  it("the migration and verify file use exactly the code's list", () => {
    expect(migration).toContain(teachingLevelsSqlArray());
    expect(migration).toContain(`cardinality(teaching_levels) <= ${ALLOWED_TEACHING_LEVELS.length}`);
    expect(verify).toContain(teachingLevelsSqlArray());
    const roles = JOB_ROLES.map((r) => `'${r.value}'`).join(", ");
    expect(migration).toContain(`job_role in (${roles})`);
    for (const r of JOB_ROLES) expect(migration).toContain(`'${r.value}'`);
  });

  it("rollback restores the 091 list (13) and roles", () => {
    const old = "array['อนุบาล','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6']::text[]";
    expect(rollback).toContain(old);
    expect(rollback).toContain("cardinality(teaching_levels) <= 13");
    expect(rollback).toContain("job_role = 'other' where job_role = 'tutor'");
  });

  it("does not touch the 091 functions", () => {
    expect(migration).not.toMatch(/create (or replace )?function/i);
  });

  it("summarises a closed group", () => {
    const primary = TEACHING_LEVEL_GROUPS[1];
    const early = TEACHING_LEVEL_GROUPS[0];
    expect(teachingGroupSummary(primary, [])).toBe("");
    expect(teachingGroupSummary(primary, ["ป.4", "ป.3", "ม.1"])).toBe("ป.3, ป.4");
    expect(teachingGroupSummary(primary, [...primary.levels])).toBe("ทั้งหมด");
    expect(teachingGroupSummary(early, ["อนุบาล"])).toBe("อนุบาล (เดิม)");
    expect(teachingGroupSummary(early, ["อนุบาล", "อนุบาล 2"])).toBe("อนุบาล (เดิม), อนุบาล 2");
  });

  it("opens groups that already have a choice", () => {
    expect(initiallyOpenGroups([])).toEqual([]);
    expect(initiallyOpenGroups(["ป.3", "ปวช.1"])).toEqual(["primary", "vocational"]);
    expect(initiallyOpenGroups(["อนุบาล"])).toEqual(["early"]);
  });

  it("เลือกทั้งหมด / ล้าง works per group and keeps other groups", () => {
    const all = toggleTeachingGroup("lower", ["ป.1", "ม.2"]);
    expect(all.sort()).toEqual(["ป.1", "ม.1", "ม.2", "ม.3"].sort());
    expect(toggleTeachingGroup("lower", all)).toEqual(["ป.1"]);
    expect(toggleTeachingGroup("early", ["อนุบาล", "อนุบาล 1", "อนุบาล 2", "อนุบาล 3", "ป.1"])).toEqual(["ป.1"]);
  });

  it("shows the legacy chip only to members who have it", () => {
    expect(legacyLevelsFor("early", [])).toEqual([]);
    expect(legacyLevelsFor("early", ["อนุบาล"]).map((l) => l.label)).toEqual(["อนุบาล (เดิม)"]);
    expect(legacyLevelsFor("primary", ["อนุบาล"])).toEqual([]);
  });

  it("parses the tutor role", () => {
    expect(parseMySchoolInfo({ job_role: "tutor" })?.jobRole).toBe("tutor");
  });
});

describe("owner report", () => {
  const report = parseMemberSchoolsReport({
    members_with_school: 9,
    items: [
      { school_id: null, name: "โรงเรียนพิมพ์เอง", province: "ขอนแก่น", district_office: null, amphoe: null, custom: true, members: 1, paid: 0, trial: 1 },
      { school_id: "a", name: "=HYPERLINK(\"x\")", province: "เลย", district_office: "สพป.เลย เขต 1", amphoe: "เมือง", custom: false, members: 5, paid: 2, trial: 1 },
      { school_id: "b", name: "โรงเรียนเขตสอง", province: "เลย", district_office: "สพป.เลย เขต 2", amphoe: "วังสะพุง", custom: false, members: 3, paid: 1, trial: 0 },
    ],
  });

  it("sorts by members, most first", () => {
    expect(report.items.map((r) => r.members)).toEqual([5, 3, 1]);
    expect(report.membersWithSchool).toBe(9);
  });

  it("hides สพป.เลย เขต 2 by default and filters by province / district", () => {
    expect(DEFAULT_HIDDEN_DISTRICTS).toEqual(["สพป.เลย เขต 2"]);
    const base = { province: "", district: "", hiddenDistricts: DEFAULT_HIDDEN_DISTRICTS };
    expect(filterMemberSchools(report.items, base).map((r) => r.schoolId)).toEqual(["a", null]);
    expect(filterMemberSchools(report.items, { ...base, hiddenDistricts: [] })).toHaveLength(3);
    expect(filterMemberSchools(report.items, { ...base, province: "ขอนแก่น" })).toHaveLength(1);
    expect(filterMemberSchools(report.items, { ...base, hiddenDistricts: [], district: "สพป.เลย เขต 2" }).map((r) => r.schoolId)).toEqual(["b"]);
  });

  it("CSV has school, province, district and totals only — no email or member name", () => {
    const csv = memberSchoolsCsv(report.items);
    expect(csv.startsWith("﻿โรงเรียน,จังหวัด,เขตพื้นที่,อำเภอ,สมาชิกทั้งหมด,Pro (จ่ายแล้ว),ทดลองใช้\r\n")).toBe(true);
    expect(csv).not.toMatch(/@|อีเมล|email|full_name|ชื่อสมาชิก/i);
    // a school name that looks like a formula is written as text
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it("the RPC aggregates only: no email, name or user id leaves the database", () => {
    const migration = read("supabase/migrations/20261212030000_091_member_school_info.sql");
    const fn = migration.slice(migration.indexOf("create or replace function public.owner_member_schools"));
    const body = fn.slice(0, fn.indexOf("$$;"));
    expect(body).toMatch(/is_owner\(\)/);
    expect(body).not.toMatch(/'email'|'full_name'|'user_id'/);
  });
});

describe("owner page access", () => {
  it("checks the owner role on the server before rendering", () => {
    const page = read("src/app/admin/member-schools/page.tsx");
    expect(page).not.toContain('"use client"');
    expect(page).toContain("supabase.auth.getUser()");
    expect(page).toContain('profile?.role !== "owner") redirect("/admin")');
    expect(page).toContain('export const dynamic = "force-dynamic"');
  });

  it("the admin menu shows it to the owner only", () => {
    const admin = read("src/app/admin/page.tsx");
    expect(admin).toContain('if (key === "member-schools" && viewerRole === "owner")');
    expect(admin).toMatch(/isOwner \? \[[^\]]*MEMBER_SCHOOLS_NAV_ITEM[^\]]*\] : \[\.\.\.baseNavItems, libraryNavItem\]/);
  });
});

describe("/school quote message", () => {
  const school = { name: "โรงเรียนบ้านนา", province: "เลย" };

  it("fills only the empty school and province lines", () => {
    expect(fillQuoteFields(QUOTE_MESSAGE, school)).toBe(
      "ขอใบเสนอราคาแพ็กโรงเรียน KruAorry\nชื่อโรงเรียน: โรงเรียนบ้านนา\nจังหวัด: เลย\nจำนวนครู:\nชื่อผู้ติดต่อ:",
    );
    expect(fillQuoteFields(QUOTE_MESSAGE, null)).toBe(QUOTE_MESSAGE);
    expect(fillQuoteFields(QUOTE_MESSAGE, { name: "ก ข", province: "" })).toContain("จังหวัด:\n");
  });

  it("rewrites LINE OA quote links only", () => {
    expect(fillQuoteHref(lineOaMessageUrl(QUOTE_MESSAGE), school)).toBe(lineOaMessageUrl(fillQuoteFields(QUOTE_MESSAGE, school)));
    expect(fillQuoteHref(lineOaMessageUrl(QUOTE_MESSAGE), null)).toBe(lineOaMessageUrl(QUOTE_MESSAGE));
    expect(fillQuoteHref(lineOaMessageUrl("สอบถามแพ็กโรงเรียน KruAorry"), school)).toBe(lineOaMessageUrl("สอบถามแพ็กโรงเรียน KruAorry"));
    expect(fillQuoteHref(lineShareUrl(QUOTE_MESSAGE), school)).toBe(lineShareUrl(QUOTE_MESSAGE));
  });

  it("the page stays static and shows no member counts", () => {
    expect(read("src/app/school/page.tsx")).toContain('export const dynamic = "force-static"');
    const fill = read("src/app/school/QuoteFill.tsx");
    expect(fill).toContain("getSession()");
    expect(fill).not.toMatch(/owner_member_schools|members/);
  });
});

describe("deploy safety and untouched pages", () => {
  it("fetchProfile does not ask for the new 091 columns", () => {
    const data = read("src/lib/data.ts");
    expect(data).toContain('.select("id, email, full_name, role, plan, avatar_path")');
    expect(data).not.toMatch(/school_id|teaching_levels|job_role/);
  });

  it("the signup page asks nothing about schools", () => {
    // signup lives in the login page (LoginForm, signup mode)
    for (const path of ["src/app/login/page.tsx", "src/app/login/LoginForm.tsx"]) {
      expect(read(path)).not.toMatch(/โรงเรียน|school/i);
    }
  });
});

describe("import-schools script", () => {
  it("reads quoted CSV with Thai headers", () => {
    const rows = parseCsv('รหัสโรงเรียน,ชื่อโรงเรียน\r\n1,"บ้าน ""นา"", เลย"\r\n\r\n');
    expect(rows).toEqual([["รหัสโรงเรียน", "ชื่อโรงเรียน"], ["1", 'บ้าน "นา", เลย']]);
    expect(parseCsv("a\tb\n1\t2\n")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("finds columns by alias or --map", () => {
    expect(mapHeaders(["รหัสสถานศึกษา", "ชื่อสถานศึกษา", "จังหวัด", "อำเภอ", "เขตพื้นที่การศึกษา"])).toEqual({ obec_code: 0, name: 1, province: 2, amphoe: 3, district_office: 4 });
    expect(mapHeaders(["ID", "Nm", "จังหวัด"], { obec_code: "ID", name: "Nm" })).toMatchObject({ obec_code: 0, name: 1, province: 2 });
  });

  it("skips rows without a code, name or province and keeps the last duplicate", () => {
    const cols = { obec_code: 0, name: 1, province: 2 };
    expect(toSchoolRow(["", "โรงเรียน", "เลย"], cols)).toEqual({ skip: "no school code" });
    expect(toSchoolRow(["1042000001", "", "เลย"], cols)).toEqual({ skip: "no school name" });
    expect(toSchoolRow(["1042000001", "โรงเรียน", ""], cols)).toEqual({ skip: "no province" });
    const result = readSchools("รหัสโรงเรียน,ชื่อโรงเรียน,จังหวัด\n1042000001,เก่า,เลย\n1042000001,ใหม่,จ.เลย\n,ไม่มีรหัส,เลย\n");
    expect(result.rows).toEqual([{ obec_code: "1042000001", name: "ใหม่", province: "เลย", amphoe: null, district_office: null }]);
    expect(result.duplicates).toBe(1);
    expect(result.skipped).toEqual({ "no school code": 1 });
    expect(() => readSchools("a,b\n1,2\n")).toThrow(/--map/);
    expect(normalizeProvince("กทม.")).toBe("กรุงเทพมหานคร");
  });

  it("writes safe SQL literals and an upsert on obec_code", () => {
    expect(sqlLiteral("O'Brien")).toBe("'O''Brien'");
    expect(sqlLiteral(null)).toBe("null");
    expect(upsertSql([{ obec_code: "1", name: "x'); drop table x; --", province: "เลย", amphoe: null, district_office: null }]))
      .toContain("('1', 'x''); drop table x; --', 'เลย', null, null)");
    expect(upsertSql([{ obec_code: "1", name: "x", province: "y", amphoe: null, district_office: null }])).toContain("on conflict (obec_code) do update");
  });

  it("decodes UTF-8 (with BOM) and windows-874", () => {
    expect(decodeCsv(new TextEncoder().encode("﻿เลย"))).toEqual({ text: "เลย", encoding: "utf-8" });
    // "เลย" in windows-874
    expect(decodeCsv(new Uint8Array([0xe0, 0xc5, 0xc2]))).toEqual({ text: "เลย", encoding: "windows-874" });
  });
});
