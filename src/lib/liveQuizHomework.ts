import type { SupabaseClient } from "@supabase/supabase-js";
import { isPicture, normalizeNickname } from "@/lib/liveQuiz";
import { isMediaPath, isSoundPath } from "@/lib/liveQuizMediaPath";

/**
 * การบ้านออนไลน์ (migration 073): a teacher gives a question set as homework; students open
 * /hw/<7-digit code>, type a nickname (+ optional class number) and answer one question at a
 * time. Everything goes through security-definer functions; scores are computed in the database.
 */

export const HOMEWORK_DEFAULT_DAYS = 7;
export const HOMEWORK_MAX_DAYS = 60;
export const HOMEWORK_FREE_STUDENTS = 40;

export function isHomeworkCode(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{6}$/.test(value);
}

/** Digits a phone keyboard produced ("123 4567" -> "1234567"). */
export function homeworkCodeFromInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 7);
}

/** Nickname as the database keeps it: cleaned, at most 16 letters. */
export function homeworkNickname(raw: unknown): string {
  return normalizeNickname(raw);
}

/** Class number 1-99, or null for an empty / invalid box. */
export function classNumber(raw: unknown): number | null {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.replace(/\D/g, "") : "";
  if (!text) return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= 99 ? value : null;
}

export interface HomeworkQuestion {
  text: string;
  choices: string[];
  pic?: string;
  /** Uploaded pictures (075): question picture and one per choice (null = none). */
  img?: string;
  imgs?: (string | null)[];
  /** Uploaded sounds (076): question sound and one per choice (null = none). */
  snd?: string;
  snds?: (string | null)[];
  /** Listening question: hide the question text, the sound asks it. */
  listen?: true;
  /** Only present when the teacher shows answers (practice). */
  answer?: number;
}

export interface HomeworkInfo {
  code: string;
  title: string;
  teacherName: string | null;
  dueAt: string;
  isOpen: boolean;
  questionCount: number;
  showAnswers: boolean;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  questions: HomeworkQuestion[];
}

export interface HomeworkSubmitResult {
  score: number;
  total: number;
  first: boolean;
  /** Per question (original order), when answers are shown. */
  right: boolean[] | null;
  correct: number[] | null;
}

export interface HomeworkAttempt {
  id: string;
  nickname: string;
  studentNo: number | null;
  answers: (number | null)[];
  /** Seconds spent on each question (original order); null when not recorded. */
  times: (number | null)[] | null;
  score: number;
  total: number;
  replays: number;
  submittedAt: string;
}

export interface HomeworkResults {
  code: string;
  title: string;
  teacherName: string | null;
  dueAt: string;
  closedAt: string | null;
  isOpen: boolean;
  maxStudents: number;
  showAnswers: boolean;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  createdAt: string;
  questions: (HomeworkQuestion & { answer: number })[];
  attempts: HomeworkAttempt[];
}

export interface HomeworkSummary {
  code: string;
  title: string;
  dueAt: string;
  closedAt: string | null;
  isOpen: boolean;
  students: number;
  maxStudents: number;
  questionCount: number;
  showAnswers: boolean;
  setId: string | null;
  libraryCode: string | null;
  createdAt: string;
}

export type HomeworkFailureCode = "missing" | "signin" | "limit" | "full" | "closed" | "notfound" | "invalid" | "failed";
export type HomeworkResult<T> = { ok: true; value: T } | { ok: false; code: HomeworkFailureCode };

interface DbError {
  code?: string;
  message?: string;
}

export function homeworkFailure(error: DbError | null, what: string): { ok: false; code: HomeworkFailureCode } {
  if (error) console.error(`homework: ${what} failed`, error.code ?? "", error.message ?? "");
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code === "42P01" || code === "PGRST202" || code === "PGRST205" || code === "42883") return { ok: false, code: "missing" };
  if (code === "54000") return { ok: false, code: /full/i.test(message) ? "full" : "limit" };
  if (code === "55000") return { ok: false, code: "closed" };
  if (code === "P0002") return { ok: false, code: "notfound" };
  if (code === "22023") return { ok: false, code: "invalid" };
  if (code === "42501") return { ok: false, code: "signin" };
  return { ok: false, code: "failed" };
}

