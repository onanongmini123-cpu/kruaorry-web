import type { SupabaseClient } from "@supabase/supabase-js";
import { isPicture, isShareCode, questionsFromJson, type LiveQuestion } from "@/lib/liveQuiz";
import { isMediaPath } from "@/lib/liveQuizMediaPath";

/**
 * "เกมจากเพื่อนครู": the public library of question sets teachers share (migration 071).
 * Everything goes through security-definer functions; no table is read directly.
 */

export const LIBRARY_SUBJECTS = ["thai", "english", "math", "science", "social", "art", "other"] as const;
export type LibrarySubject = (typeof LIBRARY_SUBJECTS)[number];

export const LIBRARY_GRADES = ["k", "p1", "p2", "p3", "p4", "p5", "p6", "m1", "m2", "m3", "m4", "m5", "m6"] as const;
export type LibraryGrade = (typeof LIBRARY_GRADES)[number];

export const SUBJECT_INFO: Readonly<Record<LibrarySubject, { th: string; en: string; pic: string; tone: string }>> = {
  thai: { th: "ไทย", en: "Thai", pic: "📖", tone: "pink" },
  english: { th: "อังกฤษ", en: "English", pic: "🔤", tone: "blue" },
  math: { th: "คณิต", en: "Maths", pic: "➕", tone: "amber" },
  science: { th: "วิทย์", en: "Science", pic: "🔬", tone: "green" },
  social: { th: "สังคม", en: "Social studies", pic: "🌏", tone: "purple" },
  art: { th: "ศิลปะ", en: "Arts", pic: "🎨", tone: "red" },
  other: { th: "อื่น ๆ", en: "Other", pic: "✨", tone: "ink" },
};

export function isLibrarySubject(value: unknown): value is LibrarySubject {
  return typeof value === "string" && (LIBRARY_SUBJECTS as readonly string[]).includes(value);
}

export function isLibraryGrade(value: unknown): value is LibraryGrade {
  return typeof value === "string" && (LIBRARY_GRADES as readonly string[]).includes(value);
}

/** ป.1 / ม.1 in Thai; in English the international Grade 1–12 (ป.1 = Grade 1, ม.1 = Grade 7; ครูเลือก 5 ธ.ค.). */
export function gradeLabel(grade: LibraryGrade, lang: "th" | "en" = "th"): string {
  if (grade === "k") return lang === "th" ? "อนุบาล" : "Kindergarten";
  const year = Number(grade.slice(1));
  if (lang === "en") return `Grade ${grade[0] === "p" ? year : year + 6}`;
  return `${grade[0] === "p" ? "ป." : "ม."}${year}`;
}

