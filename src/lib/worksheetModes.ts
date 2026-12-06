import type { LiveQuestion } from "@/lib/liveQuiz";

/**
 * Kinds of printable worksheet made from one question set (ครูเลือก 5 ธ.ค. 2569).
 * A teacher ticks one or more; each ticked kind becomes its own part (ตอนที่ 1, 2, 3 …).
 * Everything here is pure and seeded by the set's own content, so the worksheet and its
 * answer key always agree and the server and the browser draw the same sheet.
 */
export type WorksheetMode = "choice" | "fill" | "write" | "match" | "truefalse";

export const WORKSHEET_MODES: readonly WorksheetMode[] = Object.freeze(["choice", "fill", "write", "match", "truefalse"]);

/** Why a kind cannot be made from a set; the toolbar says so instead of printing a broken sheet. */
export type WorksheetBlock = "same-questions" | "picture-answers" | "negative-answer" | "selection-question";

/** Matching is printed in groups of this size, so the lines stay easy to draw. */
export const MATCH_GROUP_SIZE = 5;

export function isWorksheetMode(value: unknown): value is WorksheetMode {
  return typeof value === "string" && (WORKSHEET_MODES as readonly string[]).includes(value);
}

/** The text of the correct choice, trimmed ("" when the answer is a picture only). */
export function answerText(question: LiveQuestion): string {
  return (question.choices[question.answer] ?? "").trim();
}

/** What tells one question apart on paper: its words, its emoji and its uploaded picture. */
function questionKey(question: LiveQuestion): string {
  return [question.text.trim(), question.pic ?? "", question.img ?? ""].join("\u0000");
}

/** A negative prompt can make the designated answer a deliberately wrong word or statement. */
const NEGATIVE_PROMPT = /ผิด|ไม่ถูกต้อง|ไม่ใช่|ไม่เหมาะ|ยกเว้น|\b(?:incorrect|wrong|false|not|except)\b/i;

/** A choice-selection stem loses its meaning when the choices are removed. */
const SELECTION_PROMPT = /(?:ข้อ|คำ|ตัวเลือก)\s*ใด|\b(?:which|choose|select|pick)\b/i;

/**
 * Whether a kind can be printed from these questions, and why not. Multiple choice always can.
 * A set is blocked as a whole when even one item would teach a wrong answer or lose the
 * choices needed to understand its question. This is deliberately conservative: a teacher
 * can keep using the original multiple-choice sheet for these sets.
 */
export function worksheetBlock(mode: WorksheetMode, questions: readonly LiveQuestion[]): WorksheetBlock | null {
  if (mode === "choice") return null;
  if (questions.some((question) => !answerText(question))) return "picture-answers";
  if (questions.some((question) => NEGATIVE_PROMPT.test(question.text))) return "negative-answer";
  if (mode === "fill" || mode === "match") {
    const keys = new Set(questions.map(questionKey));
    if (keys.size < questions.length) return "same-questions";
    if (questions.some((question) => SELECTION_PROMPT.test(question.text))) return "selection-question";
  }
  return null;
}

/** The kinds that can be printed, in the fixed order of WORKSHEET_MODES, and the default pick. */
export function availableModes(questions: readonly LiveQuestion[]): WorksheetMode[] {
  return WORKSHEET_MODES.filter((mode) => worksheetBlock(mode, questions) === null);
}

/** Keeps only printable, known kinds in the fixed order; falls back to multiple choice. */
export function normalizeModes(modes: readonly unknown[], questions: readonly LiveQuestion[]): WorksheetMode[] {
  const wanted = new Set(modes.filter(isWorksheetMode));
  const picked = availableModes(questions).filter((mode) => wanted.has(mode));
  return picked.length ? picked : ["choice"];
}

/* ---------- seeded randomness ---------- */

