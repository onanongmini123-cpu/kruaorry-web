import { describe, expect, it } from "vitest";
import type { LiveQuestion } from "../liveQuiz";
import { cardPairs, clampTeams, isMatch, isPlayMode, matchRounds, pickIndex, shuffle, sliceColor, wheelStopAngle } from "../liveQuizModes";

const q = (text: string, answerText: string): LiveQuestion => ({ text, choices: ["x", answerText], answer: 1, seconds: 20 });

function seeded(seed = 1) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

describe("play modes", () => {
  it("knows the five ways to play", () => {
    expect(["live", "wheel", "cards", "match", "boxes"].every(isPlayMode)).toBe(true);
    expect(isPlayMode("kahoot")).toBe(false);
  });

  it("shuffles without losing or duplicating items", () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const mixed = shuffle(items, seeded(7));
    expect([...mixed].sort((a, b) => a - b)).toEqual(items);
    expect(mixed).not.toEqual(items);
    expect(items).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it("turns questions into cards: question in front, correct answer behind", () => {
    expect(cardPairs([q(" 2+2 ", " 4 "), { text: "", choices: ["a", "b"], answer: 0, seconds: 20 }])).toEqual([
      { id: 0, front: "2+2", back: "4" },
    ]);
  });

  it("splits match rounds of up to 6, folding a tiny last round into the one before", () => {
    const questions = Array.from({ length: 13 }, (_, i) => q(`ข้อ ${i}`, `คำตอบ ${i}`));
    const rounds = matchRounds(questions, 6, seeded(3));
    expect(rounds.map((round) => round.length)).toEqual([6, 7]);
    expect(rounds.flat().map((pair) => pair.id).sort((a, b) => a - b)).toEqual(Array.from({ length: 13 }, (_, i) => i));
    expect(matchRounds(questions.slice(0, 9), 6, seeded(3)).map((round) => round.length)).toEqual([6, 3]);
  });

  it("drops repeated questions from match rounds and accepts a shared answer", () => {
    const rounds = matchRounds([q("cat", "แมว"), q("CAT", "แมว"), q("kitten", "แมว")], 6, seeded(2));
    expect(rounds.flat()).toHaveLength(2);
    expect(isMatch({ id: 0, front: "cat", back: "แมว" }, " แมว ")).toBe(true);
    expect(isMatch({ id: 0, front: "cat", back: "แมว" }, "หมา")).toBe(false);
  });

  it("stops the wheel with the chosen slice under the pointer, always spinning forward", () => {
    for (const count of [2, 5, 12, 30]) {
      for (let slice = 0; slice < count; slice += 1) {
        const angle = wheelStopAngle(slice, count, 725);
        expect(angle).toBeGreaterThan(725 + 360 * 4);
        const size = 360 / count;
        const centreAtTop = (((slice * size + size / 2 + angle) % 360) + 360) % 360;
        expect(Math.min(centreAtTop, 360 - centreAtTop)).toBeLessThan(1e-9);
      }
    }
  });

  it("picks a valid index and keeps team counts sensible", () => {
    expect(pickIndex(5, () => 0.999999)).toBe(4);
    expect(pickIndex(5, () => 0)).toBe(0);
    expect(clampTeams(1)).toBe(2);
    expect(clampTeams(9)).toBe(6);
  });
});

describe("sliceColor", () => {
  it("never puts the same colour on the first and last slice", () => {
    for (let count = 2; count <= 30; count += 1) {
      expect(sliceColor(count - 1, count, 4)).not.toBe(sliceColor(0, count, 4));
      for (let slice = 1; slice < count; slice += 1) {
        expect(sliceColor(slice, count, 4)).not.toBe(sliceColor(slice - 1, count, 4));
      }
    }
  });
});

