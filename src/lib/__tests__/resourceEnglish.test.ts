import { describe, expect, it } from "vitest";
import { inEnglish, isMissingEnglishColumns, parseResourceEnglish } from "../resourceEnglish";

const thai = { title: "รถไฟเรียงประโยค", meta: "เว็บเกมภาษาอังกฤษ", description: "เกมฝึกเรียงคำ", category: "ภาษาอังกฤษ", tags: ["เกม"] };

describe("resource English text (085)", () => {
  it("has English only when there is an English title", () => {
    expect(parseResourceEnglish({ title_en: null, meta_en: "x" })).toBeNull();
    expect(parseResourceEnglish({ title_en: "  " })).toBeNull();
    expect(parseResourceEnglish({ title_en: "Sentence Order Train", tags_en: "not a list" })).toEqual({
      title: "Sentence Order Train", meta: null, description: null, category: null, tags: [],
    });
  });

  it("shows English where there is some and Thai where there is none, and says which", () => {
    const english = { title: "Sentence Order Train", meta: "English web game", description: null, category: "English", tags: [] };
    expect(inEnglish({ ...thai, english })).toMatchObject({
      title: "Sentence Order Train", meta: "English web game", description: "เกมฝึกเรียงคำ", category: "English", tags: ["เกม"], inThai: false,
    });
    expect(inEnglish({ ...thai, english: null })).toMatchObject({ ...thai, inThai: true });
    expect(inEnglish(thai)).toMatchObject({ ...thai, inThai: true });
  });

  it("only treats a missing 085 column as 'no English yet'", () => {
    expect(isMissingEnglishColumns({ code: "42703", message: "column resource_catalog.title_en does not exist" })).toBe(true);
    expect(isMissingEnglishColumns({ code: "PGRST204", message: "Could not find the 'tags_en' column" })).toBe(true);
    expect(isMissingEnglishColumns({ code: "42703", message: "column resource_catalog.slug does not exist" })).toBe(false);
    expect(isMissingEnglishColumns({ code: "57014", message: "statement timeout on title_en" })).toBe(false);
    expect(isMissingEnglishColumns(null)).toBe(false);
  });
});