function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: small, fast, good enough to shuffle a worksheet. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** One seed per set and kind, from the set's own words (not the clock). */
export function worksheetSeed(title: string, questions: readonly LiveQuestion[], salt: string): number {
  return hashText([salt, title, ...questions.map((question) => `${questionKey(question)}|${question.choices.join("|")}|${question.answer}`)].join("\n"));
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/* ---------- fill-in: word bank ---------- */

export interface WordBank {
  words: string[];
  /** Some word is the answer to more than one question. */
  repeats: boolean;
}

export function wordBank(title: string, questions: readonly LiveQuestion[]): WordBank {
  const answers = questions.map(answerText);
  const unique = [...new Set(answers)];
  return {
    words: shuffled(unique, seededRandom(worksheetSeed(title, questions, "bank"))),
    repeats: unique.length < answers.length,
  };
}

/* ---------- trace & write ---------- */

/** Short answers fit three boxes in a row (trace + 2); longer ones get a line each. */
export const WRITE_INLINE_MAX = 12;
export const WRITE_REPEATS = 2;

/* ---------- matching ---------- */

export interface MatchGroup {
  /** Indexes into the question list, in the order printed on the left. */
  left: number[];
  /** The same indexes in the shuffled order printed on the right. */
  right: number[];
}

/**
 * Splits the questions into about-equal groups of at most MATCH_GROUP_SIZE where no answer
 * repeats inside a group (two "yellow" on the right would make two lines equally right), then
 * shuffles each group's right column so no answer sits beside its own question when possible.
 */
export function matchGroups(title: string, questions: readonly LiveQuestion[]): MatchGroup[] {
  const count = Math.max(1, Math.ceil(questions.length / MATCH_GROUP_SIZE));
  const groups: number[][] = Array.from({ length: count }, () => []);
  const frequency = new Map<string, number>();
  for (const question of questions) frequency.set(answerText(question), (frequency.get(answerText(question)) ?? 0) + 1);
  // Place repeated answers first so each copy can still find a group without it.
  const order = questions.map((_, index) => index).sort((a, b) => (frequency.get(answerText(questions[b])) ?? 0) - (frequency.get(answerText(questions[a])) ?? 0) || a - b);
  for (const index of order) {
    const answer = answerText(questions[index]);
    const open = groups
      .filter((group) => group.length < MATCH_GROUP_SIZE && group.every((other) => answerText(questions[other]) !== answer))
      .sort((a, b) => a.length - b.length);
    if (open[0]) open[0].push(index);
    else groups.push([index]);
  }
  const random = seededRandom(worksheetSeed(title, questions, "match"));
  return groups
    .filter((group) => group.length > 0)
    .map((group) => group.sort((a, b) => a - b))
    .sort((a, b) => a[0] - b[0])
    .map((left) => {
      let right = shuffled(left, random);
      for (let attempt = 0; attempt < 12 && left.length > 1 && right.some((value, position) => value === left[position]); attempt += 1) {
        right = shuffled(left, random);
      }
      if (left.length > 1 && right.some((value, position) => value === left[position])) {
        right = [...left.slice(1), left[0]];
      }
      return { left: left.slice(), right };
    });
}

/* ---------- true / false ---------- */

export interface TrueFalseItem {
  index: number;
  /** The answer printed beside the question. */
  shown: string;
  correct: boolean;
}

/**
 * About half the questions show their right answer and half show a wrong choice. Never all one
 * way when there are two or more questions with a wrong choice to show.
 */
export function trueFalseItems(title: string, questions: readonly LiveQuestion[]): TrueFalseItem[] {
  const random = seededRandom(worksheetSeed(title, questions, "truefalse"));
  const wrongOptions = questions.map((question) => {
    const right = answerText(question);
    return question.choices.map((choice) => choice.trim()).filter((choice, position) => position !== question.answer && choice && choice !== right);
  });
  const items = questions.map((question, index): TrueFalseItem => {
    const wrong = wrongOptions[index];
    const showRight = wrong.length === 0 || random() < 0.5;
    return showRight
      ? { index, shown: answerText(question), correct: true }
      : { index, shown: wrong[Math.floor(random() * wrong.length)], correct: false };
  });
  const flippable = items.filter((item) => wrongOptions[item.index].length > 0);
  if (flippable.length >= 2) {
    if (flippable.every((item) => item.correct)) {
      const item = flippable[flippable.length - 1];
      const wrong = wrongOptions[item.index];
      items[item.index] = { index: item.index, shown: wrong[0], correct: false };
    } else if (flippable.every((item) => !item.correct)) {
      const item = flippable[0];
      items[item.index] = { index: item.index, shown: answerText(questions[item.index]), correct: true };
    }
  }
  return items;
}

/** Points on the whole sheet: one per question in every part. */
export function worksheetTotal(modes: readonly WorksheetMode[], questions: readonly LiveQuestion[]): number {
  return modes.length * questions.length;
}

/** Letters for the right-hand column of a matching group (up to 10). */
export function matchLetter(position: number, lang: "th" | "en"): string {
  const letters = lang === "th" ? "กขคงจฉชซฌญ" : "ABCDEFGHIJ";
  return letters[position] ?? String(position + 1);
}