const toCount = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
};
const toText = (value: unknown) => (typeof value === "string" ? value : "");
const toName = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function homeworkQuestionsFromJson(value: unknown, withAnswers: boolean): HomeworkQuestion[] {
  if (!Array.isArray(value)) return [];
  const result: HomeworkQuestion[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.text !== "string" || !Array.isArray(row.choices)) continue;
    const choices = row.choices.filter((choice): choice is string => typeof choice === "string");
    if (choices.length < 2) continue;
    const question: HomeworkQuestion = { text: row.text, choices };
    if (isMediaPath(row.img)) question.img = row.img;
    else if (isPicture(row.pic)) question.pic = row.pic.trim();
    if (Array.isArray(row.imgs)) {
      const saved = row.imgs as unknown[];
      const imgs = choices.map((_, index) => (isMediaPath(saved[index]) ? (saved[index] as string) : null));
      if (imgs.some((img) => img !== null)) question.imgs = imgs;
    }
    if (isSoundPath(row.snd)) {
      question.snd = row.snd;
      if (row.listen === true) question.listen = true;
    }
    if (Array.isArray(row.snds)) {
      const saved = row.snds as unknown[];
      const snds = choices.map((_, index) => (isSoundPath(saved[index]) ? (saved[index] as string) : null));
      if (snds.some((snd) => snd !== null)) question.snds = snds;
    }
    if (withAnswers && typeof row.answer === "number" && Number.isInteger(row.answer) && row.answer >= 0 && row.answer < choices.length) {
      question.answer = row.answer;
    }
    result.push(question);
  }
  return result;
}

export function toHomeworkInfo(raw: unknown): HomeworkInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!isHomeworkCode(row.code) || typeof row.title !== "string") return null;
  const showAnswers = row.show_answers !== false;
  const isOpen = row.is_open === true;
  const questions = homeworkQuestionsFromJson(row.questions, showAnswers);
  if (isOpen && questions.length === 0) return null;
  return {
    code: row.code,
    title: row.title,
    teacherName: toName(row.teacher_name),
    dueAt: toText(row.due_at),
    isOpen,
    questionCount: toCount(row.question_count),
    showAnswers,
    shuffleQuestions: row.shuffle_questions !== false,
    shuffleChoices: row.shuffle_choices !== false,
    questions,
  };
}

function booleans(value: unknown): boolean[] | null {
  return Array.isArray(value) ? value.map((item) => item === true) : null;
}
function numbers(value: unknown): number[] | null {
  return Array.isArray(value) ? value.map((item) => (typeof item === "number" ? item : -1)) : null;
}

export function toAttempt(raw: unknown): HomeworkAttempt | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.nickname !== "string") return null;
  return {
    id: row.id,
    nickname: row.nickname,
    studentNo: typeof row.student_no === "number" ? row.student_no : null,
    answers: Array.isArray(row.answers) ? row.answers.map((item) => (typeof item === "number" ? item : null)) : [],
    times: Array.isArray(row.times) ? row.times.map((item) => (typeof item === "number" && item >= 0 ? item : null)) : null,
    score: toCount(row.score),
    total: toCount(row.total),
    replays: toCount(row.replays),
    submittedAt: toText(row.submitted_at),
  };
}

export function toHomeworkResults(raw: unknown): HomeworkResults | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!isHomeworkCode(row.code) || typeof row.title !== "string") return null;
  const questions = homeworkQuestionsFromJson(row.questions, true).map((question) => ({ ...question, answer: question.answer ?? 0 }));
  return {
    code: row.code,
    title: row.title,
    teacherName: toName(row.teacher_name),
    dueAt: toText(row.due_at),
    closedAt: typeof row.closed_at === "string" ? row.closed_at : null,
    isOpen: row.is_open === true,
    maxStudents: toCount(row.max_students),
    showAnswers: row.show_answers !== false,
    shuffleQuestions: row.shuffle_questions !== false,
    shuffleChoices: row.shuffle_choices !== false,
    createdAt: toText(row.created_at),
    questions,
    attempts: (Array.isArray(row.attempts) ? row.attempts : []).map(toAttempt).filter((item): item is HomeworkAttempt => item !== null),
  };
}

export function toHomeworkSummary(raw: unknown): HomeworkSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!isHomeworkCode(row.code) || typeof row.title !== "string") return null;
  return {
    code: row.code,
    title: row.title,
    dueAt: toText(row.due_at),
    closedAt: typeof row.closed_at === "string" ? row.closed_at : null,
    isOpen: row.is_open === true,
    students: toCount(row.students),
    maxStudents: toCount(row.max_students),
    questionCount: toCount(row.question_count),
    showAnswers: row.show_answers !== false,
    setId: typeof row.set_id === "string" ? row.set_id : null,
    libraryCode: typeof row.library_code === "string" ? row.library_code : null,
    createdAt: toText(row.created_at),
  };
}

// ---------------------------------------------------------------------------------------
// Database calls

export async function openHomework(supabase: SupabaseClient, code: string): Promise<HomeworkResult<HomeworkInfo | null>> {
  if (!isHomeworkCode(code)) return { ok: true, value: null };
  const { data, error } = await supabase.rpc("live_quiz_homework_open", { p_code: code });
  if (error) return homeworkFailure(error, "open");
  return { ok: true, value: toHomeworkInfo(data) };
}

