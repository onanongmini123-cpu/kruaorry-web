import type { LiveQuestion } from "@/lib/liveQuiz";
import { shuffle } from "@/lib/liveQuizModes";

/*
 * บันไดดาว — teams climb a 10-step star ladder on the teacher's screen (ครูเลือก 6 ธ.ค. 2569).
 * Every team answers the same question at once by holding up ก/ข/ค/ง; the teacher records each
 * team's card on one device, then reveals. Right = up one step. Wrong or no card = back to the
 * last safe step (step 5) or to the start. Four lifelines, each once per team.
 * Pure game rules live here so they can be tested; the screen is LadderMode.tsx.
 */

export const LADDER_STARS: readonly number[] = Object.freeze([100, 200, 300, 500, 1000, 1500, 2500, 4000, 6000, 10000]);
export const LADDER_TOP = LADDER_STARS.length;
export const SAFE_STEP = 5;
export const MAIN_ROUNDS = 10;
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;
export const EXTRA_SECONDS = 30;
/** A recorded "no card shown" answer; counts as wrong. */
export const NO_ANSWER = -1;

export type Lifeline = "cut" | "ask" | "time" | "swap";
export const LIFELINES: readonly Lifeline[] = Object.freeze(["cut", "ask", "time", "swap"]);
/** Lifelines that show something about the main question to the whole room. */
export const INFO_LIFELINES: readonly Lifeline[] = Object.freeze(["cut", "ask"]);

export interface LadderTeam {
  name: string;
  /** 0 = start, 1..10 = steps climbed. */
  step: number;
  used: Lifeline[];
}

export function newTeams(names: readonly string[]): LadderTeam[] {
  return names.map((name) => ({ name, step: 0, used: [] }));
}

export function starsAt(step: number): number {
  return step <= 0 ? 0 : LADDER_STARS[Math.min(step, LADDER_TOP) - 1];
}

/** Where a team stands after one answer. */
export function stepAfter(step: number, correct: boolean): number {
  if (correct) return Math.min(step + 1, LADDER_TOP);
  return step >= SAFE_STEP ? SAFE_STEP : 0;
}

/** Main questions are the set's first ten; the rest of the set, then borrowed questions, are spares. */
export function splitQuestions(
  questions: readonly LiveQuestion[],
  borrowed: readonly LiveQuestion[] = [],
): { main: LiveQuestion[]; spares: LiveQuestion[] } {
  const usable = questions.filter(isPlayable);
  const main = usable.slice(0, MAIN_ROUNDS);
  const seen = new Set(main.map(questionKey));
  const spares: LiveQuestion[] = [];
  for (const question of [...usable.slice(MAIN_ROUNDS), ...borrowed]) {
    if (!isPlayable(question)) continue;
    const key = questionKey(question);
    if (seen.has(key)) continue;
    seen.add(key);
    spares.push(question);
  }
  return { main, spares };
}

function isPlayable(question: LiveQuestion): boolean {
  return Boolean(question.text?.trim()) && question.choices.length >= 2 && question.answer >= 0 && question.answer < question.choices.length;
}

function questionKey(question: LiveQuestion): string {
  return question.text.trim().toLocaleLowerCase("th").replace(/\s+/g, " ");
}

export type RequestProblem = "used" | "infoTaken" | "noSpare" | "tooFewChoices";

/**
 * Can `team` ask for `lifeline` this round? One lifeline per team per round. Only one team per
 * round may use a lifeline that shows the main question's answers (✂️ / 🙋), so it cannot help a
 * second team. 🔄 needs a spare question left for every team that asked for one.
 */
export function requestProblem(
  teams: readonly LadderTeam[],
  requests: Readonly<Record<number, Lifeline>>,
  team: number,
  lifeline: Lifeline,
  sparesLeft: number,
  choiceCount: number,
): RequestProblem | null {
  if (teams[team]?.used.includes(lifeline)) return "used";
  const others = Object.entries(requests).filter(([index]) => Number(index) !== team).map(([, value]) => value);
  if (INFO_LIFELINES.includes(lifeline) && others.some((value) => INFO_LIFELINES.includes(value))) return "infoTaken";
  if (lifeline === "swap" && others.filter((value) => value === "swap").length >= sparesLeft) return "noSpare";
  if (lifeline === "cut" && choiceCount <= 2) return "tooFewChoices";
  return null;
}

