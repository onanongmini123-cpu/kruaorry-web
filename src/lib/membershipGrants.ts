// Bulk Teacher Pro grants (migration 095, /admin/grants). Pure helpers: parsing the pasted list, labels, summaries.

export const GRANT_MAX_EMAILS = 200;

export const GRANT_REASONS = [
  { value: "school_pack", label: "แพ็กโรงเรียน" },
  { value: "ambassador_reward", label: "ครูแกนนำ" },
  { value: "paid_offline", label: "จ่ายนอกระบบ" },
  { value: "comp", label: "แจกฟรี" },
  { value: "test", label: "ทดสอบ (ไม่ส่งอีเมล)" },
] as const;
export type GrantReason = (typeof GRANT_REASONS)[number]["value"];

export type GrantAction =
  | "new" | "replaced_trial" | "extended_paid" | "extended_free" | "unchanged" | "already_granted"
  | "not_found" | "skipped_role" | "invalid_email" | "duplicate" | "too_long" | "founder_skip";

export interface GrantRow {
  email: string;
  fullName: string | null;
  action: GrantAction;
  oldEnd: string | null;
  newEnd: string | null;
  confirmed: boolean | null;
  willEmail: boolean;
  batchId: string | null;
}

export const GRANTING_ACTIONS: readonly GrantAction[] = ["new", "replaced_trial", "extended_paid", "extended_free"];
export const isGranting = (action: GrantAction) => GRANTING_ACTIONS.includes(action);

const ACTIONS = new Set<string>([
  "new", "replaced_trial", "extended_paid", "extended_free", "unchanged", "already_granted",
  "not_found", "skipped_role", "invalid_email", "duplicate", "too_long", "founder_skip",
]);

/** Emails separated by new lines, commas, semicolons or spaces. Keeps order and duplicates (the database flags them). */
export function parseEmailList(text: string): string[] {
  return text.split(/[\s,;]+/).map((part) => part.trim()).filter(Boolean);
}

const bangkokParts = (ms: number) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
};

/** Today (Bangkok) + 12 months, as yyyy-mm-dd. Feb 29 falls back to the last day of the month. */
export function defaultGrantUntil(nowMs: number = Date.now()): string {
  const { y, m, d } = bangkokParts(nowMs);
  const lastDay = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${y + 1}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Client-side hint only; the database enforces the same limits (future, at most 3 years). */
export function grantDateProblem(value: string, nowMs: number = Date.now()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "เลือกวันที่สิ้นสุด";
  const { y, m, d } = bangkokParts(nowMs);
  const today = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (value <= today) return "วันที่สิ้นสุดต้องเป็นอนาคต";
  const max = `${y + 3}-${String(m).padStart(2, "0")}-${String(Math.min(d, new Date(Date.UTC(y + 3, m, 0)).getUTCDate())).padStart(2, "0")}`;
  if (value > max) return "ให้สิทธิ์ได้ไม่เกิน 3 ปี";
  return null;
}

export const thaiDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }) : "—";

export function grantLabel(row: Pick<GrantRow, "action" | "oldEnd" | "newEnd">): string {
  switch (row.action) {
    case "new":
    case "replaced_trial": return `ได้ Pro ถึง ${thaiDay(row.newEnd)}`;
    case "extended_paid": return `ต่อเวลา: ${thaiDay(row.oldEnd)} → ${thaiDay(row.newEnd)}`;
    case "extended_free": return `ขยายถึง ${thaiDay(row.newEnd)}`;
    case "unchanged": return "ไม่เปลี่ยน";
    case "already_granted": return "ได้รับแล้ว";
    case "not_found": return "ยังไม่ได้สมัคร";
    case "skipped_role": return "ข้าม (บัญชีผู้ดูแล)";
    case "invalid_email": return "ข้าม (อีเมลผิดรูปแบบ)";
    case "duplicate": return "ข้าม (ซ้ำในรายการ)";
    case "too_long": return "ข้าม (วันหมดอายุใหม่เกิน 5 ปี)";
    case "founder_skip": return "ข้าม (สมาชิก Founder ไม่แตะ)";
  }
}

