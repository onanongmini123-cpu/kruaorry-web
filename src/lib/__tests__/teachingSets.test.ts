import { describe, expect, it } from "vitest";
import { questionProblem, setProblem } from "../liveQuiz";
import { TEACHING_SETS, WORD_TYPE_LABEL, isTeachingSetSlug, meaningQuestions, teachingSetBySlug, typeQuestions } from "../teachingSets";

describe("teaching sets", () => {
  it("have unique slugs and lesson steps that add up to the lesson length", () => {
    const slugs = TEACHING_SETS.map((set) => set.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const set of TEACHING_SETS) {
      expect(set.steps.reduce((sum, step) => sum + step.minutes, 0), set.slug).toBe(set.minutes);
      expect(set.summary.length, set.slug).toBeGreaterThan(60);
    }
  });

  it("only build question sets the live quiz accepts", () => {
    for (const set of TEACHING_SETS) {
      for (const questionSet of set.questionSets) {
        expect(setProblem(questionSet.saveTitle, questionSet.questions), `${set.slug}/${questionSet.id}`).toBeNull();
        questionSet.questions.forEach((question, index) => expect(questionProblem(question), `${questionSet.id} ${index + 1}`).toBeNull());
      }
    }
  });

  it("keeps the worksheet words unique with a type and a meaning each", () => {
    for (const set of TEACHING_SETS) {
      const words = set.worksheet.rows.map((row) => row.word);
      expect(new Set(words).size).toBe(words.length);
      const shorts = set.worksheet.rows.map((row) => row.short);
      expect(new Set(shorts).size).toBe(shorts.length);
    }
  });

  it("asks the type of each word with the right answer", () => {
    const rows = teachingSetBySlug("word-types-p3")!.worksheet.rows;
    const questions = typeQuestions(rows);
    expect(questions[0].text).toBe("farmer เป็นคำชนิดใด?");
    questions.forEach((question, index) => expect(question.choices[question.answer]).toBe(WORD_TYPE_LABEL[rows[index].type]));
  });

  it("asks meanings with four different choices and the right answer among them", () => {
    const rows = teachingSetBySlug("word-types-p3")!.worksheet.rows;
    const questions = meaningQuestions(rows);
    questions.forEach((question, index) => {
      expect(question.choices).toHaveLength(4);
      expect(new Set(question.choices).size).toBe(4);
      expect(question.choices[question.answer]).toBe(rows[index].short);
    });
    // The right answer does not always sit in the same place.
    expect(new Set(questions.map((question) => question.answer)).size).toBeGreaterThan(2);
  });

  it("recognises only known slugs", () => {
    expect(isTeachingSetSlug("word-types-p3")).toBe(true);
    expect(isTeachingSetSlug("nope")).toBe(false);
    expect(isTeachingSetSlug("../x")).toBe(false);
  });
});

describe("teaching set pictures", () => {
  it("are valid pictures on the word-type quiz and absent from the meaning quiz", async () => {
    const { isPicture } = await import("../liveQuiz");
    const set = teachingSetBySlug("word-types-p3")!;
    const [types, meanings] = set.questionSets;
    for (const question of types.questions) expect(isPicture(question.pic), question.text).toBe(true);
    for (const question of meanings.questions) expect(question.pic).toBeUndefined();
  });
});
