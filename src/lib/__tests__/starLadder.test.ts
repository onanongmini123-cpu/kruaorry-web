import { describe, expect, it } from "vitest";
import type { LiveQuestion } from "@/lib/liveQuiz";
import {
  LADDER_TOP,
  NO_ANSWER,
  applyRound,
  cutKeep,
  finalRanking,
  leaders,
  newTeams,
  pickBorrowed,
  pollPercents,
  recordOrder,
  requestProblem,
  splitQuestions,
  starsAt,
  stepAfter,
  tieBreakSurvivors,
} from "@/lib/starLadder";

const q = (text: string, answer = 0, choices = ["a", "b", "c", "d"]): LiveQuestion => ({ text, choices, answer, seconds: 30 });

describe("บันไดดาว ladder", () => {
  it("has ten steps from 100 to 10,000 stars", () => {
    expect(starsAt(0)).toBe(0);
    expect(starsAt(1)).toBe(100);
    expect(starsAt(5)).toBe(1000);
    expect(starsAt(LADDER_TOP)).toBe(10000);
  });

  it("right = up one step, capped at the top", () => {
    expect(stepAfter(0, true)).toBe(1);
    expect(stepAfter(9, true)).toBe(10);
    expect(stepAfter(10, true)).toBe(10);
  });

  it("wrong = back to the safe step 5, or to the start below it", () => {
    expect(stepAfter(4, false)).toBe(0);
    expect(stepAfter(5, false)).toBe(5);
    expect(stepAfter(8, false)).toBe(5);
    expect(stepAfter(0, false)).toBe(0);
  });
});

describe("questions", () => {
  it("uses the first ten as main rounds and the rest plus borrowed ones as spares, without repeats", () => {
    const own = Array.from({ length: 12 }, (_, index) => q(`ข้อ ${index + 1}`));
    const borrowed = [q("ข้อ 3"), q("อื่น 1"), q("อื่น  1"), q("อื่น 2")];
    const { main, spares } = splitQuestions(own, borrowed);
    expect(main.map((item) => item.text)).toEqual(own.slice(0, 10).map((item) => item.text));
    expect(spares.map((item) => item.text)).toEqual(["ข้อ 11", "ข้อ 12", "อื่น 1", "อื่น 2"]);
  });

  it("plays fewer rounds when the set is short", () => {
    const { main, spares } = splitQuestions([q("1"), q("2"), q("3")]);
    expect(main).toHaveLength(3);
    expect(spares).toHaveLength(0);
  });

  it("borrows from sets with the same title start first", () => {
    const picked = pickBorrowed("ติว O-NET ป.6 คณิต: เศษส่วน", [
      { title: "ติว O-NET ป.6 ไทย: คำ", questions: [q("ไทย")] },
      { title: "ติว O-NET ป.6 คณิต: ทศนิยม", questions: [q("คณิต 1"), q("คณิต 2")] },
    ], 2);
    expect(picked.map((item) => item.text)).toEqual(["คณิต 1", "คณิต 2"]);
  });
});

describe("lifelines", () => {
  const teams = newTeams(["A", "B", "C", "D"]);

  it("each lifeline once per team", () => {
    const used = [{ ...teams[0], used: ["cut" as const] }, ...teams.slice(1)];
    expect(requestProblem(used, {}, 0, "cut", 5, 4)).toBe("used");
    expect(requestProblem(used, {}, 0, "ask", 5, 4)).toBeNull();
  });

  it("only one team per round may see the main question's choices cut or polled", () => {
    expect(requestProblem(teams, { 1: "cut" }, 0, "ask", 5, 4)).toBe("infoTaken");
    expect(requestProblem(teams, { 1: "cut" }, 0, "cut", 5, 4)).toBe("infoTaken");
    expect(requestProblem(teams, { 1: "cut" }, 0, "time", 5, 4)).toBeNull();
    // The team that holds the info lifeline may switch to the other one.
    expect(requestProblem(teams, { 1: "cut" }, 1, "ask", 5, 4)).toBeNull();
  });

  it("a new question needs a spare for every team that asked", () => {
    expect(requestProblem(teams, {}, 0, "swap", 0, 4)).toBe("noSpare");
    expect(requestProblem(teams, { 1: "swap" }, 0, "swap", 1, 4)).toBe("noSpare");
    expect(requestProblem(teams, { 1: "swap" }, 0, "swap", 2, 4)).toBeNull();
  });

  it("cutting needs more than two choices", () => {
    expect(requestProblem(teams, {}, 0, "cut", 5, 2)).toBe("tooFewChoices");
  });

  it("records plain teams first, then +30 s, then each new question, then the cut/ask team", () => {
    expect(recordOrder(4, { 0: "ask", 1: "swap", 3: "time" })).toEqual([
      { group: "plain", teams: [2] },
      { group: "time", teams: [3] },
      { group: "swap", teams: [1] },
      { group: "info", teams: [0] },
    ]);
    expect(recordOrder(3, {})).toEqual([{ group: "plain", teams: [0, 1, 2] }]);
  });

  it("cut keeps the right answer and one wrong one", () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const keep = cutKeep(2, 4, () => seed / 20);
      expect(keep).toHaveLength(2);
      expect(keep).toContain(2);
      expect(new Set(keep).size).toBe(2);
    }
  });

  it("show of hands adds up to 100%", () => {
    expect(pollPercents([1, 1, 1, 0])).toEqual([34, 33, 33, 0]);
    expect(pollPercents([0, 0, 0, 0])).toEqual([0, 0, 0, 0]);
    expect(pollPercents([3, 1]).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("rounds and winners", () => {
  it("moves each team by its own answer; no card counts as wrong", () => {
    const teams = newTeams(["A", "B", "C", "D"]).map((team, index) => ({ ...team, step: [4, 5, 2, 4][index] }));
    const { teams: after, results } = applyRound(teams, [0, 3, 0, NO_ANSWER], [0, 0, 0, 0]);
    expect(after.map((team) => team.step)).toEqual([5, 5, 3, 0]);
    expect(results.map((result) => result.correct)).toEqual([true, false, true, false]);
  });

  it("a team with a new question is checked against that question's answer", () => {
    const teams = newTeams(["A", "B"]);
    const { teams: after } = applyRound(teams, [1, 2], [0, 2]);
    expect(after.map((team) => team.step)).toEqual([0, 1]);
  });

  it("finds tied leaders and settles a tie-break", () => {
    const teams = newTeams(["A", "B", "C"]).map((team, index) => ({ ...team, step: [7, 7, 3][index] }));
    expect(leaders(teams)).toEqual([0, 1]);
    expect(tieBreakSurvivors([0, 1], [2, 1], 2)).toEqual([0]);
    expect(tieBreakSurvivors([0, 1], [3, 1], 2)).toEqual([0, 1]);
    expect(finalRanking(teams)).toEqual([0, 1, 2]);
  });
});
