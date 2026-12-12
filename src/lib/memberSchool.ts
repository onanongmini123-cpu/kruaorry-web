import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * โรงเรียนของสมาชิก (migration 091). All fields are optional and asked for
 * only after a teacher has really used the site — never on the signup page.
 *
 * Deploy safety: everything here goes through the 091 RPCs and the `schools`
 * table. Before 091 is applied those calls fail, and every helper treats a
 * failure as "feature not available" (null / empty), so the member area keeps
 * working and the card simply never shows.
 */

/**
 * The one list of ชั้นที่สอน. Migration 092's check constraint is built from
 * this same list (`teachingLevelsSqlArray`), and a test keeps the two equal.
 */
export const TEACHING_LEVEL_GROUPS = [
  { id: "early", label: "ปฐมวัย", levels: ["อนุบาล 1", "อนุบาล 2", "อนุบาล 3"] },
  { id: "primary", label: "ประถม", levels: ["ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6"] },
  { id: "lower", label: "มัธยมต้น", levels: ["ม.1", "ม.2", "ม.3"] },
  { id: "upper", label: "มัธยมปลาย", levels: ["ม.4", "ม.5", "ม.6"] },
  { id: "vocational", label: "อาชีวะ", levels: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"] },
  { id: "other", label: "อื่น ๆ", levels: ["กศน.", "การศึกษาพิเศษ", "อุดมศึกษา", "กวดวิชา/ติวเตอร์"] },
] as const;
export type TeachingLevelGroup = (typeof TEACHING_LEVEL_GROUPS)[number];

/** Every level a teacher can tick today. */
export const TEACHING_LEVELS: readonly string[] = TEACHING_LEVEL_GROUPS.flatMap((g) => g.levels);

/**
 * Saved before 092 ("อนุบาล" without a year). Kept as it is — we do not know
 * which year the teacher meant — and shown in ปฐมวัย as "อนุบาล (เดิม)".
 */
export const LEGACY_TEACHING_LEVELS = [{ value: "อนุบาล", label: "อนุบาล (เดิม)", group: "early" }] as const;

/** What the database accepts: today's list plus the legacy values. */
export const ALLOWED_TEACHING_LEVELS: readonly string[] = [...TEACHING_LEVELS, ...LEGACY_TEACHING_LEVELS.map((l) => l.value)];

/** `array['อนุบาล 1', …]::text[]` for the 092 check constraint. */
export function teachingLevelsSqlArray(levels: readonly string[] = ALLOWED_TEACHING_LEVELS): string {
  return `array[${levels.map((l) => `'${l.replace(/'/g, "''")}'`).join(",")}]::text[]`;
}

/** Legacy values a group shows as extra chips (only when the member has them saved). */
export function legacyLevelsFor(groupId: string, saved: readonly string[]) {
  return LEGACY_TEACHING_LEVELS.filter((l) => l.group === groupId && saved.includes(l.value));
}

/** Short text on a closed group: "" · "ทั้งหมด" · "ป.3, ป.4" · "อนุบาล (เดิม)". */
export function teachingGroupSummary(group: Pick<TeachingLevelGroup, "id" | "levels">, selected: readonly string[]): string {
  const picked = group.levels.filter((l) => selected.includes(l));
  const legacy = LEGACY_TEACHING_LEVELS.filter((l) => l.group === group.id && selected.includes(l.value)).map((l) => l.label);
  if (picked.length === group.levels.length && group.levels.length > 1) return ["ทั้งหมด", ...legacy].join(", ");
  return [...legacy, ...picked].join(", ");
}

/** Groups opened when the form loads: those with something already ticked. */
export function initiallyOpenGroups(selected: readonly string[]): string[] {
  return TEACHING_LEVEL_GROUPS.filter(
    (g) => g.levels.some((l) => selected.includes(l)) || LEGACY_TEACHING_LEVELS.some((l) => l.group === g.id && selected.includes(l.value)),
  ).map((g) => g.id);
}

