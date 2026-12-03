import { shuffle } from "@/lib/liveQuizModes";

/**
 * Class lists for the classroom tools (สุ่มชื่อ แบ่งทีม). They live only in the teacher's
 * browser (localStorage); student names never go to the server.
 */
export interface ClassList {
  id: string;
  name: string;
  names: string[];
}

export const CLASS_LISTS_STORAGE_KEY = "kruaorry.classLists";

export const CLASS_LIMITS = Object.freeze({
  lists: 30,
  names: 200,
  nameMax: 60,
  listNameMax: 40,
  teamsMax: 30,
});

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * One student per line. Rows pasted from a spreadsheet keep their text cells (first and last
 * name) and drop number-only cells such as the register number (เลขที่).
 */
export function parseNames(text: string): string[] {
  const names: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split("\t").map(collapse).filter((cell) => cell && !/^[\d.\s]+$/.test(cell));
    const name = collapse(cells.join(" ")).slice(0, CLASS_LIMITS.nameMax);
    if (name) names.push(name);
  }
  return names;
}

export function namesToText(names: readonly string[]): string {
  return names.join("\n");
}

/** Keeps only well-formed lists from storage (anything else is ignored). */
export function cleanClassLists(value: unknown): ClassList[] {
  if (!Array.isArray(value)) return [];
  const lists: ClassList[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<ClassList>;
    if (typeof row.id !== "string" || !row.id || seen.has(row.id) || typeof row.name !== "string" || !Array.isArray(row.names)) continue;
    const names = row.names
      .filter((name): name is string => typeof name === "string")
      .map((name) => collapse(name).slice(0, CLASS_LIMITS.nameMax))
      .filter(Boolean)
      .slice(0, CLASS_LIMITS.names);
    seen.add(row.id);
    lists.push({ id: row.id, name: collapse(row.name).slice(0, CLASS_LIMITS.listNameMax) || "-", names });
    if (lists.length >= CLASS_LIMITS.lists) break;
  }
  return lists;
}

export type TeamSplit = "teams" | "size";

/** How many teams: a fixed number, or enough teams of about `value` people. */
export function teamCountFor(people: number, by: TeamSplit, value: number): number {
  if (people <= 0) return 0;
  const wanted = by === "teams" ? Math.round(value) : Math.ceil(people / Math.max(1, Math.round(value)));
  return Math.max(1, Math.min(wanted, people, CLASS_LIMITS.teamsMax));
}

/** Shuffles, then deals one at a time so team sizes differ by at most one. */
export function splitTeams<T>(items: readonly T[], teamCount: number, random: () => number = Math.random): T[][] {
  const count = Math.max(0, Math.min(Math.round(teamCount), items.length));
  if (count === 0) return [];
  const teams: T[][] = Array.from({ length: count }, () => []);
  shuffle(items, random).forEach((item, index) => teams[index % count].push(item));
  return teams;
}

/** Plain text of the teams, ready to paste into LINE or a document. */
export function teamsToText(teams: readonly (readonly string[])[], label: (n: number) => string): string {
  return teams.map((team, index) => `${label(index + 1)}: ${team.join(", ")}`).join("\n");
}
