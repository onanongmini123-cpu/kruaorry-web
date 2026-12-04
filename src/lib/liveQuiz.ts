import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { isAvatarIndex, isLiveThemeId, type LiveThemeId } from "@/lib/liveQuizThemes";
import { isMediaPath, isSoundPath } from "@/lib/liveQuizMediaPath";

/**
 * Live quiz ("เกมแข่งสด"): a teacher shows questions on the classroom screen and
 * students answer from their phones. Everything here is pure so it can be tested
 * without a browser or a database. Wording is Thai or English (src/lib/liveQuizText.ts).
 *
 * Transport (see src/app/app/live and src/app/play): Supabase Realtime Broadcast.
 *   - ROOM topic  (host -> phones): the host sends one full `state` snapshot on every change.
 *   - INBOX topic (phones -> host): phones send `join` and `answer` over HTTP without
 *     subscribing, so one student's answer is delivered only to the host, not to the
 *     whole class (keeps the Realtime message count at about 4 per student per question).
 * Nothing per student is stored in the database; the host's browser keeps the scores.
 */

export const LIVE_QUIZ_LIMITS = Object.freeze({
  titleMax: 120,
  questionsMax: 100,
  textMax: 300,
  choiceMax: 120,
  choicesMin: 2,
  choicesMax: 4,
  secondsMin: 5,
  secondsMax: 120,
  nicknameMax: 16,
  /** A picture is one or two emoji (a few code units each). */
  picMax: 16,
});

export const TIME_OPTIONS: readonly number[] = Object.freeze([5, 10, 20, 30, 45, 60, 90, 120]);
export const DEFAULT_SECONDS = 20;
/** Used when the plan capability cannot be read (the server decides the real cap). */
export const FALLBACK_MAX_PLAYERS = 10;
export const LIVE_QUIZ_FEATURE_ID = "live_quiz.max_players";
export const LIVE_QUIZ_SETS_FEATURE_ID = "live_quiz.max_sets";

export interface LiveQuestion {
  text: string;
  choices: string[];
  /** Index into `choices` of the correct choice. */
  answer: number;
  seconds: number;
  /** Optional picture shown large above the question: an emoji from the picture library. */
  pic?: string;
  /** Optional uploaded picture (075): a `live-quiz-media` path; shown instead of `pic`. */
  img?: string;
  /** Optional uploaded picture per choice (075): same length as `choices`, null = none. */
  imgs?: (string | null)[];
  /** This question's `img` is the set's cover in the library (075). At most one per set. */
  cover?: true;
  /** Optional sound for the question (076): a `live-quiz-media` .mp3 path. */
  snd?: string;
  /** Optional sound per choice (076): same length as `choices`, null = none. */
  snds?: (string | null)[];
  /** Listening question (076): the question text is hidden from students; needs `snd`. */
  listen?: true;
}