export const REJECT_REASONS = ["wrong_answer", "typo", "unsuitable", "duplicate", "too_short", "copyright", "other"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export const REJECT_REASON_TEXT: Readonly<Record<RejectReason, { th: string; en: string }>> = {
  wrong_answer: { th: "มีข้อที่เฉลยผิด", en: "Some answers are marked wrong" },
  typo: { th: "พิมพ์ผิดหลายจุด", en: "Several typing mistakes" },
  unsuitable: { th: "เนื้อหาหรือภาพไม่เหมาะกับเด็ก", en: "Content or pictures not suitable for children" },
  duplicate: { th: "ซ้ำกับชุดที่มีในคลังแล้ว", en: "Already in the library" },
  too_short: { th: "ข้อน้อยเกินไป (แนะนำ 5 ข้อขึ้นไป)", en: "Too few questions (5 or more recommended)" },
  copyright: { th: "นำงานของคนอื่นมาโดยไม่ได้รับอนุญาต", en: "Uses someone else's work without permission" },
  other: { th: "เหตุผลอื่น (ดูหมายเหตุ)", en: "Other (see note)" },
};

export function isRejectReason(value: unknown): value is RejectReason {
  return typeof value === "string" && (REJECT_REASONS as readonly string[]).includes(value);
}

export const REPORT_REASONS = ["wrong_answer", "unsuitable", "copyright", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_TEXT: Readonly<Record<ReportReason, string>> = {
  wrong_answer: "มีข้อที่เฉลยผิด",
  unsuitable: "ไม่เหมาะกับเด็ก",
  copyright: "ลอกงานของคนอื่น",
  other: "อื่น ๆ",
};

export function isReportReason(value: unknown): value is ReportReason {
  return typeof value === "string" && (REPORT_REASONS as readonly string[]).includes(value);
}

export type LibrarySort = "new" | "popular" | "week";

export interface LibraryCard {
  code: string;
  title: string;
  subject: LibrarySubject;
  grade: LibraryGrade;
  questionCount: number;
  creatorName: string | null;
  /** First picture in the set, or the subject's picture (used when there is no preview). */
  cover: string;
  /** The first question, drawn as a small game screen on the card (migration 072). */
  preview?: LibraryPreview | null;
  /** Uploaded cover picture (075): the starred question picture, else the first one. */
  coverImg?: string | null;
  plays: number;
  likes: number;
  weekPlays: number;
  publishedAt: string;
}

/** What a card cover shows: the first question as it looks in the game (never the answer). */
export interface LibraryPreview {
  text: string;
  choices: string[];
  pic: string | null;
}

export const PREVIEW_TEXT_MAX = 120;
export const PREVIEW_CHOICE_MAX = 40;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** A preview row from live_quiz_library_previews, or null when it does not look right. */
export function toLibraryPreview(row: Record<string, unknown> | null | undefined): LibraryPreview | null {
  if (!row || typeof row.question !== "string") return null;
  const text = row.question.trim();
  const choices = (Array.isArray(row.choices) ? row.choices : [])
    .map((choice) => (typeof choice === "string" ? choice.trim() : typeof choice === "number" ? String(choice) : ""))
    .filter((choice) => choice.length > 0)
    .slice(0, 4)
    .map((choice) => clip(choice, PREVIEW_CHOICE_MAX));
  if (!text || choices.length < 2) return null;
  return { text: clip(text, PREVIEW_TEXT_MAX), choices, pic: isPicture(row.pic) ? String(row.pic).trim() : null };
}

/** First-question previews for library cards, by code. Empty when 072 is not applied or the call fails. */
export async function libraryPreviews(supabase: SupabaseClient, codes: string[]): Promise<Map<string, LibraryPreview>> {
  const wanted = [...new Set(codes.filter(isShareCode))].slice(0, 60);
  const previews = new Map<string, LibraryPreview>();
  if (wanted.length === 0) return previews;
  const { data, error } = await supabase.rpc("live_quiz_library_previews", { p_codes: wanted });
  if (error) {
    failure(error, "previews");
    return previews;
  }
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    const preview = toLibraryPreview(row);
    if (preview && isShareCode(row.code)) previews.set(row.code, preview);
  }
  return previews;
}

/** Uploaded cover pictures for library cards, by code. Empty when 075 is not applied or the call fails. */
export async function libraryCovers(supabase: SupabaseClient, codes: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(codes.filter(isShareCode))].slice(0, 60);
  const covers = new Map<string, string>();
  if (wanted.length === 0) return covers;
  const { data, error } = await supabase.rpc("live_quiz_library_covers", { p_codes: wanted });
  if (error) {
    failure(error, "covers");
    return covers;
  }
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    if (isShareCode(row.code) && isMediaPath(row.img)) covers.set(row.code, row.img);
  }
  return covers;
}

/** The set's cover picture from its questions: the starred picture, else the first one. */
export function coverFromQuestions(questions: readonly LiveQuestion[]): string | null {
  return questions.find((question) => question.cover && isMediaPath(question.img))?.img
    ?? questions.find((question) => isMediaPath(question.img))?.img
    ?? null;
}

export interface LibrarySet extends LibraryCard {
  questions: LiveQuestion[];
  liked: boolean;
  canCopy: boolean;
  isMine: boolean;
}

export type LibraryFailureCode = "missing" | "signin" | "paid" | "limit" | "notfound" | "invalid" | "failed";
export type LibraryResult<T> = { ok: true; value: T } | { ok: false; code: LibraryFailureCode };

interface DbError {
  code?: string;
  message?: string;
}

function failure(error: DbError | null, what: string): { ok: false; code: LibraryFailureCode } {
  if (error) console.error(`library: ${what} failed`, error.code ?? "", error.message ?? "");
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code === "42P01" || code === "PGRST202" || code === "PGRST205" || code === "42883") return { ok: false, code: "missing" };
  if (code === "54000") return { ok: false, code: "limit" };
  if (code === "P0002") return { ok: false, code: "notfound" };
  if (code === "22023") return { ok: false, code: "invalid" };
  if (code === "42501" && /paid plan/i.test(message)) return { ok: false, code: "paid" };
  if (code === "42501") return { ok: false, code: "signin" };
  return { ok: false, code: "failed" };
}

const toNumber = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
};

