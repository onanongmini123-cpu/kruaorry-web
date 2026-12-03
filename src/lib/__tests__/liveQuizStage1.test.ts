import { describe, expect, it } from "vitest";
import { cleanQuestion, isPicture, isShareCode, questionsFromJson, readSnapshot } from "../liveQuiz";
import { ALL_PICTURES, PICTURE_GROUPS } from "../liveQuizPictures";
import { speechParts } from "../liveQuizSpeech";
import { cardPairs } from "../liveQuizModes";

describe("pictures", () => {
  it("accepts one or two emoji, including multi-part ones", () => {
    for (const value of ["🍎", "🧑‍🌾", "✏️", "🇹🇭", "🍎🍌", "1️⃣", " 🐶 "]) expect(isPicture(value), value).toBe(true);
  });

  it("refuses words, numbers, markup and long strings", () => {
    for (const value of ["", "cat", "🍎 apple", "3", "<b>🍎</b>", "🍎🍌🍇", "🍎".repeat(9), null, 7, undefined]) {
      expect(isPicture(value), String(value)).toBe(false);
    }
  });

  it("every picture in the library is valid and listed once", () => {
    for (const picture of ALL_PICTURES) expect(isPicture(picture), picture).toBe(true);
    for (const group of PICTURE_GROUPS) expect(new Set(group.pictures).size, group.id).toBe(group.pictures.length);
  });

  it("travel with questions and are dropped when invalid", () => {
    const base = { text: "apple แปลว่าอะไร", choices: ["แอปเปิล", "กล้วย"], answer: 0, seconds: 20 };
    expect(cleanQuestion({ ...base, pic: " 🍎 " }).pic).toBe("🍎");
    expect(cleanQuestion({ ...base, pic: "apple" }).pic).toBeUndefined();
    expect(cleanQuestion(base)).not.toHaveProperty("pic");
    const read = questionsFromJson([{ ...base, pic: "🍎" }, { ...base, pic: "<script>" }]);
    expect(read[0].pic).toBe("🍎");
    expect(read[1]).not.toHaveProperty("pic");
    expect(cardPairs(read)[0].pic).toBe("🍎");
  });

  it("are checked in room snapshots", () => {
    const base = { v: 1, phase: "question", title: "t", total: 1, max: 10, roster: [], refused: [] };
    const question = { i: 0, text: "x", choices: ["a", "b"], seconds: 20, remainingMs: 1000 };
    expect(readSnapshot({ ...base, question: { ...question, pic: "🍎" } })?.question?.pic).toBe("🍎");
    expect(readSnapshot({ ...base, question: { ...question, pic: "javascript:" } })).toBeNull();
    expect(readSnapshot({ ...base, question })).not.toBeNull();
  });
});

describe("read-aloud parts", () => {
  it("splits English and Thai so each gets its own voice", () => {
    expect(speechParts("farmer เป็นคำชนิดใด?")).toEqual([
      { lang: "en-US", text: "farmer" },
      { lang: "th-TH", text: "เป็นคำชนิดใด?" },
    ]);
  });

  it("keeps an English sentence together and skips emoji", () => {
    expect(speechParts("🍎 What colour is an apple?")).toEqual([{ lang: "en-US", text: "What colour is an apple?" }]);
  });

  it("reads numbers with the language around them and drops punctuation-only parts", () => {
    expect(speechParts("2 + 3 = ?")).toEqual([{ lang: "en-US", text: "2 + 3 = ?" }]);
    expect(speechParts("แมว cat และ dog")).toEqual([
      { lang: "th-TH", text: "แมว" },
      { lang: "en-US", text: "cat" },
      { lang: "th-TH", text: "และ" },
      { lang: "en-US", text: "dog" },
    ]);
    expect(speechParts("…?! 🎉")).toEqual([]);
  });
});

describe("share codes", () => {
  it("are 12 lowercase hex characters", () => {
    expect(isShareCode("0123456789ab")).toBe(true);
    for (const value of ["0123456789AB", "0123456789a", "0123456789abc", "zzzzzzzzzzzz", null, 12]) expect(isShareCode(value)).toBe(false);
  });
});