const PICTURE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const NOT_PICTURE = /[\p{L}\p{N}<>&"'`=]/u;

/** One or two emoji, nothing else (no words, numbers or markup). */
export function isPicture(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text || text.length > LIVE_QUIZ_LIMITS.picMax) return false;
  const withoutKeycaps = text.replace(/[0-9#*]\uFE0F?\u20E3/gu, "\u2B50");
  if (!PICTURE.test(withoutKeycaps)) return false;
  return !NOT_PICTURE.test(withoutKeycaps) && graphemes(text).length <= 2;
}

export interface LiveQuizSet {
  id: string;
  title: string;
  questions: LiveQuestion[];
  updatedAt: string;
  /** Share link code when the owner has shared the set (migration 070). */
  shareCode?: string | null;
  /** Library subject and grade (migration 071); optional on a private set. */
  subject?: string | null;
  grade?: string | null;
}

/** A share link code: 12 lowercase hex characters. */
export function isShareCode(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{12}$/.test(value);
}

/** KruAorry palette for the answer cards; the letter (ก-ง / A-D) is the label, colour only helps. */
export const CHOICE_COLORS = Object.freeze([
  { color: "#6f50d9", soft: "#f1ecff" },
  { color: "#d64e80", soft: "#ffeef5" },
  { color: "#2f70d2", soft: "#eaf2ff" },
  { color: "#b7791f", soft: "#fff5e3" },
]);

// ---------------------------------------------------------------------------------------
// Editing and validation (mirrors public.live_quiz_questions_ok in migration 069)

export function blankQuestion(seconds = DEFAULT_SECONDS): LiveQuestion {
  return { text: "", choices: ["", "", "", ""], answer: 0, seconds };
}

function clampSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SECONDS;
  return Math.min(LIVE_QUIZ_LIMITS.secondsMax, Math.max(LIVE_QUIZ_LIMITS.secondsMin, Math.round(value)));
}

/**
 * Trims text, drops empty choices (keeping the correct one pointing at the same text)
 * and clamps the time. The result may still be invalid; check with questionProblem().
 */
export function cleanQuestion(question: LiveQuestion): LiveQuestion {
  const correctText = question.choices[question.answer]?.trim() ?? "";
  const kept: string[] = [];
  const keptImgs: (string | null)[] = [];
  const keptSnds: (string | null)[] = [];
  let answer = -1;
  question.choices.forEach((choice, index) => {
    const text = choice.trim();
    if (!text) return;
    if (index === question.answer) answer = kept.length;
    kept.push(text);
    const img = question.imgs?.[index];
    keptImgs.push(isMediaPath(img) ? img : null);
    const snd = question.snds?.[index];
    keptSnds.push(isSoundPath(snd) ? snd : null);
  });
  if (answer < 0 && correctText) answer = kept.indexOf(correctText);
  const cleaned: LiveQuestion = {
    text: question.text.trim(),
    choices: kept,
    answer,
    seconds: clampSeconds(question.seconds),
  };
  if (isMediaPath(question.img)) {
    cleaned.img = question.img;
    if (question.cover === true) cleaned.cover = true;
  } else if (isPicture(question.pic)) {
    cleaned.pic = question.pic.trim();
  }
  if (keptImgs.some((img) => img !== null)) cleaned.imgs = keptImgs;
  if (isSoundPath(question.snd)) {
    cleaned.snd = question.snd;
    if (question.listen === true) cleaned.listen = true;
  }
  if (keptSnds.some((snd) => snd !== null)) cleaned.snds = keptSnds;
  return cleaned;
}

/** A short message for the first thing wrong with a (cleaned) question, or null. */
export function questionProblem(question: LiveQuestion, lang: LiveLang = "th"): string | null {
  const t = liveText(lang);
  const { textMax, choiceMax, choicesMin, choicesMax, secondsMin, secondsMax } = LIVE_QUIZ_LIMITS;
  if (!question.text.trim()) return t.pNoText;
  if (Array.from(question.text.trim()).length > textMax) return t.pTextLong(textMax);
  const choices = question.choices.map((choice) => choice.trim()).filter(Boolean);
  if (choices.length < choicesMin) return t.pFewChoices;
  if (question.choices.length > choicesMax) return t.pManyChoices;
  if (choices.some((choice) => Array.from(choice).length > choiceMax)) return t.pChoiceLong(choiceMax);
  if (!Number.isInteger(question.answer) || question.answer < 0 || !question.choices[question.answer]?.trim()) {
    return t.pNoAnswer;
  }
  if (!Number.isInteger(question.seconds) || question.seconds < secondsMin || question.seconds > secondsMax) {
    return t.pSeconds(secondsMin, secondsMax);
  }
  return null;
}

/** First problem with a whole set, with the question number, or null. */
export function setProblem(title: string, questions: readonly LiveQuestion[], lang: LiveLang = "th"): string | null {
  const t = liveText(lang);
  if (!title.trim()) return t.pNoTitle;
  if (Array.from(title.trim()).length > LIVE_QUIZ_LIMITS.titleMax) return t.pTitleLong(LIVE_QUIZ_LIMITS.titleMax);
  if (questions.length === 0) return t.pNoQuestions;
  if (questions.length > LIVE_QUIZ_LIMITS.questionsMax) return t.pManyQuestions(LIVE_QUIZ_LIMITS.questionsMax);
  for (let index = 0; index < questions.length; index += 1) {
    const problem = questionProblem(cleanQuestion(questions[index]), lang);
    if (problem) return t.pInQuestion(index + 1, problem);
  }
  return null;
}

/** Reads a saved row's `questions` defensively (old or hand-edited rows never crash the page). */
export function questionsFromJson(value: unknown): LiveQuestion[] {
  if (!Array.isArray(value)) return [];
  const result: LiveQuestion[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.text !== "string" || !Array.isArray(row.choices)) continue;
    const choices = row.choices.filter((choice): choice is string => typeof choice === "string");
    const answer = typeof row.answer === "number" ? row.answer : 0;
    const seconds = typeof row.seconds === "number" ? row.seconds : DEFAULT_SECONDS;
    const question: LiveQuestion = { text: row.text, choices, answer, seconds };
    if (isMediaPath(row.img)) {
      question.img = row.img;
      if (row.cover === true && !result.some((earlier) => earlier.cover)) question.cover = true;
    } else if (isPicture(row.pic)) {
      question.pic = row.pic.trim();
    }
    if (Array.isArray(row.imgs)) {
      const saved = row.imgs as unknown[];
      const imgs = choices.map((_, index) => {
        const img = saved[index];
        return isMediaPath(img) ? img : null;
      });
      if (imgs.some((img) => img !== null)) question.imgs = imgs;
    }
    if (isSoundPath(row.snd)) {
      question.snd = row.snd;
      if (row.listen === true) question.listen = true;
    }
    if (Array.isArray(row.snds)) {
      const saved = row.snds as unknown[];
      const snds = choices.map((_, index) => {
        const snd = saved[index];
        return isSoundPath(snd) ? snd : null;
      });
      if (snds.some((snd) => snd !== null)) question.snds = snds;
    }
    result.push(question);
  }
  return result;
}

