import { describe, expect, it, vi } from "vitest";
import {
  attemptSeconds,
  classNumber,
  clockTime,
  dueFromDateInput,
  homeworkCodeFromInput,
  homeworkCsv,
  homeworkFailure,
  isHomeworkCode,
  needsHelp,
  playPlan,
  questionOrder,
  questionStats,
  sortAttempts,
  toHomeworkInfo,
  toHomeworkResults,
  type HomeworkAttempt,
} from "@/lib/liveQuizHomework";

const questions = [
  { text: "dog?", choices: ["dog", "cat", "bird"], answer: 0, seconds: 20, pic: "🐶" },
  { text: "cat?", choices: ["dog", "cat"], answer: 1, seconds: 20 },
  { text: "bee?", choices: ["bee", "bat", "bear", "bird"], answer: 0, seconds: 20 },
];

describe("homework codes and inputs", () => {
  it("are 7 digits not starting with 0", () => {
    expect(isHomeworkCode("1234567")).toBe(true);
    expect(isHomeworkCode("0234567")).toBe(false);
    expect(isHomeworkCode("123456")).toBe(false);
    expect(homeworkCodeFromInput("123 4567")).toBe("1234567");
  });

  it("reads a class number 1-99", () => {
    expect(classNumber("12")).toBe(12);
    expect(classNumber("")).toBeNull();
    expect(classNumber("0")).toBeNull();
    expect(classNumber("100")).toBeNull();
  });

  it("turns a date input into the end of that day, within 60 days", () => {
    const now = new Date(2026, 11, 4, 9, 0);
    const due = dueFromDateInput("2026-12-11", now);
    expect(due?.getDate()).toBe(11);
    expect(due?.getHours()).toBe(23);
    expect(dueFromDateInput("2026-12-03", now)).toBeNull();
    expect(dueFromDateInput("2027-03-01", now)).toBeNull();
    expect(dueFromDateInput("nope", now)).toBeNull();
  });
});

describe("toHomeworkInfo", () => {
  const row = (extra: Record<string, unknown>) => ({
    code: "1234567", title: "สัตว์", teacher_name: "ครูออน", due_at: "2026-12-11T16:59:00Z", is_open: true,
    question_count: 3, show_answers: true, shuffle_questions: true, shuffle_choices: false, questions, ...extra,
  });

  it("keeps answers only in practice mode", () => {
    expect(toHomeworkInfo(row({}))?.questions[0].answer).toBe(0);
    const test = toHomeworkInfo(row({ show_answers: false, questions: questions.map((question) => ({ ...question, answer: undefined })) }));
    expect(test?.questions.every((question) => question.answer === undefined)).toBe(true);
  });

  it("accepts a closed homework without questions, refuses an open one without", () => {
    expect(toHomeworkInfo(row({ is_open: false, questions: [] }))?.isOpen).toBe(false);
    expect(toHomeworkInfo(row({ questions: [] }))).toBeNull();
    expect(toHomeworkInfo({ code: "x" })).toBeNull();
  });
});

describe("playPlan", () => {
  const info = { questions, shuffleQuestions: true, shuffleChoices: true };

  it("is the same for one seed and covers every question and choice", () => {
    const plan = playPlan(info, 42);
    expect(playPlan(info, 42)).toEqual(plan);
    expect(plan.map((step) => step.question).sort()).toEqual([0, 1, 2]);
    for (const step of plan) {
      expect([...step.choiceOrder].sort()).toEqual(questions[step.question].choices.map((_, index) => index));
    }
  });

  it("keeps the teacher's order when shuffling is off", () => {
    const plan = playPlan({ questions, shuffleQuestions: false, shuffleChoices: false }, 7);
    expect(plan.map((step) => step.question)).toEqual([0, 1, 2]);
    expect(plan[2].choiceOrder).toEqual([0, 1, 2, 3]);
  });
});

