import { describe, expect, it } from "vitest";
import {
  SAMPLE_SETS,
  answerPoints,
  choiceCounts,
  cleanQuestion,
  isRoomPin,
  normalizeNickname,
  parsePastedQuestions,
  pinFromInput,
  questionProblem,
  questionsFromJson,
  randomId,
  rankPlayers,
  readAnswer,
  readJoin,
  readSnapshot,
  resultsCsv,
  setProblem,
  splitSpreadsheetRows,
  uniqueNickname,
  type PlayerRecord,
} from "../liveQuiz";
import { choiceLetter, defaultLiveLang, formatNumber, isLiveLang, LIVE_TEXT } from "../liveQuizText";

const player = (name: string, score: number, correctCount = 0, answers: PlayerRecord["answers"] = []): PlayerRecord => ({
  pid: randomId(), tag: randomId(), name, avatar: 0, score, correctCount, streak: 0, previousRank: 0, answers,
});

describe("live quiz questions", () => {
  it("cleans a question: trims, drops empty choices and keeps the correct one", () => {
    const cleaned = cleanQuestion({ text: "  2+2  ", choices: [" 3 ", "", "4", ""], answer: 2, seconds: 300 });
    expect(cleaned).toEqual({ text: "2+2", choices: ["3", "4"], answer: 1, seconds: 120 });
    expect(questionProblem(cleaned)).toBeNull();
  });

  it("explains what is missing, in Thai", () => {
    expect(questionProblem({ text: "", choices: ["a", "b"], answer: 0, seconds: 20 })).toBe("ยังไม่ได้พิมพ์คำถาม");
    expect(questionProblem({ text: "x", choices: ["a"], answer: 0, seconds: 20 })).toBe("ต้องมีตัวเลือกอย่างน้อย 2 ข้อ");
    expect(questionProblem(cleanQuestion({ text: "x", choices: ["a", "b", ""], answer: 2, seconds: 20 }))).toBe("ยังไม่ได้เลือกคำตอบที่ถูก");
    expect(setProblem(" ", [])).toBe("ตั้งชื่อชุดคำถามก่อนนะคะ");
    expect(setProblem("ชุด", [])).toBe("เพิ่มคำถามอย่างน้อย 1 ข้อ");
    expect(setProblem("ชุด", [SAMPLE_SETS.th.questions[0], { text: "", choices: ["a", "b"], answer: 0, seconds: 20 }])).toBe("ข้อ 2: ยังไม่ได้พิมพ์คำถาม");
  });

  it("ships a Thai and an English sample set that pass their own checks", () => {
    expect(setProblem(SAMPLE_SETS.th.title, SAMPLE_SETS.th.questions)).toBeNull();
    expect(setProblem(SAMPLE_SETS.en.title, SAMPLE_SETS.en.questions, "en")).toBeNull();
  });

  it("explains problems in English for foreign teachers", () => {
    expect(questionProblem({ text: "", choices: ["a", "b"], answer: 0, seconds: 20 }, "en")).toBe("The question is empty");
    expect(setProblem("Set", [SAMPLE_SETS.en.questions[0], { text: "x", choices: ["a"], answer: 0, seconds: 20 }], "en"))
      .toBe("Question 2: Add at least 2 choices");
  });

  it("reads saved rows defensively", () => {
    expect(questionsFromJson(null)).toEqual([]);
    expect(questionsFromJson([{ text: "a", choices: ["x", 1, "y"], answer: 1, seconds: 10 }, "junk"])).toEqual([
      { text: "a", choices: ["x", "y"], answer: 1, seconds: 10 },
    ]);
  });
});