// ---------------------------------------------------------------------------------------
// Paste from Excel / Google Sheets
//
// Columns: คำถาม | ตัวเลือก 1 | ตัวเลือก 2 | ตัวเลือก 3 | ตัวเลือก 4 | เฉลย | เวลา (วินาที, ไม่ใส่ก็ได้)
// เฉลย may be 1-4, A-D, ก-ง, or the exact text of the correct choice.

export interface PasteResult {
  questions: LiveQuestion[];
  errors: { row: number; message: string }[];
}

/** Splits tab-separated text the way spreadsheets copy it (quoted cells may hold tabs/new lines). */
export function splitSpreadsheetRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/\r\n?/g, "\n");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === "\t") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows
    .map((cells) => (cells.length === 1 && cells[0].includes("|") ? cells[0].split("|") : cells))
    .map((cells) => cells.map((value) => value.trim()))
    .filter((cells) => cells.some(Boolean));
}

const ANSWER_LETTERS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, "ก": 0, "ข": 1, "ค": 2, "ง": 3 };

function answerIndex(raw: string, choices: readonly string[]): number {
  const value = raw.trim().replace(/[.)]$/, "");
  if (/^[1-4]$/.test(value)) return Number(value) - 1;
  const letter = ANSWER_LETTERS[value.toLowerCase()];
  if (letter !== undefined) return letter;
  const byText = choices.findIndex((choice) => choice.trim() && choice.trim().toLowerCase() === value.toLowerCase());
  return byText;
}

function looksLikeHeader(cells: readonly string[]): boolean {
  const first = cells[0]?.toLowerCase() ?? "";
  return first.includes("คำถาม") || first === "question" || first === "questions";
}