export async function submitHomework(
  supabase: SupabaseClient,
  input: { code: string; nickname: string; studentNo: number | null; answers: (number | null)[]; times?: (number | null)[] },
): Promise<HomeworkResult<HomeworkSubmitResult>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_submit", {
    p_code: input.code,
    p_nickname: input.nickname,
    p_student_no: input.studentNo,
    p_answers: input.answers,
    ...(input.times ? { p_times: input.times } : {}),
  });
  if (error) return homeworkFailure(error, "send");
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    value: { score: toCount(row.score), total: toCount(row.total), first: row.first !== false, right: booleans(row.right), correct: numbers(row.correct) },
  };
}

export interface HomeworkSettings {
  teacherName: string;
  dueAt: string;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  showAnswers: boolean;
}

export async function createHomework(
  supabase: SupabaseClient,
  source: { setId: string } | { libraryCode: string },
  settings: HomeworkSettings,
): Promise<HomeworkResult<string>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_create", {
    p_set_id: "setId" in source ? source.setId : null,
    p_library_code: "libraryCode" in source ? source.libraryCode : null,
    p_teacher_name: settings.teacherName.trim() || null,
    p_due_at: settings.dueAt,
    p_shuffle_questions: settings.shuffleQuestions,
    p_shuffle_choices: settings.shuffleChoices,
    p_show_answers: settings.showAnswers,
  });
  if (error) return homeworkFailure(error, "create");
  return isHomeworkCode(data) ? { ok: true, value: data } : { ok: false, code: "failed" };
}

export async function myHomework(supabase: SupabaseClient): Promise<HomeworkResult<HomeworkSummary[]>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_mine");
  if (error) return homeworkFailure(error, "list");
  const rows = Array.isArray(data) ? data : [];
  return { ok: true, value: rows.map(toHomeworkSummary).filter((item): item is HomeworkSummary => item !== null) };
}

export async function homeworkResults(supabase: SupabaseClient, code: string): Promise<HomeworkResult<HomeworkResults | null>> {
  if (!isHomeworkCode(code)) return { ok: true, value: null };
  const { data, error } = await supabase.rpc("live_quiz_homework_results", { p_code: code });
  if (error) return homeworkFailure(error, "results");
  return { ok: true, value: toHomeworkResults(data) };
}

export async function updateHomework(
  supabase: SupabaseClient,
  code: string,
  change: { dueAt?: string | null; closed?: boolean | null },
): Promise<HomeworkResult<boolean>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_update", {
    p_code: code,
    p_due_at: change.dueAt ?? null,
    p_closed: change.closed ?? null,
  });
  if (error) return homeworkFailure(error, "update");
  return { ok: true, value: data === true };
}

export async function deleteHomework(supabase: SupabaseClient, code: string): Promise<HomeworkResult<boolean>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_delete", { p_code: code });
  if (error) return homeworkFailure(error, "delete");
  return { ok: true, value: data === true };
}

export async function removeHomeworkAttempt(supabase: SupabaseClient, attemptId: string): Promise<HomeworkResult<boolean>> {
  const { data, error } = await supabase.rpc("live_quiz_homework_remove_attempt", { p_attempt_id: attemptId });
  if (error) return homeworkFailure(error, "remove");
  return { ok: true, value: data === true };
}

// ---------------------------------------------------------------------------------------
// Shuffling (in the browser; answers always go back in the original order)

/** Small deterministic random numbers from a seed (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledOrder(count: number, random: () => number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

export interface PlayStep {
  /** Index of the question in the homework (original order). */
  question: number;
  /** choiceOrder[shown position] = original choice index. */
  choiceOrder: number[];
}

/** The order a student sees questions and choices in, fixed for one seed. */
export function playPlan(info: Pick<HomeworkInfo, "questions" | "shuffleQuestions" | "shuffleChoices">, seed: number): PlayStep[] {
  const random = seededRandom(seed);
  const questionOrder = info.shuffleQuestions ? shuffledOrder(info.questions.length, random) : info.questions.map((_, index) => index);
  return questionOrder.map((question) => {
    const count = info.questions[question].choices.length;
    return { question, choiceOrder: info.shuffleChoices ? shuffledOrder(count, random) : Array.from({ length: count }, (_, index) => index) };
  });
}

// ---------------------------------------------------------------------------------------
// Teacher report helpers

/** Kahoot-style "needs help": got fewer than half right. */
export function needsHelp(attempt: Pick<HomeworkAttempt, "score" | "total">): boolean {
  return attempt.total > 0 && attempt.score * 2 < attempt.total;
}

