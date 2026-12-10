import type { LiveQuestion } from "@/lib/liveQuiz";

/**
 * Ways to play one question set (สร้างครั้งเดียว เล่นได้หลายแบบ). "live" uses phones; the
 * others run on the teacher's screen only and store nothing.
 */
export type PlayMode = "live" | "wheel" | "cards" | "match" | "boxes";

export const PLAY_MODES: readonly PlayMode[] = Object.freeze(["live", "wheel", "cards", "match", "boxes"]);

export function isPlayMode(value: unknown): value is PlayMode {
  return typeof value === "string" && (PLAY_MODES as readonly string[]).includes(value);
}

/** Fisher-Yates; `random` is injectable so tests are repeatable. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export interface CardPair {
  /** Position in the set (stable id). */
  id: number;
  front: string;
  back: string;
  /** The question's picture, if it has one. */
  pic?: string;
  /** The question's uploaded picture (075), if it has one. */
  img?: string;
  /** The question's sound (076), if it has one. */
  snd?: string;
  /** Listening question: the front shows a speaker instead of the text. */
  listen?: true;
}

/** Question on the front, its correct answer on the back. */
export function cardPairs(questions: readonly LiveQuestion[]): CardPair[] {
  return questions
    .map((question, id): CardPair => ({
      id,
      front: question.text.trim(),
      back: (question.choices[question.answer] ?? "").trim(),
      ...(question.pic ? { pic: question.pic } : {}),
      ...(question.img ? { img: question.img } : {}),
      ...(question.snd ? { snd: question.snd } : {}),
      ...(question.snd && question.listen ? { listen: true as const } : {}),
    }))
    .filter((pair) => pair.front && pair.back);
}

const sameText = (a: string, b: string) => a.trim().toLocaleLowerCase("th") === b.trim().toLocaleLowerCase("th");

/**
 * Rounds for the match game: at most `size` pairs each, shuffled. Pairs whose question
 * repeats an earlier one are dropped (they could not be told apart). A last round of fewer
 * than 3 pairs joins the round before it.
 */
export function matchRounds(questions: readonly LiveQuestion[], size = 6, random: () => number = Math.random): CardPair[][] {
  const unique: CardPair[] = [];
  for (const pair of cardPairs(questions)) {
    if (!unique.some((kept) => sameText(kept.front, pair.front))) unique.push(pair);
  }
  const order = shuffle(unique, random);
  const rounds: CardPair[][] = [];
  for (let start = 0; start < order.length; start += size) rounds.push(order.slice(start, start + size));
  if (rounds.length > 1 && rounds[rounds.length - 1].length < 3) {
    const last = rounds.pop() as CardPair[];
    rounds[rounds.length - 1].push(...last);
  }
  return rounds;
}

/** A tapped answer is right when its text equals the pair's answer (two questions may share one). */
export function isMatch(pair: CardPair, answerText: string): boolean {
  return sameText(pair.back, answerText);
}

/** Where the wheel stops: `turns` full spins plus the angle that puts `slice` under the pointer at the top. */
export function wheelStopAngle(slice: number, sliceCount: number, previousAngle: number, turns = 5): number {
  const size = 360 / sliceCount;
  // Slice i is drawn from i*size to (i+1)*size, clockwise from the top. Its centre must end at 0°.
  const target = 360 - (slice * size + size / 2);
  const base = Math.ceil(previousAngle / 360) * 360;
  return base + turns * 360 + target;
}

/** Index into `remaining` chosen at random. */
export function pickIndex(remaining: number, random: () => number = Math.random): number {
  return Math.min(remaining - 1, Math.floor(random() * remaining));
}

export function clampTeams(count: number): number {
  return Math.min(6, Math.max(2, Math.round(count)));
}

/** Colour for a slice; the last slice never repeats the first one's colour next to it. */
export function sliceColor(slice: number, count: number, colours: number): number {
  const index = slice % colours;
  if (count > 1 && slice === count - 1 && index === 0) return Math.min(2, colours - 1);
  return index;
}

/** Size class for text shown on a card or tile: long passages get a smaller font so they fit a phone. */
export function textSize(text: string): "s" | "m" | "l" {
  const length = [...(text ?? "")].length;
  return length > 140 ? "l" : length > 60 ? "m" : "s";
}
