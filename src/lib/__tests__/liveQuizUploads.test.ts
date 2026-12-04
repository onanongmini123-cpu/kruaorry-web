import { describe, expect, it } from "vitest";
import { cleanQuestion, questionsFromJson, readSnapshot, type LiveQuestion } from "@/lib/liveQuiz";
import { homeworkQuestionsFromJson } from "@/lib/liveQuizHomework";
import { coverFromQuestions } from "@/lib/liveQuizLibrary";
import { pictureUsage, picturesInQuestion, quotaLeft } from "@/lib/liveQuizMedia";
import { isMediaPath, mediaUrl } from "@/lib/liveQuizMediaPath";
import { cardPairs } from "@/lib/liveQuizModes";

const A = "q/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
const B = "q/7c9e6679-7425-40de-944b-e07fc1f90ae7.jpg";
const C = "q/16fd2706-8baf-433b-82eb-8c7fada847da.webp";

describe("picture paths (075)", () => {
  it("accepts only our opaque names", () => {
    expect(isMediaPath(A)).toBe(true);
    expect(isMediaPath(B)).toBe(true);
    for (const bad of [
      "https://example.com/a.png",
      "q/0f8fad5b-d9cb-469f-a165-70867728950e.png",
      "q/../0f8fad5b-d9cb-469f-a165-70867728950e.webp",
      "0f8fad5b-d9cb-469f-a165-70867728950e.webp",
      "q/0F8FAD5B-D9CB-469F-A165-70867728950E.webp",
      "q/0f8fad5b-d9cb-169f-a165-70867728950e.webp",
      null,
      42,
    ]) expect(isMediaPath(bad)).toBe(false);
  });

  it("builds the public address and nothing for outside links", () => {
    const before = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co/";
    try {
      expect(mediaUrl(A)).toBe(`https://abc.supabase.co/storage/v1/object/public/live-quiz-media/${A}`);
      expect(mediaUrl("javascript:alert(1)")).toBeNull();
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = before;
    }
  });
});

describe("questions with pictures", () => {
  const base: LiveQuestion = { text: " ผลไม้อะไร ", choices: ["apple", "", "grapes", " banana "], answer: 3, seconds: 20 };

  it("keeps choice pictures next to their choices when empty choices are dropped", () => {
    const cleaned = cleanQuestion({ ...base, img: A, cover: true, pic: "🍎", imgs: [B, C, null, A] });
    expect(cleaned.choices).toEqual(["apple", "grapes", "banana"]);
    expect(cleaned.answer).toBe(2);
    expect(cleaned.imgs).toEqual([B, null, A]);
    expect(cleaned.img).toBe(A);
    expect(cleaned.cover).toBe(true);
    expect(cleaned.pic).toBeUndefined();
  });

  it("drops bad pictures and an all-empty picture list", () => {
    const cleaned = cleanQuestion({ ...base, img: "https://evil.example/x.png", pic: "🍎", imgs: ["x", null, null, null], cover: true });
    expect(cleaned.img).toBeUndefined();
    expect(cleaned.cover).toBeUndefined();
    expect(cleaned.pic).toBe("🍎");
    expect(cleaned.imgs).toBeUndefined();
  });

  it("reads saved rows defensively: aligned pictures, one cover", () => {
    const read = questionsFromJson([
      { text: "a", choices: ["x", "y", "z"], answer: 0, seconds: 20, img: A, cover: true, imgs: [B, "bad"] },
      { text: "b", choices: ["x", "y"], answer: 1, seconds: 20, img: C, cover: true },
      { text: "c", choices: ["x", "y"], answer: 1, seconds: 20, img: "https://x.example/p.png", pic: "🐶" },
    ]);
    expect(read[0]).toMatchObject({ img: A, cover: true, imgs: [B, null, null] });
    expect(read[1].cover).toBeUndefined();
    expect(read[2].img).toBeUndefined();
    expect(read[2].pic).toBe("🐶");
  });

  it("refuses live snapshots carrying outside pictures", () => {
    const snapshot = (question: Record<string, unknown>) => ({ v: 1, phase: "question", roster: [], refused: [], title: "t", total: 1, max: 10, question: { i: 0, text: "q", choices: ["a", "b"], seconds: 20, remainingMs: 1000, ...question } });
    expect(readSnapshot(snapshot({ img: A, imgs: [B, null] }))).not.toBeNull();
    expect(readSnapshot(snapshot({ img: "https://x.example/a.png" }))).toBeNull();
    expect(readSnapshot(snapshot({ imgs: ["javascript:x", null] }))).toBeNull();
  });

  it("homework and card games carry the pictures", () => {
    const [hw] = homeworkQuestionsFromJson([{ text: "a", choices: ["x", "y"], img: A, imgs: [null, B], answer: 0 }], false);
    expect(hw).toEqual({ text: "a", choices: ["x", "y"], img: A, imgs: [null, B] });
    const [pair] = cardPairs([{ text: "a", choices: ["x", "y"], answer: 0, seconds: 20, img: A }]);
    expect(pair.img).toBe(A);
  });
});

describe("cover and my pictures", () => {
  const q = (img?: string, cover?: true): LiveQuestion => ({ text: "q", choices: ["a", "b"], answer: 0, seconds: 20, ...(img ? { img } : {}), ...(cover ? { cover } : {}) });

  it("uses the starred picture, else the first picture", () => {
    expect(coverFromQuestions([q(), q(A), q(B, true)])).toBe(B);
    expect(coverFromQuestions([q(), q(A), q(B)])).toBe(A);
    expect(coverFromQuestions([q()])).toBeNull();
  });

  it("counts sets per picture once each", () => {
    const usage = pictureUsage([
      { questions: [{ img: A, imgs: [A, B] }, { img: A }] },
      { questions: [{ imgs: [null, B] }] },
    ]);
    expect(usage.get(A)).toBe(1);
    expect(usage.get(B)).toBe(2);
    expect(usage.get(C)).toBeUndefined();
    expect(picturesInQuestion({ img: A, imgs: [null, B, "bad"] })).toEqual([A, B]);
  });

  it("quota left never goes below zero", () => {
    expect(quotaLeft({ used: 3, max: 10 })).toBe(7);
    expect(quotaLeft({ used: 12, max: 10 })).toBe(0);
    expect(quotaLeft(null)).toBe(0);
  });
});