/** Total seconds the student spent answering, or null when no time was recorded. */
export function attemptSeconds(attempt: Pick<HomeworkAttempt, "times">): number | null {
  if (!attempt.times) return null;
  const known = attempt.times.filter((item): item is number => item !== null);
  return known.length > 0 ? known.reduce((sum, item) => sum + item, 0) : null;
}

export interface QuestionStat {
  right: number;
  answered: number;
  percent: number;
  /** How many students chose each choice (original choice order). */
  picks: number[];
  /** Average seconds on this question, or null when no time was recorded. */
  avgSeconds: number | null;
}

/** How many students got each question right, what they chose and how long it took (original order). */
export function questionStats(results: Pick<HomeworkResults, "questions" | "attempts">): QuestionStat[] {
  return results.questions.map((question, index) => {
    let right = 0;
    let answered = 0;
    let seconds = 0;
    let timed = 0;
    const picks = question.choices.map(() => 0);
    for (const attempt of results.attempts) {
      const time = attempt.times?.[index];
      if (typeof time === "number") {
        seconds += time;
        timed += 1;
      }
      const pick = attempt.answers[index];
      if (pick === null || pick === undefined) continue;
      answered += 1;
      if (pick >= 0 && pick < picks.length) picks[pick] += 1;
      if (pick === question.answer) right += 1;
    }
    const total = results.attempts.length;
    return {
      right,
      answered,
      percent: total > 0 ? Math.round((right / total) * 100) : 0,
      picks,
      avgSeconds: timed > 0 ? Math.round(seconds / timed) : null,
    };
  });
}

export type QuestionOrder = "number" | "hardest";

/** Question indexes in order: as written, or the fewest right first (ties keep their order). */
export function questionOrder(stats: readonly QuestionStat[], order: QuestionOrder): number[] {
  const indexes = stats.map((_, index) => index);
  if (order === "number") return indexes;
  return indexes.sort((a, b) => stats[a].percent - stats[b].percent || a - b);
}

export type AttemptSort = "number" | "name" | "score" | "time" | "spent";

export function sortAttempts(attempts: readonly HomeworkAttempt[], sort: AttemptSort): HomeworkAttempt[] {
  const byName = (a: HomeworkAttempt, b: HomeworkAttempt) => a.nickname.localeCompare(b.nickname, "th");
  return [...attempts].sort((a, b) => {
    if (sort === "score") return b.score - a.score || byName(a, b);
    if (sort === "time") return a.submittedAt.localeCompare(b.submittedAt);
    if (sort === "spent") return (attemptSeconds(a) ?? Infinity) - (attemptSeconds(b) ?? Infinity) || byName(a, b);
    if (sort === "name") return byName(a, b) || (a.studentNo ?? 999) - (b.studentNo ?? 999);
    return (a.studentNo ?? 999) - (b.studentNo ?? 999) || byName(a, b);
  });
}

/** 75 → "1:15" (minutes:seconds). */
export function clockTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  // Leading = + - @ would run as a formula in Excel; keep them as text.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A CSV (UTF-8 with BOM so Excel shows Thai) of every student, one column per question. */
export function homeworkCsv(results: HomeworkResults, labels: { number: string; nickname: string; score: string; spent: string; time: string; replays: string }, formatTime: (iso: string) => string): string {
  const header = [labels.number, labels.nickname, labels.score, labels.spent, labels.time, labels.replays, ...results.questions.map((_, index) => `${index + 1}`)];
  const lines = [header.map(csvCell).join(",")];
  for (const attempt of sortAttempts(results.attempts, "number")) {
    const marks = results.questions.map((question, index) => {
      const pick = attempt.answers[index];
      if (pick === null || pick === undefined) return "";
      return pick === question.answer ? "1" : "0";
    });
    const spent = attemptSeconds(attempt);
    lines.push([attempt.studentNo, attempt.nickname, `${attempt.score}/${attempt.total}`, spent === null ? null : clockTime(spent), formatTime(attempt.submittedAt), attempt.replays, ...marks].map(csvCell).join(","));
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Default due date: the end of the day 7 days from now (local time). */
export function defaultDueDate(now = new Date()): Date {
  const due = new Date(now.getTime() + HOMEWORK_DEFAULT_DAYS * 864e5);
  due.setHours(23, 59, 0, 0);
  return due;
}

/** "YYYY-MM-DD" for a date input, in local time. */
export function dateInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The end of the chosen day (23:59 local) from a date input, or null when outside 0-60 days. */
export function dueFromDateInput(value: string, now = new Date()): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const due = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 0, 0);
  if (Number.isNaN(due.getTime())) return null;
  if (due.getTime() < now.getTime() + 10 * 60_000) return null;
  if (due.getTime() > now.getTime() + HOMEWORK_MAX_DAYS * 864e5) return null;
  return due;
}