/** "เลือกทั้งหมด" adds the group's levels; "ล้าง" removes them (and its legacy values). */
export function toggleTeachingGroup(groupId: string, selected: readonly string[]): string[] {
  const group = TEACHING_LEVEL_GROUPS.find((g) => g.id === groupId);
  if (!group) return [...selected];
  const all = group.levels.every((l) => selected.includes(l));
  if (all) {
    const drop = new Set<string>([...group.levels, ...LEGACY_TEACHING_LEVELS.filter((l) => l.group === groupId).map((l) => l.value)]);
    return selected.filter((l) => !drop.has(l));
  }
  return [...selected, ...group.levels.filter((l) => !selected.includes(l))];
}

export const JOB_ROLES = [
  { value: "teacher", label: "ครู" },
  { value: "director", label: "ผอ." },
  { value: "academic", label: "ฝ่ายวิชาการ" },
  { value: "tutor", label: "ติวเตอร์/ครูสอนพิเศษ" },
  { value: "other", label: "อื่น ๆ" },
] as const;
export type JobRole = (typeof JOB_ROLES)[number]["value"];

/** The 77 provinces, for "หาโรงเรียนไม่เจอ" and the owner filter. */
export const THAI_PROVINCES = [
  "กรุงเทพมหานคร", "กระบี่", "กาญจนบุรี", "กาฬสินธุ์", "กำแพงเพชร", "ขอนแก่น", "จันทบุรี", "ฉะเชิงเทรา",
  "ชลบุรี", "ชัยนาท", "ชัยภูมิ", "ชุมพร", "เชียงราย", "เชียงใหม่", "ตรัง", "ตราด", "ตาก", "นครนายก",
  "นครปฐม", "นครพนม", "นครราชสีมา", "นครศรีธรรมราช", "นครสวรรค์", "นนทบุรี", "นราธิวาส", "น่าน",
  "บึงกาฬ", "บุรีรัมย์", "ปทุมธานี", "ประจวบคีรีขันธ์", "ปราจีนบุรี", "ปัตตานี", "พระนครศรีอยุธยา",
  "พะเยา", "พังงา", "พัทลุง", "พิจิตร", "พิษณุโลก", "เพชรบุรี", "เพชรบูรณ์", "แพร่", "ภูเก็ต",
  "มหาสารคาม", "มุกดาหาร", "แม่ฮ่องสอน", "ยโสธร", "ยะลา", "ร้อยเอ็ด", "ระนอง", "ระยอง", "ราชบุรี",
  "ลพบุรี", "ลำปาง", "ลำพูน", "เลย", "ศรีสะเกษ", "สกลนคร", "สงขลา", "สตูล", "สมุทรปราการ",
  "สมุทรสงคราม", "สมุทรสาคร", "สระแก้ว", "สระบุรี", "สิงห์บุรี", "สุโขทัย", "สุพรรณบุรี",
  "สุราษฎร์ธานี", "สุรินทร์", "หนองคาย", "หนองบัวลำภู", "อ่างทอง", "อำนาจเจริญ", "อุดรธานี",
  "อุตรดิตถ์", "อุทัยธานี", "อุบลราชธานี",
] as const;

export type MySchoolInfo = {
  schoolId: string | null;
  schoolName: string | null;
  amphoe: string | null;
  districtOffice: string | null;
  schoolNameCustom: string | null;
  province: string | null;
  teachingLevels: string[];
  jobRole: JobRole | null;
  updatedAt: string | null;
  dismissedAt: string | null;
  /** The server saw this member's own saved / created things (091 `has_activity`). */
  hasActivity: boolean;
};

export type SchoolSearchResult = {
  id: string;
  name: string;
  amphoe: string | null;
  province: string;
  districtOffice: string | null;
};

export type SchoolInfoInput = {
  schoolId: string | null;
  schoolNameCustom: string | null;
  province: string | null;
  teachingLevels: string[];
  jobRole: JobRole | null;
};

/** "ไว้ทีหลัง" hides the card for this long. */
export const SCHOOL_PROMPT_SNOOZE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
export const SCHOOL_SEARCH_MIN_CHARS = 2;
export const SCHOOL_SEARCH_LIMIT = 20;