/** A library row from the database, or null when it does not look right. */
export function toLibraryCard(row: Record<string, unknown> | null | undefined): LibraryCard | null {
  if (!row || !isShareCode(row.code) || typeof row.title !== "string") return null;
  if (!isLibrarySubject(row.subject) || !isLibraryGrade(row.grade)) return null;
  const creator = typeof row.creator_name === "string" && row.creator_name.trim() ? row.creator_name.trim() : null;
  return {
    code: row.code,
    title: row.title,
    subject: row.subject,
    grade: row.grade,
    questionCount: toNumber(row.question_count),
    creatorName: creator,
    cover: isPicture(row.cover) ? String(row.cover).trim() : SUBJECT_INFO[row.subject].pic,
    plays: toNumber(row.play_count),
    likes: toNumber(row.like_count),
    weekPlays: toNumber(row.week_plays),
    publishedAt: String(row.published_at ?? ""),
  };
}

export interface LibraryQuery {
  query?: string | null;
  subject?: LibrarySubject | null;
  grade?: LibraryGrade | null;
  sort?: LibrarySort;
  limit?: number;
  offset?: number;
  /** Only sets written in this language (084). Left out = every language, as before 084. */
  lang?: "th" | "en" | null;
  /** With lang: fail instead of listing every set when the database has no 084 yet (the sitemap). */
  strictLang?: boolean;
}

export async function listLibrary(
  supabase: SupabaseClient,
  query: LibraryQuery,
): Promise<LibraryResult<{ cards: LibraryCard[]; total: number }>> {
  const text = query.query?.trim() ?? "";
  const base = {
    p_query: text.length > 0 && text.length <= 60 ? text : null,
    p_subject: query.subject ?? null,
    p_grade: query.grade ?? null,
    p_sort: query.sort ?? "new",
    p_limit: query.limit ?? 24,
    p_offset: query.offset ?? 0,
  };
  // p_lang is sent only when asked for, so the Thai pages make exactly the call they made before 084.
  let { data, error } = await supabase.rpc("live_quiz_library_list", query.lang ? { ...base, p_lang: query.lang } : base);
  if (error && query.lang && !query.strictLang && error.code === "PGRST202") {
    // A database without 084 has no p_lang: show every set rather than an error page.
    ({ data, error } = await supabase.rpc("live_quiz_library_list", base));
  }
  if (error) return failure(error, "list");
  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  const cards = rows.map(toLibraryCard).filter((card): card is LibraryCard => card !== null);
  return { ok: true, value: { cards, total: rows.length > 0 ? toNumber(rows[0].total) : 0 } };
}

export async function getLibrarySet(supabase: SupabaseClient, code: string): Promise<LibraryResult<LibrarySet | null>> {
  if (!isShareCode(code)) return { ok: true, value: null };
  const { data, error } = await supabase.rpc("live_quiz_library_get", { p_code: code });
  if (error) return failure(error, "open");
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
  const card = toLibraryCard(row);
  if (!card || !row) return { ok: true, value: null };
  const questions = questionsFromJson(row.questions);
  if (questions.length === 0) return { ok: true, value: null };
  return {
    ok: true,
    value: { ...card, questions, liked: row.liked === true, canCopy: row.can_copy === true, isMine: row.is_mine === true },
  };
}

export async function countLibraryPlay(supabase: SupabaseClient, code: string): Promise<void> {
  if (!isShareCode(code)) return;
  const { error } = await supabase.rpc("live_quiz_library_play", { p_code: code });
  if (error) console.error("library: play count failed", error.code ?? "", error.message ?? "");
}

export async function likeLibrarySet(supabase: SupabaseClient, code: string, on: boolean): Promise<LibraryResult<number>> {
  const { data, error } = await supabase.rpc("live_quiz_library_like", { p_code: code, p_on: on });
  if (error) return failure(error, "like");
  return { ok: true, value: toNumber(data) };
}

export async function reportLibrarySet(
  supabase: SupabaseClient,
  code: string,
  reason: ReportReason,
  note: string,
): Promise<LibraryResult<null>> {
  const { error } = await supabase.rpc("live_quiz_library_report", { p_code: code, p_reason: reason, p_note: note.trim() || null });
  if (error) return failure(error, "report");
  return { ok: true, value: null };
}

/** Copies a library set or a privately shared set into the caller's sets (paid plans). */
export async function copySharedSet(supabase: SupabaseClient, code: string, suffix: string): Promise<LibraryResult<string>> {
  if (!isShareCode(code)) return { ok: false, code: "notfound" };
  const { data, error } = await supabase.rpc("live_quiz_copy", { p_code: code, p_suffix: suffix });
  if (error) return failure(error, "copy");
  if (typeof data !== "string") return { ok: false, code: "failed" };
  return { ok: true, value: data };
}