export type RecordGroup = "plain" | "time" | "swap" | "info";

/**
 * The order answers are recorded in, so no lifeline helps a team that has not yet locked its card:
 * teams without a lifeline → teams with +30 s → teams with a new question (one at a time) →
 * the one team that cut choices or asked the class. Empty groups are left out.
 */
export function recordOrder(teamCount: number, requests: Readonly<Record<number, Lifeline>>): { group: RecordGroup; teams: number[] }[] {
  const all = Array.from({ length: teamCount }, (_, index) => index);
  const by = (lifeline: Lifeline) => all.filter((team) => requests[team] === lifeline);
  const groups: { group: RecordGroup; teams: number[] }[] = [
    { group: "plain", teams: all.filter((team) => requests[team] === undefined) },
    { group: "time", teams: by("time") },
    ...by("swap").map((team) => ({ group: "swap" as const, teams: [team] })),
    { group: "info", teams: all.filter((team) => requests[team] === "cut" || requests[team] === "ask") },
  ];
  return groups.filter((item) => item.teams.length > 0);
}

/** ✂️: the choices that stay — the right one and one wrong one picked at random. */
export function cutKeep(answer: number, choiceCount: number, random: () => number = Math.random): number[] {
  const wrong = Array.from({ length: choiceCount }, (_, index) => index).filter((index) => index !== answer);
  const keep = shuffle(wrong, random)[0];
  return [answer, keep].sort((a, b) => a - b);
}

export interface TeamResult {
  team: number;
  from: number;
  to: number;
  correct: boolean;
}

/** Moves every team after the reveal. `correct[team]` is the right choice of the question that team answered. */
export function applyRound(
  teams: readonly LadderTeam[],
  answers: readonly (number | undefined)[],
  correct: readonly number[],
): { teams: LadderTeam[]; results: TeamResult[] } {
  const results = teams.map((team, index): TeamResult => {
    const right = answers[index] !== undefined && answers[index] !== NO_ANSWER && answers[index] === correct[index];
    return { team: index, from: team.step, to: stepAfter(team.step, right), correct: right };
  });
  return { teams: teams.map((team, index) => ({ ...team, step: results[index].to })), results };
}

/** Teams on the highest step. */
export function leaders(teams: readonly LadderTeam[]): number[] {
  const top = Math.max(...teams.map((team) => team.step));
  return teams.map((team, index) => (team.step === top ? index : -1)).filter((index) => index >= 0);
}

/** Tie-break: teams that answered right stay in; if nobody did, everyone stays for the next spare. */
export function tieBreakSurvivors(contenders: readonly number[], answers: readonly (number | undefined)[], correct: number): number[] {
  const right = contenders.filter((team) => answers[team] === correct);
  return right.length > 0 ? right : [...contenders];
}

/** Teams ordered for the end screen: highest step first; ties keep team order. */
export function finalRanking(teams: readonly LadderTeam[]): number[] {
  return teams.map((_, index) => index).sort((a, b) => teams[b].step - teams[a].step || a - b);
}

/** Count of each choice in a show of hands (🙋), as whole percentages that add up to 100 (or all 0). */
export function pollPercents(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total === 0) return counts.map(() => 0);
  const raw = counts.map((value) => (Math.max(0, value) / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (const item of order) {
    if (left <= 0) break;
    floors[item.index] += 1;
    left -= 1;
  }
  return floors;
}

/**
 * Pick borrowed spare questions from other library sets: sets whose title starts the same way
 * (e.g. "ติว O-NET ป.6 คณิต") first, then the rest, at most `limit` questions in total.
 */
export function pickBorrowed(
  ownTitle: string,
  sets: readonly { title: string; questions: readonly LiveQuestion[] }[],
  limit = 12,
): LiveQuestion[] {
  const prefix = (title: string) => title.split(/[:：]/)[0].trim().toLocaleLowerCase("th");
  const own = prefix(ownTitle);
  const ordered = [...sets].sort((a, b) => Number(prefix(b.title) === own) - Number(prefix(a.title) === own));
  const picked: LiveQuestion[] = [];
  for (const set of ordered) {
    for (const question of set.questions) {
      if (picked.length >= limit) return picked;
      if (isPlayable(question)) picked.push(question);
    }
  }
  return picked;
}