describe("paste from a spreadsheet", () => {
  it("reads tab-separated rows, skips the header and understands every answer style", () => {
    const text = [
      "คำถาม\tตัวเลือก 1\tตัวเลือก 2\tตัวเลือก 3\tตัวเลือก 4\tเฉลย\tเวลา",
      "2+2\t3\t4\t5\t6\t2\t10",
      "แมว\tdog\tcat\t\t\tcat",
      "สีฟ้า\tred\tblue\tgreen\t\tข",
      "Big?\tsmall\tbig\tB",
    ].join("\n");
    const result = parsePastedQuestions(text);
    expect(result.errors).toEqual([]);
    expect(result.questions).toEqual([
      { text: "2+2", choices: ["3", "4", "5", "6"], answer: 1, seconds: 10 },
      { text: "แมว", choices: ["dog", "cat"], answer: 1, seconds: 20 },
      { text: "สีฟ้า", choices: ["red", "blue", "green"], answer: 1, seconds: 20 },
      { text: "Big?", choices: ["small", "big"], answer: 1, seconds: 20 },
    ]);
  });

  it("does not mistake a numeric answer for the time column", () => {
    const result = parsePastedQuestions("เลขคู่\t1\t2\t3\t4\t2");
    expect(result.questions).toEqual([{ text: "เลขคู่", choices: ["1", "2", "3", "4"], answer: 1, seconds: 20 }]);
    const byText = parsePastedQuestions("10+10\t5\t10\t20\t20");
    expect(byText.questions[0]).toMatchObject({ choices: ["5", "10", "20"], answer: 2 });
  });

  it("reports unreadable rows in the teacher's language", () => {
    const result = parsePastedQuestions("bad\ta\tb\t9", 20, "en");
    expect(result.errors[0].message).toBe('Couldn\'t read the answer "9" (use 1–4, A–D or the answer text)');
  });

  it("reports rows it cannot read, with the row number", () => {
    const result = parsePastedQuestions("ok\ta\tb\t1\nshort\ta\nbad\ta\tb\t9");
    expect(result.questions).toHaveLength(1);
    expect(result.errors.map((error) => error.row)).toEqual([2, 3]);
  });

  it("keeps quoted cells with new lines and tabs together, and accepts | as a separator", () => {
    expect(splitSpreadsheetRows('"line 1\nline 2"\t"a\tb"\tc\n\nq | x | y | 1')).toEqual([
      ["line 1\nline 2", "a\tb", "c"],
      ["q", "x", "y", "1"],
    ]);
  });
});

describe("players", () => {
  it("accepts only a 6-digit PIN without a leading zero", () => {
    expect(isRoomPin("123456")).toBe(true);
    expect(isRoomPin("012345")).toBe(false);
    expect(isRoomPin("12345")).toBe(false);
    expect(pinFromInput(" 123 456 7")).toBe("123456");
  });

  it("cleans nicknames: no markup or invisible characters, at most 16 characters", () => {
    expect(normalizeNickname("  <b>บอส</b>  ")).toBe("bบอส/b");
    expect(normalizeNickname("a​b‮c")).toBe("abc");
    expect(normalizeNickname("น้ำใสใจจริงมากมายหลายคำ")).toBe(Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment("น้ำใสใจจริงมากมายหลายคำ"), (s) => s.segment).slice(0, 16).join(""));
    expect(normalizeNickname(42)).toBe("");
  });

  it("makes duplicate nicknames unique without exceeding the length", () => {
    expect(uniqueNickname("บอส", new Set(["บอส"]))).toBe("บอส 2");
    expect(uniqueNickname("BOSS", new Set(["boss", "boss 2"]))).toBe("BOSS 3");
    expect(uniqueNickname("abcdefghijklmnop", new Set(["abcdefghijklmnop"]))).toBe("abcdefghijklmn 2");
  });

  it("makes ids the readers accept", () => {
    const id = randomId();
    expect(id).toMatch(/^[a-z0-9]{16}$/);
    expect(readJoin({ pid: id, tag: randomId(), name: " มิว " })).toMatchObject({ name: "มิว", avatar: 0 });
    expect(readJoin({ pid: id, tag: randomId(), name: "มิว", a: 5 })?.avatar).toBe(5);
    expect(readJoin({ pid: id, tag: randomId(), name: "มิว", a: 99 })?.avatar).toBe(0);
    expect(readJoin({ pid: "x", tag: randomId(), name: "มิว" })).toBeNull();
    expect(readJoin({ pid: id, tag: randomId(), name: "   " })).toBeNull();
    expect(readAnswer({ pid: id, i: 0, c: 3 })).toEqual({ pid: id, i: 0, c: 3 });
    expect(readAnswer({ pid: id, i: 0, c: 4 })).toBeNull();
    expect(readAnswer({ pid: id, i: 1.5, c: 1 })).toBeNull();
    expect(readSnapshot({ v: 1, phase: "lobby", roster: [], refused: [] })).not.toBeNull();
    expect(readSnapshot({ v: 2, phase: "lobby", roster: [], refused: [] })).toBeNull();
    expect(readSnapshot({ v: 1, phase: "hacked", roster: [], refused: [] })).toBeNull();
    expect(readSnapshot({ v: 1, phase: "lobby", lang: "en", roster: [], refused: [] })?.lang).toBe("en");
    expect(readSnapshot({ v: 1, phase: "lobby", lang: "fr", roster: [], refused: [] })).toBeNull();
    expect(readSnapshot({ v: 1, phase: "lobby", theme: "space", roster: [], refused: [] })?.theme).toBe("space");
    expect(readSnapshot({ v: 1, phase: "lobby", theme: "kahoot", roster: [], refused: [] })).toBeNull();
  });
});