export async function submitToLibrary(
  supabase: SupabaseClient,
  input: { setId: string; subject: LibrarySubject; grade: LibraryGrade; creatorName: string | null },
): Promise<LibraryResult<string>> {
  const { data, error } = await supabase.rpc("live_quiz_library_submit", {
    p_set_id: input.setId,
    p_subject: input.subject,
    p_grade: input.grade,
    p_creator_name: input.creatorName?.trim() || null,
  });
  if (error) return failure(error, "submit");
  if (!isShareCode(data)) return { ok: false, code: "failed" };
  return { ok: true, value: data };
}

export async function withdrawFromLibrary(supabase: SupabaseClient, setId: string): Promise<LibraryResult<null>> {
  const { error } = await supabase.rpc("live_quiz_library_withdraw", { p_set_id: setId });
  if (error) return failure(error, "withdraw");
  return { ok: true, value: null };
}

export type LibraryStatus = "pending" | "rejected" | "published" | "hidden";

export interface MyLibraryEntry {
  setId: string;
  code: string;
  published: boolean;
  hidden: boolean;
  reviewStatus: "pending" | "rejected" | null;
  rejectReason: RejectReason | null;
  rejectNote: string | null;
  approvedAt: string | null;
  subject: LibrarySubject | null;
  grade: LibraryGrade | null;
  creatorName: string | null;
  plays: number;
  likes: number;
}

/** What the teacher should see first for an entry. */
export function libraryStatus(entry: MyLibraryEntry): LibraryStatus {
  if (entry.reviewStatus === "pending") return "pending";
  if (entry.reviewStatus === "rejected") return "rejected";
  if (entry.hidden) return "hidden";
  return "published";
}

export async function myLibraryEntries(supabase: SupabaseClient): Promise<LibraryResult<Map<string, MyLibraryEntry>>> {
  const { data, error } = await supabase.rpc("live_quiz_library_mine");
  if (error) return failure(error, "mine");
  const entries = new Map<string, MyLibraryEntry>();
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    if (typeof row.set_id !== "string" || !isShareCode(row.code)) continue;
    const status = row.review_status === "pending" || row.review_status === "rejected" ? row.review_status : null;
    entries.set(row.set_id, {
      setId: row.set_id,
      code: row.code,
      published: row.published === true,
      hidden: row.hidden === true,
      reviewStatus: status,
      rejectReason: isRejectReason(row.reject_reason) ? row.reject_reason : null,
      rejectNote: typeof row.reject_note === "string" ? row.reject_note : null,
      approvedAt: typeof row.approved_at === "string" ? row.approved_at : null,
      subject: isLibrarySubject(row.subject) ? row.subject : null,
      grade: isLibraryGrade(row.grade) ? row.grade : null,
      creatorName: typeof row.creator_name === "string" ? row.creator_name : null,
      plays: toNumber(row.play_count),
      likes: toNumber(row.like_count),
    });
  }
  return { ok: true, value: entries };
}

// Staff ------------------------------------------------------------------------------

export interface QueueItem {
  setId: string;
  code: string;
  ownerName: string | null;
  ownerEmail: string | null;
  title: string;
  questions: LiveQuestion[];
  subject: LibrarySubject;
  grade: LibraryGrade;
  creatorName: string | null;
  submittedAt: string;
  isUpdate: boolean;
  publishedTitle: string | null;
}

export async function libraryAdminCounts(supabase: SupabaseClient): Promise<LibraryResult<{ pending: number; reports: number }>> {
  const { data, error } = await supabase.rpc("live_quiz_library_admin_counts");
  if (error) return failure(error, "admin counts");
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
  return { ok: true, value: { pending: toNumber(row?.pending), reports: toNumber(row?.reports) } };
}

export async function libraryQueue(supabase: SupabaseClient): Promise<LibraryResult<QueueItem[]>> {
  const { data, error } = await supabase.rpc("live_quiz_library_queue");
  if (error) return failure(error, "queue");
  const items: QueueItem[] = [];
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    if (typeof row.set_id !== "string" || !isShareCode(row.code) || typeof row.title !== "string") continue;
    if (!isLibrarySubject(row.subject) || !isLibraryGrade(row.grade)) continue;
    items.push({
      setId: row.set_id,
      code: row.code,
      ownerName: typeof row.owner_name === "string" ? row.owner_name : null,
      ownerEmail: typeof row.owner_email === "string" ? row.owner_email : null,
      title: row.title,
      questions: questionsFromJson(row.questions),
      subject: row.subject,
      grade: row.grade,
      creatorName: typeof row.creator_name === "string" ? row.creator_name : null,
      submittedAt: String(row.submitted_at ?? ""),
      isUpdate: row.is_update === true,
      publishedTitle: typeof row.published_title === "string" ? row.published_title : null,
    });
  }
  return { ok: true, value: items };
}