describe("teacher report", () => {
  const attempt = (id: string, nickname: string, studentNo: number | null, answers: (number | null)[], score: number, submittedAt: string): HomeworkAttempt =>
    ({ id, nickname, studentNo, answers, times: null, score, total: 3, replays: 0, submittedAt });
  const results = toHomeworkResults({
    code: "1234567", title: "สัตว์", due_at: "2026-12-11T16:59:00Z", is_open: true, max_students: 40,
    show_answers: true, questions,
    attempts: [
      { id: "a", nickname: "ต้น", student_no: 12, answers: [0, 0, 1], times: [4, 10, 60], score: 1, total: 3, replays: 1, submitted_at: "2026-12-04T03:00:00Z" },
      { id: "b", nickname: "=มายด์", student_no: 3, answers: [0, 1, null], times: [6, 20, null], score: 2, total: 3, replays: 0, submitted_at: "2026-12-04T02:00:00Z" },
    ],
  })!;

  it("counts right answers, what was chosen and the average time per question", () => {
    expect(questionStats(results)).toEqual([
      { right: 2, answered: 2, percent: 100, picks: [2, 0, 0], avgSeconds: 5 },
      { right: 1, answered: 2, percent: 50, picks: [1, 1], avgSeconds: 15 },
      { right: 0, answered: 1, percent: 0, picks: [0, 1, 0, 0], avgSeconds: 60 },
    ]);
  });

  it("puts the hardest questions first when asked", () => {
    const stats = questionStats(results);
    expect(questionOrder(stats, "number")).toEqual([0, 1, 2]);
    expect(questionOrder(stats, "hardest")).toEqual([2, 1, 0]);
  });

  it("flags students with fewer than half right and adds up their time", () => {
    expect(needsHelp({ score: 1, total: 3 })).toBe(true);
    expect(needsHelp({ score: 5, total: 10 })).toBe(false);
    expect(needsHelp({ score: 0, total: 0 })).toBe(false);
    expect(attemptSeconds(results.attempts[0])).toBe(74);
    expect(attemptSeconds({ times: null })).toBeNull();
    expect(attemptSeconds({ times: [null, null] })).toBeNull();
    expect(clockTime(74)).toBe("1:14");
    expect(clockTime(5.4)).toBe("0:05");
  });

  it("sorts by number, name, score or time", () => {
    const list = [attempt("1", "ข", 5, [], 1, "2026-12-04T03:00:00Z"), attempt("2", "ก", null, [], 3, "2026-12-04T01:00:00Z"), attempt("3", "ค", 2, [], 2, "2026-12-04T02:00:00Z")];
    expect(sortAttempts(list, "number").map((a) => a.id)).toEqual(["3", "1", "2"]);
    expect(sortAttempts(list, "score").map((a) => a.id)).toEqual(["2", "3", "1"]);
    expect(sortAttempts(list, "time").map((a) => a.id)).toEqual(["2", "3", "1"]);
    expect(sortAttempts(list, "name").map((a) => a.id)).toEqual(["2", "1", "3"]);
    const timed = [{ ...list[0], times: [30] }, { ...list[1], times: null }, { ...list[2], times: [10] }];
    expect(sortAttempts(timed, "spent").map((a) => a.id)).toEqual(["3", "1", "2"]);
  });

  it("writes a CSV Excel opens in Thai, with formula-looking names kept as text", () => {
    const csv = homeworkCsv(results, { number: "เลขที่", nickname: "ชื่อเล่น", score: "คะแนน", spent: "ใช้เวลา", time: "เวลาส่ง", replays: "ทำซ้ำ" }, () => "4 ธ.ค.");
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe("เลขที่,ชื่อเล่น,คะแนน,ใช้เวลา,เวลาส่ง,ทำซ้ำ,1,2,3");
    expect(lines[1]).toBe("3,'=มายด์,2/3,0:26,4 ธ.ค.,0,1,1,");
    expect(lines[2]).toBe("12,ต้น,1/3,1:14,4 ธ.ค.,1,1,0,0");
  });
});

describe("homeworkFailure", () => {
  it("maps database errors to what the page shows", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(homeworkFailure({ code: "54000", message: "Homework is full (40)" }, "x").code).toBe("full");
    expect(homeworkFailure({ code: "54000", message: "Open homework limit reached (1)" }, "x").code).toBe("limit");
    expect(homeworkFailure({ code: "55000" }, "x").code).toBe("closed");
    expect(homeworkFailure({ code: "PGRST202" }, "x").code).toBe("missing");
    expect(homeworkFailure({ code: "42501" }, "x").code).toBe("signin");
    expect(homeworkFailure({ code: "XX000" }, "x").code).toBe("failed");
    spy.mockRestore();
  });
});