describe("scoring", () => {
  it("gives 1000 for an instant correct answer, 500 at the buzzer, 0 when wrong", () => {
    expect(answerPoints(true, 0, 20_000)).toBe(1000);
    expect(answerPoints(true, 10_000, 20_000)).toBe(750);
    expect(answerPoints(true, 25_000, 20_000)).toBe(500);
    expect(answerPoints(false, 0, 20_000)).toBe(0);
  });

  it("ranks by score; equal scores share a rank", () => {
    const ranked = rankPlayers([player("ข", 500, 1), player("ก", 900, 1), player("ค", 500, 1), player("ง", 0)]);
    expect(ranked.map((p) => [p.name, p.rank])).toEqual([["ก", 1], ["ข", 2], ["ค", 2], ["ง", 4]]);
  });

  it("counts choices for the bar chart", () => {
    const players = [
      player("a", 0, 0, [{ choice: 1, points: 0, ms: 1 }]),
      player("b", 0, 0, [{ choice: 1, points: 0, ms: 1 }]),
      player("c", 0, 0, [null]),
    ];
    expect(choiceCounts(players, 0, 4)).toEqual([0, 2, 0, 0]);
  });
});

describe("language", () => {
  it("labels answers ก ข ค ง in Thai and A B C D in English", () => {
    expect([0, 1, 2, 3].map((i) => choiceLetter(i, "th")).join("")).toBe("กขคง");
    expect([0, 1, 2, 3].map((i) => choiceLetter(i, "en")).join("")).toBe("ABCD");
  });

  it("starts in Thai unless the browser prefers another language", () => {
    expect(defaultLiveLang(["th-TH", "en-US"])).toBe("th");
    expect(defaultLiveLang(["en-GB"])).toBe("en");
    expect(defaultLiveLang(["zh-CN"])).toBe("en");
    expect(defaultLiveLang(undefined)).toBe("th");
    expect(isLiveLang("en")).toBe(true);
    expect(isLiveLang("EN")).toBe(false);
  });

  it("has every piece of wording in both languages", () => {
    expect(Object.keys(LIVE_TEXT.en).sort()).toEqual(Object.keys(LIVE_TEXT.th).sort());
    expect(LIVE_TEXT.en.howToSteps).toHaveLength(LIVE_TEXT.th.howToSteps.length);
    expect(formatNumber(1242, "en")).toBe("1,242");
  });
});

describe("results file", () => {
  it("is a UTF-8 CSV with a BOM, ranked, and safe against formula injection", () => {
    const questions = [SAMPLE_SETS.th.questions[0]];
    const csv = resultsCsv("ชุด", questions, [
      player("=HYPERLINK(\"x\")", 1000, 1, [{ choice: 1, points: 1000, ms: 1 }]),
      player("มิว", 0, 0, [null]),
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.trim().split("\r\n");
    expect(lines[1]).toBe("อันดับ,ชื่อเล่น,คะแนน,ตอบถูก,ข้อ 1");
    expect(lines[2]).toBe("1,\"'=HYPERLINK(\"\"x\"\")\",1000,1/1,✓ 12");
    expect(lines[3]).toBe("2,มิว,0,0/1,ไม่ตอบ");
  });

  it("can be written in English", () => {
    const csv = resultsCsv("Set", [SAMPLE_SETS.en.questions[0]], [player("Mew", 0, 0, [null])], "en");
    const lines = csv.trim().split("\r\n");
    expect(csv.startsWith("\ufeffQuestion set: Set")).toBe(true);
    expect(lines[1]).toBe("Rank,Nickname,Score,Correct,Question 1");
    expect(lines[2]).toBe("1,Mew,0,0/1,No answer");
  });
});
