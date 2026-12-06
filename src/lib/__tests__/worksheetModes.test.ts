import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuizWorksheet } from "@/components/live/QuizWorksheet";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import type { LiveQuestion } from "@/lib/liveQuiz";
import { LIVE_TEXT } from "@/lib/liveQuizText";
import {
  MATCH_GROUP_SIZE,
  WORKSHEET_MODES,
  answerText,
  availableModes,
  matchGroups,
  normalizeModes,
  trueFalseItems,
  wordBank,
  worksheetBlock,
  worksheetTotal,
} from "@/lib/worksheetModes";

const q = (text: string, choices: string[], answer: number, pic?: string): LiveQuestion => ({ text, choices, answer, seconds: 20, ...(pic ? { pic } : {}) });

const FRUITS: LiveQuestion[] = [
  q("What fruit is this?", ["apple", "banana", "grape", "lemon"], 0, "🍎"),
  q("What fruit is this?", ["mango", "banana", "pear", "peach"], 1, "🍌"),
  q("What fruit is this?", ["cherry", "orange", "grapes", "melon"], 2, "🍇"),
  q("What fruit is this?", ["papaya", "pineapple", "coconut", "watermelon"], 3, "🍉"),
  q("What fruit is this?", ["orange", "apple", "lime", "plum"], 0, "🍊"),
  q("A banana is ___ .", ["blue", "yellow", "black", "pink"], 1, "🍌"),
  q("A strawberry is ___ .", ["blue", "green", "red", "white"], 2, "🍓"),
  q("A lemon is ___ .", ["pink", "black", "grey", "yellow"], 3, "🍋"),
  q("สีแดง ภาษาอังกฤษคือคำว่าอะไร?", ["green", "red", "blue", "white"], 1, "🔴"),
  q("สีเขียว ภาษาอังกฤษคือคำว่าอะไร?", ["yellow", "black", "green", "brown"], 2, "🟢"),
];

const SAME_TEXT_NO_PICS: LiveQuestion[] = [
  q("คำใดเป็นคำควบกล้ำ?", ["กลอง", "กอง", "กาง", "กิน"], 0),
  q("คำใดเป็นคำควบกล้ำ?", ["ปา", "ปลา", "ปู", "ไป"], 1),
  q("คำใดเป็นคำควบกล้ำ?", ["คาย", "คอย", "ควาย", "คิด"], 2),
];

describe("worksheet kinds: which can be printed", () => {
  it("allows every kind for a set whose questions differ by picture", () => {
    expect(availableModes(FRUITS)).toEqual([...WORKSHEET_MODES]);
  });

  it("blocks fill-in and matching when the questions cannot be told apart, but keeps the rest", () => {
    expect(worksheetBlock("fill", SAME_TEXT_NO_PICS)).toBe("same-questions");
    expect(worksheetBlock("match", SAME_TEXT_NO_PICS)).toBe("same-questions");
    expect(availableModes(SAME_TEXT_NO_PICS)).toEqual(["choice", "write", "truefalse"]);
  });

  it("blocks every written kind when an answer has no words (picture-only answer)", () => {
    const set = [...FRUITS.slice(0, 2), q("Which is a cat?", ["", "dog"], 0, "🐱")];
    for (const mode of ["fill", "write", "match", "truefalse"] as const) expect(worksheetBlock(mode, set)).toBe("picture-answers");
    expect(availableModes(set)).toEqual(["choice"]);
  });

  it("keeps deliberate wrong answers only in multiple choice, even for a mixed set", () => {
    const onet = [
      q('ลักษณนามของ "จดหมาย" คือข้อใด', ["ซี่", "คัน", "แผ่น", "ฉบับ"], 3),
      q("ข้อใดเขียนผิด", ["พยักหน้า", "กระทันหัน", "บุคลิกภาพ", "อนุญาต"], 1),
      q("ข้อใดเขียนถูกต้อง", ["อุโมงค์", "โควต้า", "ทะยอย", "ประแป้ง"], 0),
    ];
    for (const mode of ["fill", "write", "match", "truefalse"] as const) {
      expect(worksheetBlock(mode, onet)).toBe("negative-answer");
    }
    expect(availableModes(onet)).toEqual(["choice"]);
    expect(normalizeModes(["write", "fill", "match"], onet)).toEqual(["choice"]);
    const html = renderToStaticMarkup(React.createElement(QuizWorksheet, {
      title: "ติว O-NET ป.6 ไทย", questions: onet, lang: "th", withAnswers: false, modes: ["write", "fill", "match"],
    }));
    expect(html).toContain(LIVE_TEXT.th.sheetInstructions);
    expect(html).not.toContain("kru-qsheet__trace");
    const toolbar = renderToStaticMarkup(React.createElement(QuizPrintView, {
      title: "ติว O-NET ป.6 ไทย", questions: onet, lang: "th", slug: "test-onet",
    }));
    expect(toolbar).toContain(LIVE_TEXT.th.sheetModeBlocked["negative-answer"]);
    expect(toolbar).toContain('disabled=""');
  });

  it("does not turn a 'which one' choice question into an ambiguous fill-in or match", () => {
    const set = [q("ข้อใดเขียนถูกต้อง", ["อุโมงค์", "โควต้า", "ทะยอย", "ประแป้ง"], 0)];
    expect(worksheetBlock("fill", set)).toBe("selection-question");
    expect(worksheetBlock("match", set)).toBe("selection-question");
    expect(worksheetBlock("write", set)).toBeNull();
    expect(worksheetBlock("truefalse", set)).toBeNull();
    const english = [q("Which word is correct?", ["receive", "recieve"], 0)];
    expect(worksheetBlock("fill", english)).toBe("selection-question");
  });

  it("normalizes a pick to known, printable kinds in the fixed order, never empty", () => {
    expect(normalizeModes(["truefalse", "nope", "fill"], FRUITS)).toEqual(["fill", "truefalse"]);
    expect(normalizeModes(["fill", "match"], SAME_TEXT_NO_PICS)).toEqual(["choice"]);
    expect(normalizeModes([], FRUITS)).toEqual(["choice"]);
  });
});