/** Browser flag: this device has played / opened / downloaded something. */
export const SITE_USED_KEY = "kruaorry:used-site:v1";

export function hasSchool(info: Pick<MySchoolInfo, "schoolId" | "schoolNameCustom"> | null): boolean {
  return Boolean(info && (info.schoolId || (info.schoolNameCustom && info.schoolNameCustom.trim())));
}

/**
 * The small card in the member area shows only when the feature is live,
 * the member has used the site at least once, has no school yet, and has not
 * pressed "ไว้ทีหลัง" (or deleted their school) in the last 30 days.
 */
export function shouldShowSchoolPrompt(info: MySchoolInfo | null, usedOnThisDevice: boolean, now: Date = new Date()): boolean {
  if (!info) return false;
  if (hasSchool(info)) return false;
  if (!info.hasActivity && !usedOnThisDevice) return false;
  if (info.dismissedAt) {
    const dismissed = Date.parse(info.dismissedAt);
    if (Number.isFinite(dismissed) && now.getTime() - dismissed < SCHOOL_PROMPT_SNOOZE_DAYS * DAY_MS) return false;
  }
  return true;
}

export function markSiteUsed(): void {
  try {
    window.localStorage.setItem(SITE_USED_KEY, "1");
  } catch {
    // Private mode / blocked storage: the server-side activity check still works.
  }
}

export function siteUsedOnThisDevice(): boolean {
  try {
    return window.localStorage.getItem(SITE_USED_KEY) === "1";
  } catch {
    return false;
  }
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function parseMySchoolInfo(raw: unknown): MySchoolInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const role = text(r.job_role);
  return {
    schoolId: text(r.school_id),
    schoolName: text(r.school_name),
    amphoe: text(r.amphoe),
    districtOffice: text(r.district_office),
    schoolNameCustom: text(r.school_name_custom),
    province: text(r.province),
    teachingLevels: Array.isArray(r.teaching_levels) ? r.teaching_levels.filter((v): v is string => typeof v === "string") : [],
    jobRole: JOB_ROLES.some((j) => j.value === role) ? (role as JobRole) : null,
    updatedAt: text(r.updated_at),
    dismissedAt: text(r.dismissed_at),
    hasActivity: r.has_activity === true,
  };
}

/** null = signed out, or 091 not applied yet (the card then never shows). */
export async function fetchMySchoolInfo(supabase: SupabaseClient): Promise<MySchoolInfo | null> {
  try {
    const { data, error } = await supabase.rpc("my_school_info");
    if (error) return null;
    return parseMySchoolInfo(data);
  } catch {
    return null;
  }
}

/** Escapes LIKE wildcards so a typed "%" or "_" is matched literally. */
export function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function normalizeSchoolQuery(query: string): string {
  return query.replace(/\s+/g, " ").trim().slice(0, 80);
}

export async function searchSchools(supabase: SupabaseClient, query: string): Promise<SchoolSearchResult[]> {
  const q = normalizeSchoolQuery(query);
  if (Array.from(q).length < SCHOOL_SEARCH_MIN_CHARS) return [];
  try {
    const { data, error } = await supabase
      .from("schools")
      .select("id, name, amphoe, province, district_office")
      .ilike("name", likePattern(q))
      .order("name")
      .limit(SCHOOL_SEARCH_LIMIT);
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      amphoe: text(row.amphoe),
      province: String(row.province),
      districtOffice: text(row.district_office),
    }));
  } catch {
    return [];
  }
}

/** "ชื่อ · อำเภอ · จังหวัด" (อำเภอ left out when the list has none). */
export function schoolResultLabel(school: Pick<SchoolSearchResult, "name" | "amphoe" | "province">): string {
  return [school.name, school.amphoe, school.province].filter(Boolean).join(" · ");
}

