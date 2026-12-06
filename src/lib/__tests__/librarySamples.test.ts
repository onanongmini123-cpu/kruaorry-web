import { describe, expect, it } from "vitest";
import samples from "../../../scripts/library-samples/samples.json";
import samplesEnglish from "../../../scripts/library-samples/samples-en.json";
import { LIVE_QUIZ_LIMITS, cleanQuestion, isPicture, questionsFromJson } from "../liveQuiz";
import { isLibraryGrade, isLibrarySubject } from "../liveQuizLibrary";

type SampleSet = (typeof samples)[number];

const THAI = /[\u0E00-\u0E7F]/;
const hasThai = (set: SampleSet) => THAI.test(set.title) || set.questions.some((question) => THAI.test(question.text) || question.choices.some((choice) => THAI.test(choice)));

function checkSets(name: string, sets: readonly SampleSet[], count: number) {
  describe(name, () => {
    it(`are ${count} sets of 10 questions with a valid subject and grade`, () => {
      expect(sets).toHaveLength(count);
      const titles = new Set<string>();
      for (const set of sets) {
        expect(isLibrarySubject(set.subject), set.title).toBe(true);
        expect(isLibraryGrade(set.grade), set.title).toBe(true);
        expect(set.title.length).toBeLessThanOrEqual(LIVE_QUIZ_LIMITS.titleMax);
        expect(set.questions, set.title).toHaveLength(10);
        expect(titles.has(set.title), `duplicate title ${set.title}`).toBe(false);
        titles.add(set.title);
      }
    });

    it("every question survives the app's own checks unchanged", () => {
      for (const set of sets) {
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
      for (const set of sets) {
        const places = new Set(set.questions.map((question) => question.answer));
        expect(places.size, set.title).toBeGreaterThan(1);
      }
    });
  });
}

checkSets("library sample sets", samples, 30);
// 19 starter sets (5 ธ.ค. 15:57) + 12 more (ครูเลือก 5 ธ.ค. 20:40: อังกฤษ/คณิต/วิทย์/โลกรอบตัว+เทศกาล, ป.1–6)
checkSets("English starter sets", samplesEnglish as SampleSet[], 31);

describe("English starter sets (ครูเลือก 5 ธ.ค.: Claude ร่าง ครูตรวจ)", () => {
  it("are written in English only", () => {
    for (const set of samplesEnglish) expect(hasThai(set), set.title).toBe(false);
  });

  it("never reuse a Thai sample's title, so seeding both keeps both", () => {
    const thaiTitles = new Set(samples.map((set) => set.title));
    for (const set of samplesEnglish) expect(thaiTitles.has(set.title), set.title).toBe(false);
  });

  it("leave out lessons that only fit Thai classrooms", () => {
    expect(samplesEnglish.some((set) => set.subject === "thai")).toBe(false);
    // Social studies only as world geography (Continents & Oceans), nothing about one country's own lessons.
    expect(samplesEnglish.filter((set) => set.subject === "social").map((set) => set.title)).toEqual(["Continents & Oceans"]);
  });

  it("keep the first 19 sets as they are in the library (only add new ones after them)", () => {
    expect(samplesEnglish.slice(0, 19).map((set) => set.title)).toEqual([
      "Cute Animals", "Fruits & Colours", "My Family", "Prepositions: in, on, under", "Jobs", "Daily Routines", "Weather",
      "Past Simple: Irregular Verbs", "Counting 1–10", "Addition to 20", "2D Shapes", "Times Tables 2–5", "Telling the Time",
      "Fractions", "Our Body", "Parts of a Plant", "States of Matter", "The Solar System", "Primary Colours & Mixing",
    ]);
  });
});
