import { describe, expect, it } from "vitest";
import { CLASS_LIMITS, cleanClassLists, parseNames, splitTeams, teamCountFor, teamsToText } from "../classLists";
import { answerPoints, isScoringMode, readSnapshot } from "../liveQuiz";

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

describe("parseNames", () => {
  it("takes one name per line and skips blank lines", () => {
    expect(parseNames("  น้องมิว \n\nต้นกล้า\r\n  ใบเตย  ")).toEqual(["น้องมิว", "ต้นกล้า", "ใบเตย"]);
  });

  it("joins spreadsheet cells and drops the register number", () => {
    expect(parseNames("1\tด.ช.สมชาย\tใจดี\n2\tด.ญ.มะลิ\tรักเรียน\n3.\t\t")).toEqual(["ด.ช.สมชาย ใจดี", "ด.ญ.มะลิ รักเรียน"]);
  });

  it("cuts very long names", () => {
    expect(parseNames("ก".repeat(100))[0]).toHaveLength(CLASS_LIMITS.nameMax);
  });
});

describe("cleanClassLists", () => {
  it("keeps good lists and ignores broken or repeated ones", () => {
    const lists = cleanClassLists([
      { id: "a", name: " ป.3/1 ", names: ["Mia", " ", 7, "  Leo  "] },
      { id: "a", name: "again", names: [] },
      { id: "", name: "no id", names: [] },
      { id: "b", name: "x" },
      "nope",
    ]);
    expect(lists).toEqual([{ id: "a", name: "ป.3/1", names: ["Mia", "Leo"] }]);
  });

  it("returns nothing for values that are not lists", () => {
    expect(cleanClassLists(null)).toEqual([]);
    expect(cleanClassLists({ id: "a" })).toEqual([]);
  });
});

describe("teams", () => {
  it("counts teams by number or by size", () => {
    expect(teamCountFor(30, "teams", 4)).toBe(4);
    expect(teamCountFor(30, "size", 4)).toBe(8);
    expect(teamCountFor(30, "size", 2)).toBe(15);
    expect(teamCountFor(3, "teams", 6)).toBe(3);
    expect(teamCountFor(0, "teams", 4)).toBe(0);
    expect(teamCountFor(200, "size", 1)).toBe(CLASS_LIMITS.teamsMax);
  });

  it("deals everyone into teams whose sizes differ by at most one", () => {
    const names = Array.from({ length: 23 }, (_, index) => `n${index}`);
    const teams = splitTeams(names, 4, seeded(7));
    expect(teams).toHaveLength(4);
    expect(teams.flat().sort()).toEqual([...names].sort());
    const sizes = teams.map((team) => team.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it("never makes more teams than people", () => {
    expect(splitTeams(["a", "b"], 5)).toHaveLength(2);
    expect(splitTeams([], 3)).toEqual([]);
  });

  it("writes teams as plain text", () => {
    expect(teamsToText([["Mia", "Leo"], ["Ava"]], (n) => `Team ${n}`)).toBe("Team 1: Mia, Leo\nTeam 2: Ava");
  });
});

describe("scoring choice", () => {
  it("gives every right answer 1,000 when only accuracy counts", () => {
    expect(answerPoints(true, 19_000, 20_000, "accuracy")).toBe(1000);
    expect(answerPoints(false, 1_000, 20_000, "accuracy")).toBe(0);
    expect(answerPoints(true, 20_000, 20_000)).toBe(500);
  });

  it("checks the scoring value in room snapshots", () => {
    const base = { v: 1, phase: "lobby", title: "t", total: 1, max: 10, roster: [], refused: [] };
    expect(isScoringMode("accuracy")).toBe(true);
    expect(readSnapshot({ ...base, scoring: "accuracy" })?.scoring).toBe("accuracy");
    expect(readSnapshot({ ...base, scoring: "random" })).toBeNull();
    expect(readSnapshot(base)?.scoring).toBeUndefined();
  });
});