export function parsePastedQuestions(text: string, defaultSeconds = DEFAULT_SECONDS, lang: LiveLang = "th"): PasteResult {
  const t = liveText(lang);
  const questions: LiveQuestion[] = [];
  const errors: PasteResult["errors"] = [];
  const rows = splitSpreadsheetRows(text);
  rows.forEach((cells, index) => {
    const rowNumber = index + 1;
    if (index === 0 && looksLikeHeader(cells)) return;
    if (cells.length < 4) {
      errors.push({ row: rowNumber, message: t.pPasteShort });
      return;
    }
    // Without the time column the answer is last; with it, the answer is second to last.
    const last = cells[cells.length - 1];
    const lastNumber = /^\d{1,3}$/.test(last) ? Number(last) : Number.NaN;
    let hasTime = false;
    if (cells.length >= 5 && lastNumber >= LIVE_QUIZ_LIMITS.secondsMin && lastNumber <= LIVE_QUIZ_LIMITS.secondsMax) {
      const choicesIfTimed = cells.slice(1, -2);
      const index = answerIndex(cells[cells.length - 2], choicesIfTimed);
      hasTime = index >= 0 && index < choicesIfTimed.length && Boolean(choicesIfTimed[index]?.trim());
    }
    const answerCell = hasTime ? cells[cells.length - 2] : cells[cells.length - 1];
    const choiceCells = cells.slice(1, hasTime ? cells.length - 2 : cells.length - 1);
    if (choiceCells.length > LIVE_QUIZ_LIMITS.choicesMax) {
      errors.push({ row: rowNumber, message: t.pPasteManyChoices });
      return;
    }
    const answer = answerIndex(answerCell, choiceCells);
    if (answer < 0 || answer >= choiceCells.length || !choiceCells[answer]?.trim()) {
      errors.push({ row: rowNumber, message: t.pPasteAnswer(answerCell) });
      return;
    }
    const seconds = hasTime ? clampSeconds(Number(cells[cells.length - 1])) : clampSeconds(defaultSeconds);
    const question = cleanQuestion({ text: cells[0], choices: choiceCells, answer, seconds });
    const problem = questionProblem(question, lang);
    if (problem) {
      errors.push({ row: rowNumber, message: problem });
      return;
    }
    questions.push(question);
  });
  return { questions, errors };
}

// ---------------------------------------------------------------------------------------
// Players

export function isRoomPin(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{5}$/.test(value);
}

/** Keeps the PIN digits a phone keyboard produced ("123 456" -> "123456"). */
export function pinFromInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

function graphemes(text: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: "grapheme" }) => { segment(input: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Segmenter) return Array.from(new Segmenter("th", { granularity: "grapheme" }).segment(text), (part) => part.segment);
  return Array.from(text);
}

/** Display-safe nickname: no control characters or markup, single spaces, at most 16 characters. */
export function normalizeNickname(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return graphemes(cleaned).slice(0, LIVE_QUIZ_LIMITS.nicknameMax).join("").trim();
}