describe("worksheet kinds: content", () => {
  it("puts every distinct answer in the word bank once and notes repeats", () => {
    const bank = wordBank("ผลไม้และสี", FRUITS);
    expect([...bank.words].sort()).toEqual(["apple", "banana", "grapes", "green", "orange", "red", "watermelon", "yellow"]);
    expect(bank.repeats).toBe(true);
    expect(wordBank("ผลไม้และสี", FRUITS)).toEqual(bank); // same set, same order
  });

  it("splits matching into groups of five with no repeated answer inside a group and a shuffled right column", () => {
    const groups = matchGroups("ผลไม้และสี", FRUITS);
    expect(groups.flatMap((group) => group.left).sort((a, b) => a - b)).toEqual(FRUITS.map((_, index) => index));
    for (const group of groups) {
      expect(group.left.length).toBeGreaterThan(1);
      expect(group.left.length).toBeLessThanOrEqual(MATCH_GROUP_SIZE);
      expect([...group.right].sort()).toEqual([...group.left].sort());
      const answers = group.left.map((index) => answerText(FRUITS[index]));
      expect(new Set(answers).size).toBe(answers.length);
      expect(group.right.some((value, position) => value === group.left[position])).toBe(false);
    }
    expect(groups.map((group) => group.left.length)).toEqual([5, 5]);
    expect(matchGroups("ผลไม้และสี", FRUITS)).toEqual(groups);
  });

  it("shows a mix of right and wrong answers for true/false, each wrong one taken from the question's choices", () => {
    const items = trueFalseItems("ผลไม้และสี", FRUITS);
    expect(items).toHaveLength(FRUITS.length);
    expect(items.some((item) => item.correct)).toBe(true);
    expect(items.some((item) => !item.correct)).toBe(true);
    for (const item of items) {
      const question = FRUITS[item.index];
      if (item.correct) expect(item.shown).toBe(answerText(question));
      else {
        expect(item.shown).not.toBe(answerText(question));
        expect(question.choices).toContain(item.shown);
      }
    }
  });

  it("counts one point per question in every part", () => {
    expect(worksheetTotal(["choice"], FRUITS)).toBe(10);
    expect(worksheetTotal(["fill", "write", "match", "truefalse"], FRUITS)).toBe(40);
  });
});

describe("QuizWorksheet with kinds", () => {
  const render = (props: Partial<React.ComponentProps<typeof QuizWorksheet>>) =>
    renderToStaticMarkup(React.createElement(QuizWorksheet, { title: "ผลไม้และสี", questions: FRUITS, lang: "th", withAnswers: false, ...props }));

  it("still prints the plain multiple-choice sheet by default", () => {
    const html = render({});
    expect(html).toContain(LIVE_TEXT.th.sheetInstructions);
    expect(html).not.toContain("kru-qsheet__part");
    expect(html).toContain("คะแนน ______ / 10");
  });

  it("prints each ticked kind as its own numbered part, with the word bank when asked", () => {
    const html = render({ modes: ["fill", "write", "match", "truefalse"] });
    for (const [index, mode] of (["fill", "write", "match", "truefalse"] as const).entries()) {
      expect(html).toContain(`ตอนที่ ${index + 1}`);
      expect(html).toContain(LIVE_TEXT.th.sheetModeName[mode]);
    }
    expect(html).toContain(LIVE_TEXT.th.sheetWordBank);
    expect(html).toContain("คะแนน ______ / 40");
    expect(html).toContain("ชุดที่ 2");
    expect(render({ modes: ["fill"], withWordBank: false })).not.toContain(LIVE_TEXT.th.sheetWordBank);
  });

  it("never prints the answers on the student's page, only in the answer key", () => {
    const studentOnly = render({ modes: ["fill", "match"] });
    expect(studentOnly).not.toContain("kru-qsheet--key");
    const withKey = render({ modes: ["fill", "match", "truefalse"], withAnswers: true });
    expect(withKey).toContain("kru-qsheet--key");
    expect(withKey).toContain("สำหรับครู");
  });

  it("works in English too", () => {
    const html = renderToStaticMarkup(React.createElement(QuizWorksheet, { title: "Fruits", questions: FRUITS, lang: "en", withAnswers: true, modes: ["match", "truefalse"] }));
    expect(html).toContain("Part 1");
    expect(html).toContain("Matching");
    expect(html).toContain("True");
  });
});