export function parseGridRows(data: unknown): GrantRow[] {
  if (!Array.isArray(data)) return [];
  const out: GrantRow[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.g_email !== "string" || typeof r.g_action !== "string" || !ACTIONS.has(r.g_action)) continue;
    out.push({
      email: r.g_email,
      fullName: typeof r.g_full_name === "string" ? r.g_full_name : null,
      action: r.g_action as GrantAction,
      oldEnd: typeof r.g_old_end === "string" ? r.g_old_end : null,
      newEnd: typeof r.g_new_end === "string" ? r.g_new_end : null,
      confirmed: typeof r.g_confirmed === "boolean" ? r.g_confirmed : null,
      willEmail: r.g_will_email === true,
      batchId: typeof r.g_batch_id === "string" ? r.g_batch_id : null,
    });
  }
  return out;
}

export interface HistoryBatch {
  batchId: string;
  createdAt: string;
  reason: string;
  schoolName: string | null;
  until: string;
  seats: number | null;
  total: number;
  granted: number;
  emailsQueued: number;
  items: { email: string; action: GrantAction; oldEnd: string | null; newEnd: string | null }[];
}

export function parseHistory(data: unknown): HistoryBatch[] {
  if (!Array.isArray(data)) return [];
  const out: HistoryBatch[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.batch_id !== "string" || typeof r.created_at !== "string") continue;
    const items = Array.isArray(r.items) ? r.items.flatMap((x) => {
      if (!x || typeof x !== "object") return [];
      const i = x as Record<string, unknown>;
      if (typeof i.email !== "string" || typeof i.action !== "string" || !ACTIONS.has(i.action)) return [];
      return [{ email: i.email, action: i.action as GrantAction, oldEnd: typeof i.old_end === "string" ? i.old_end : null, newEnd: typeof i.new_end === "string" ? i.new_end : null }];
    }) : [];
    out.push({
      batchId: r.batch_id,
      createdAt: r.created_at,
      reason: typeof r.reason === "string" ? r.reason : "",
      schoolName: typeof r.school_name === "string" ? r.school_name : null,
      until: typeof r.requested_until_date === "string" ? r.requested_until_date : "",
      seats: typeof r.seats === "number" ? r.seats : null,
      total: Number(r.total) || 0,
      granted: Number(r.granted) || 0,
      emailsQueued: Number(r.emails_queued) || 0,
      items,
    });
  }
  return out;
}

export interface GrantCounts { total: number; granted: number; extended: number; unchanged: number; skipped: number; notFound: number; unconfirmed: number }

export function countGrants(rows: GrantRow[]): GrantCounts {
  const c: GrantCounts = { total: rows.length, granted: 0, extended: 0, unchanged: 0, skipped: 0, notFound: 0, unconfirmed: 0 };
  for (const r of rows) {
    if (r.action === "new" || r.action === "replaced_trial") c.granted++;
    else if (r.action === "extended_paid" || r.action === "extended_free") c.extended++;
    else if (r.action === "unchanged" || r.action === "already_granted") c.unchanged++;
    else if (r.action === "not_found") c.notFound++;
    else c.skipped++;
    if (isGranting(r.action) && r.confirmed === false) c.unconfirmed++;
  }
  return c;
}

export const SCHOOL_SIGNUP_NOTE = "ให้คุณครูสมัครบัญชีฟรีที่ kruaorry.com ด้วยอีเมลนี้ แล้วแจ้งกลับ";

/** Text the owner can paste to the school: who is already on Pro, and who still has to sign up. */
export function buildSchoolSummary(rows: GrantRow[], school: string | null, until: string): string {
  const done = rows.filter((r) => isGranting(r.action) || r.action === "already_granted" || r.action === "unchanged").map((r) => r.email);
  const waiting = rows.filter((r) => r.action === "not_found").map((r) => r.email);
  const lines = [`สรุปการเปิดสิทธิ์ Teacher Pro${school ? ` · ${school}` : ""} (ใช้ได้ถึง ${thaiDay(`${until}T12:00:00+07:00`)})`, ""];
  lines.push(`เปิดสิทธิ์แล้ว ${done.length} คน`);
  for (const email of done) lines.push(`- ${email}`);
  if (waiting.length) {
    lines.push("", `ยังไม่ได้สมัคร ${waiting.length} คน`);
    for (const email of waiting) lines.push(`- ${email}`);
    lines.push("", SCHOOL_SIGNUP_NOTE);
  }
  return lines.join("\n");
}