export async function reviewLibrarySet(
  supabase: SupabaseClient,
  setId: string,
  decision: { approve: true } | { approve: false; reason: RejectReason; note: string },
): Promise<LibraryResult<null>> {
  const { error } = await supabase.rpc("live_quiz_library_review", {
    p_set_id: setId,
    p_approve: decision.approve,
    p_reason: decision.approve ? null : decision.reason,
    p_note: decision.approve ? null : decision.note.trim() || null,
  });
  if (error) return failure(error, "review");
  return { ok: true, value: null };
}

export interface PublishedItem {
  setId: string;
  code: string;
  title: string;
  subject: LibrarySubject;
  grade: LibraryGrade;
  questionCount: number;
  creatorName: string | null;
  ownerEmail: string | null;
  hidden: boolean;
  plays: number;
  likes: number;
  openReports: number;
  publishedAt: string;
}

/** The function returns at most 500 rows per call; the library is read page by page. */
const PUBLISHED_PAGE = 500;

export async function libraryPublished(supabase: SupabaseClient): Promise<LibraryResult<PublishedItem[]>> {
  const data: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += PUBLISHED_PAGE) {
    const { data: batch, error } = await supabase.rpc("live_quiz_library_published", { p_limit: PUBLISHED_PAGE, p_offset: offset });
    if (error) return failure(error, "published");
    const rows = (Array.isArray(batch) ? batch : []) as Record<string, unknown>[];
    data.push(...rows);
    if (rows.length < PUBLISHED_PAGE || offset >= 20 * PUBLISHED_PAGE) break;
  }
  const items: PublishedItem[] = [];
  for (const row of data) {
    if (typeof row.set_id !== "string" || !isShareCode(row.code) || typeof row.title !== "string") continue;
    if (!isLibrarySubject(row.subject) || !isLibraryGrade(row.grade)) continue;
    items.push({
      setId: row.set_id,
      code: row.code,
      title: row.title,
      subject: row.subject,
      grade: row.grade,
      questionCount: toNumber(row.question_count),
      creatorName: typeof row.creator_name === "string" ? row.creator_name : null,
      ownerEmail: typeof row.owner_email === "string" ? row.owner_email : null,
      hidden: row.hidden === true,
      plays: toNumber(row.play_count),
      likes: toNumber(row.like_count),
      openReports: toNumber(row.open_reports),
      publishedAt: String(row.published_at ?? ""),
    });
  }
  return { ok: true, value: items };
}

export async function setLibraryHidden(supabase: SupabaseClient, setId: string, hidden: boolean): Promise<LibraryResult<null>> {
  const { error } = await supabase.rpc("live_quiz_library_set_hidden", { p_set_id: setId, p_hidden: hidden });
  if (error) return failure(error, "hide");
  return { ok: true, value: null };
}

export interface OpenReport {
  reportId: string;
  setId: string;
  code: string;
  title: string;
  reason: ReportReason;
  note: string | null;
  createdAt: string;
}

export async function libraryOpenReports(supabase: SupabaseClient): Promise<LibraryResult<OpenReport[]>> {
  const { data, error } = await supabase.rpc("live_quiz_library_open_reports");
  if (error) return failure(error, "reports");
  const items: OpenReport[] = [];
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    if (typeof row.report_id !== "string" || typeof row.set_id !== "string" || !isShareCode(row.code)) continue;
    if (!isReportReason(row.reason)) continue;
    items.push({
      reportId: row.report_id,
      setId: row.set_id,
      code: row.code,
      title: typeof row.title === "string" ? row.title : "",
      reason: row.reason,
      note: typeof row.note === "string" ? row.note : null,
      createdAt: String(row.created_at ?? ""),
    });
  }
  return { ok: true, value: items };
}

export async function resolveLibraryReport(supabase: SupabaseClient, reportId: string): Promise<LibraryResult<null>> {
  const { error } = await supabase.rpc("live_quiz_library_resolve_report", { p_report_id: reportId });
  if (error) return failure(error, "resolve report");
  return { ok: true, value: null };
}
