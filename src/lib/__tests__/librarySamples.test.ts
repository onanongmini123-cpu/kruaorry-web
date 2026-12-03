import { describe, expect, it } from "vitest";
import samples from "../../../scripts/library-samples/samples.json";
import { LIVE_QUIZ_LIMITS, cleanQuestion, isPicture, questionsFromJson } from "../liveQuiz";
import { isLibraryGrade, isLibrarySubject } from "../liveQuizLibrary";

describe("library sample sets", () => {
  it("are 30 sets of 10 questions with a valid subject and grade", () => {
    expect(samples).toHaveLength(30);
    const titles = new Set<string>();
    for (const set of samples) {
      expect(isLibrarySubject(set.subject), set.title).toBe(true);
      expect(isLibraryGrade(set.grade), set.title).toBe(true);
      expect(set.title.length).toBeLessThanOrEqual(LIVE_QUIZ_LIMITS.titleMax);
      expect(set.questions, set.title).toHaveLength(10);
      expect(titles.has(set.title), `duplicate title ${set.title}`).toBe(false);
      titles.add(set.title);
    }
  });

  it("every question survives the app's own checks unchanged", () => {
    for (const set of samples) {
      const read = questionsFromJson(set.questions);
      expect(read, set.title).toHaveLength(set.questions.length);
      set.questions.forEach((question, index) => {
        const where = `${set.title} #${index + 1}`;
        expect(new Set(question.choices).size, `${where}: choices are different`).toBe(question.choices.length);
        expect(question.answer, where).toBeLessThan(question.choices.length);
        if ("pic" in question) expect(isPicture(question.pic), `${where}: picture`).toBe(true);
        expect(cleanQuestion(read[index]), where).toEqual(cleanQuestion(question as Parameters<typeof cleanQuestion>[0]));
      });
    }
  });

  it("do not always put the answer in the same place", () => {
    for (const set of samples) {
      const places = new Set(set.questions.map((question) => question.answer));
      expect(places.size, set.title).toBeGreaterThan(1);
    }
  });
});