/** Client-side check that mirrors the 091 RPC, so the form can say what is missing before sending. */
export function schoolInputError(input: SchoolInfoInput): string | null {
  if (input.schoolId) return null;
  if (!input.schoolNameCustom?.trim() || input.schoolNameCustom.trim().length < 2) return "พิมพ์ชื่อโรงเรียน หรือเลือกจากรายชื่อ";
  if (!input.province) return "เลือกจังหวัดของโรงเรียน";
  return null;
}

export async function saveMySchoolInfo(supabase: SupabaseClient, input: SchoolInfoInput): Promise<MySchoolInfo | null> {
  const { error } = await supabase.rpc("update_my_school_info", {
    p_school_id: input.schoolId,
    p_school_name_custom: input.schoolId ? null : input.schoolNameCustom?.trim() || null,
    p_province: input.schoolId ? null : input.province,
    p_teaching_levels: input.teachingLevels,
    p_job_role: input.jobRole,
  });
  if (error) throw error;
  return fetchMySchoolInfo(supabase);
}

export async function dismissSchoolPrompt(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase.rpc("dismiss_my_school_prompt");
  if (error) throw error;
}

export async function clearMySchoolInfo(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase.rpc("clear_my_school_info");
  if (error) throw error;
}

/** Name and province to show / prefill, from a listed school or a typed one. */
export function schoolDisplay(info: MySchoolInfo | null): { name: string; province: string } | null {
  if (!info || !hasSchool(info)) return null;
  const name = info.schoolName ?? info.schoolNameCustom;
  if (!name) return null;
  return { name, province: info.province ?? "" };
}

/* ---------- owner report ---------- */

export type MemberSchoolRow = {
  schoolId: string | null;
  name: string;
  province: string;
  districtOffice: string | null;
  amphoe: string | null;
  custom: boolean;
  members: number;
  paid: number;
  trial: number;
};

export type MemberSchoolsReport = { items: MemberSchoolRow[]; membersWithSchool: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

export function parseMemberSchoolsReport(raw: unknown): MemberSchoolsReport {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(r.items) ? r.items : [];
  return {
    items: items
      .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object")
      .map((i) => ({
        schoolId: text(i.school_id),
        name: String(i.name ?? ""),
        province: String(i.province ?? ""),
        districtOffice: text(i.district_office),
        amphoe: text(i.amphoe),
        custom: i.custom === true,
        members: num(i.members),
        paid: num(i.paid),
        trial: num(i.trial),
      }))
      .sort((a, b) => b.members - a.members || a.name.localeCompare(b.name, "th")),
    membersWithSchool: num(r.members_with_school),
  };
}

/** สพป.เลย เขต 2 is hidden by default (ครูอรรี่'s own area). */
export const DEFAULT_HIDDEN_DISTRICTS = ["สพป.เลย เขต 2"];

export function filterMemberSchools(
  rows: MemberSchoolRow[],
  { province, district, hiddenDistricts }: { province: string; district: string; hiddenDistricts: string[] },
): MemberSchoolRow[] {
  const hidden = new Set(hiddenDistricts);
  return rows.filter(
    (row) =>
      (!province || row.province === province) &&
      (!district || row.districtOffice === district) &&
      !(row.districtOffice && hidden.has(row.districtOffice)),
  );
}

function csvCell(value: string | number): string {
  let s = String(value);
  // Spreadsheet formula injection: a cell starting with = + - @ is shown as text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** School, province, district and totals only — never an email or a member name. */
export function memberSchoolsCsv(rows: MemberSchoolRow[]): string {
  const header = ["โรงเรียน", "จังหวัด", "เขตพื้นที่", "อำเภอ", "สมาชิกทั้งหมด", "Pro (จ่ายแล้ว)", "ทดลองใช้"];
  const lines = rows.map((r) =>
    [r.name, r.province, r.districtOffice ?? "", r.amphoe ?? "", r.members, r.paid, r.trial].map(csvCell).join(","),
  );
  // BOM so Excel opens the Thai text as UTF-8.
  return `﻿${[header.join(","), ...lines].join("\r\n")}\r\n`;
}