/** "บอส", taken {"บอส"} -> "บอส 2". */
export function uniqueNickname(name: string, taken: ReadonlySet<string>): string {
  const lower = new Set(Array.from(taken, (value) => value.toLocaleLowerCase("th")));
  if (!lower.has(name.toLocaleLowerCase("th"))) return name;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${graphemes(name).slice(0, LIVE_QUIZ_LIMITS.nicknameMax - String(suffix).length - 1).join("")} ${suffix}`;
    if (!lower.has(candidate.toLocaleLowerCase("th"))) return candidate;
  }
  return `${name} ${Date.now() % 1000}`;
}

/** A random id for a phone (secret `pid`) or its public `tag`. */
export function randomId(length = 16): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") crypto.getRandomValues(bytes);
  else for (let index = 0; index < length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

export function isPlayerId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]{8,32}$/.test(value);
}

// ---------------------------------------------------------------------------------------
// Scoring

/** Correct answers earn 500-1000 points: the faster, the more. Wrong or no answer earns 0. */
/** How the live quiz scores: right and fast (500–1,000) or right answers only (1,000 each). */
export type ScoringMode = "speed" | "accuracy";
export const SCORING_MODES: readonly ScoringMode[] = Object.freeze(["speed", "accuracy"]);
export const SCORING_STORAGE_KEY = "kruaorry.liveQuiz.scoring";

export function isScoringMode(value: unknown): value is ScoringMode {
  return value === "speed" || value === "accuracy";
}

export function answerPoints(correct: boolean, elapsedMs: number, limitMs: number, scoring: ScoringMode = "speed"): number {
  if (!correct) return 0;
  if (scoring === "accuracy") return 1000;
  const ratio = limitMs > 0 ? Math.min(1, Math.max(0, elapsedMs / limitMs)) : 1;
  return Math.round(1000 * (1 - ratio / 2));
}

export interface PlayerRecord {
  pid: string;
  tag: string;
  name: string;
  /** Index into AVATARS. */
  avatar: number;
  score: number;
  correctCount: number;
  /** Correct answers in a row. */
  streak: number;
  /** Rank before the last question was scored (0 = none yet). */
  previousRank: number;
  /** Per question: chosen index (or null) and points. */
  answers: ({ choice: number; points: number; ms: number } | null)[];
}

export interface RankedPlayer extends PlayerRecord {
  rank: number;
}

/** Highest score first; equal scores share a rank (1, 1, 3). */
export function rankPlayers(players: readonly PlayerRecord[]): RankedPlayer[] {
  const sorted = [...players].sort((a, b) =>
    b.score - a.score
    || b.correctCount - a.correctCount
    || a.name.localeCompare(b.name, "th"));
  let previous: PlayerRecord | null = null;
  let rank = 0;
  return sorted.map((player, index) => {
    if (!previous || previous.score !== player.score) rank = index + 1;
    previous = player;
    return { ...player, rank };
  });
}

export function choiceCounts(players: readonly PlayerRecord[], questionIndex: number, choiceCount: number): number[] {
  const counts = Array.from({ length: choiceCount }, () => 0);
  for (const player of players) {
    const answer = player.answers[questionIndex];
    if (answer && answer.choice >= 0 && answer.choice < choiceCount) counts[answer.choice] += 1;
  }
  return counts;
}

// ---------------------------------------------------------------------------------------
// Messages

export const roomTopic = (pin: string) => `live-quiz:${pin}`;
export const inboxTopic = (pin: string) => `live-quiz:${pin}:in`;

export type LivePhase = "lobby" | "question" | "reveal" | "end" | "closed";

/** [score, rank, points this question, 1 correct / 0 wrong / -1 no answer, streak, places moved up (negative = down)] */
export type ScoreLine = [number, number, number, 1 | 0 | -1, number, number];

/** Everything a phone needs, sent whole on every change so a reconnecting phone catches up. */
export interface HostSnapshot {
  v: 1;
  phase: LivePhase;
  /** The teacher's language; phones show their screens in it. */
  lang?: LiveLang;
  /** The teacher's theme; phones dress up to match. */
  theme?: LiveThemeId;
  /** How answers are scored (older hosts leave it out: right and fast). */
  scoring?: ScoringMode;
  title: string;
  total: number;
  max: number;
  /** [tag, nickname, avatar index] of every accepted player. */
  roster: [string, string, number][];
  /** Tags refused (room full or removed by the teacher). */
  refused: string[];
  question?: {
    i: number;
    text: string;
    choices: string[];
    seconds: number;
    remainingMs: number;
    pic?: string;
    img?: string;
    imgs?: (string | null)[];
    /** Sounds reach the phones only when the teacher chose "phones" (076). */
    snd?: string;
    snds?: (string | null)[];
    /** Listening question: phones hide the question text. */
    listen?: true;
  };
  reveal?: { i: number; answer: number; counts: number[] };
  scores?: Record<string, ScoreLine>;
  podium?: [string, number, number][];
}

export interface JoinMessage { pid: string; tag: string; name: string; avatar: number }
export interface AnswerMessage { pid: string; i: number; c: number }

export function readJoin(payload: unknown): JoinMessage | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Record<string, unknown>;
  const name = normalizeNickname(row.name);
  if (!isPlayerId(row.pid) || !isPlayerId(row.tag) || !name) return null;
  return { pid: row.pid, tag: row.tag, name, avatar: isAvatarIndex(row.a) ? row.a : 0 };
}

export function readAnswer(payload: unknown): AnswerMessage | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Record<string, unknown>;
  if (!isPlayerId(row.pid) || !Number.isInteger(row.i) || !Number.isInteger(row.c)) return null;
  const i = row.i as number;
  const c = row.c as number;
  if (i < 0 || i >= LIVE_QUIZ_LIMITS.questionsMax || c < 0 || c >= LIVE_QUIZ_LIMITS.choicesMax) return null;
  return { pid: row.pid, i, c };
}

export function readSnapshot(payload: unknown): HostSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Partial<HostSnapshot>;
  if (row.v !== 1 || typeof row.phase !== "string" || !Array.isArray(row.roster) || !Array.isArray(row.refused)) return null;
  if (!["lobby", "question", "reveal", "end", "closed"].includes(row.phase)) return null;
  if (row.lang !== undefined && row.lang !== "th" && row.lang !== "en") return null;
  if (row.theme !== undefined && !isLiveThemeId(row.theme)) return null;
  if (row.scoring !== undefined && !isScoringMode(row.scoring)) return null;
  if (row.question?.pic !== undefined && !isPicture(row.question.pic)) return null;
  if (row.question?.img !== undefined && !isMediaPath(row.question.img)) return null;
  if (row.question?.imgs !== undefined && (!Array.isArray(row.question.imgs) || row.question.imgs.some((img) => img !== null && !isMediaPath(img)))) return null;
  if (row.question?.snd !== undefined && !isSoundPath(row.question.snd)) return null;
  if (row.question?.snds !== undefined && (!Array.isArray(row.question.snds) || row.question.snds.some((snd) => snd !== null && !isSoundPath(snd)))) return null;
  if (row.question?.listen !== undefined && row.question.listen !== true) return null;
  return row as HostSnapshot;
}

// ---------------------------------------------------------------------------------------
// Results file

function csvCell(value: string | number): string {
  const text = String(value);
  // Spreadsheet formula injection guard: a nickname like "=HYPERLINK(...)" stays text.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** UTF-8 CSV (with BOM so Excel shows Thai) of every player's rank, score and answers. */
export function resultsCsv(
  title: string,
  questions: readonly LiveQuestion[],
  players: readonly PlayerRecord[],
  lang: LiveLang = "th",
): string {
  const t = liveText(lang);
  const header = [t.colRank, t.csvNickname, t.colScore, t.colCorrect, ...questions.map((_, index) => t.questionN(index + 1))];
  const lines = [[t.csvSet(title)], header];
  for (const player of rankPlayers(players)) {
    lines.push([
      String(player.rank),
      player.name,
      String(player.score),
      `${player.correctCount}/${questions.length}`,
      ...questions.map((question, index) => {
        const answer = player.answers[index];
        if (!answer) return t.csvNoAnswer;
        return `${answer.choice === question.answer ? "✓" : "✗"} ${question.choices[answer.choice] ?? ""}`.trim();
      }),
    ]);
  }
  return `﻿${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export const SAMPLE_SETS: Readonly<Record<LiveLang, { title: string; questions: LiveQuestion[] }>> = Object.freeze({
  th: {
    title: "ชุดตัวอย่าง: ทดลองเล่น",
    questions: [
      { text: "5 + 7 = ?", choices: ["11", "12", "13", "14"], answer: 1, seconds: 20 },
      { text: "\"cat\" แปลว่าอะไร", choices: ["หมา", "แมว", "นก", "ปลา"], answer: 1, seconds: 20 },
      { text: "ข้อใดเป็นสัตว์เลี้ยงลูกด้วยนม", choices: ["ไก่", "ปลาทอง", "ช้าง", "กบ"], answer: 2, seconds: 20 },
      { text: "ประเทศไทยมีกี่จังหวัด (รวมกรุงเทพฯ)", choices: ["75", "76", "77", "78"], answer: 2, seconds: 30 },
      { text: "Which one is a fruit?", choices: ["carrot", "banana", "potato"], answer: 1, seconds: 20 },
    ],
  },
  en: {
    title: "Sample set: try it out",
    questions: [
      { text: "5 + 7 = ?", choices: ["11", "12", "13", "14"], answer: 1, seconds: 20 },
      { text: "Which animal can fly?", choices: ["dog", "fish", "bird", "cat"], answer: 2, seconds: 20 },
      { text: "Which one is a fruit?", choices: ["carrot", "banana", "potato"], answer: 1, seconds: 20 },
      { text: "How many days are in a week?", choices: ["5", "6", "7", "8"], answer: 2, seconds: 20 },
      { text: "What is the capital of Thailand?", choices: ["Chiang Mai", "Bangkok", "Phuket"], answer: 1, seconds: 30 },
    ],
  },
});
