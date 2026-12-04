import { describe, expect, it } from "vitest";
import { cleanQuestion, questionsFromJson, readSnapshot, type LiveQuestion } from "@/lib/liveQuiz";
import { homeworkQuestionsFromJson } from "@/lib/liveQuizHomework";
import { pictureUsage, picturesInQuestion } from "@/lib/liveQuizMedia";
import { isMediaPath, isSoundPath, mediaKind, mediaUrl, soundUrl } from "@/lib/liveQuizMediaPath";
import { cardPairs } from "@/lib/liveQuizModes";
import { encodeMp3, floatToInt16, normalizeGain, trimSilence } from "@/lib/soundEncode";

const S1 = "q/1b4e28ba-2fa1-41d2-883f-0016d3cca427.mp3";
const S2 = "q/6fa459ea-ee8a-4ca4-894e-db77e160355e.mp3";
const P1 = "q/0f8fad5b-d9cb-469f-a165-70867728950e.webp";

describe("sound paths (076)", () => {
  it("accepts only our .mp3 names and keeps pictures and sounds apart", () => {
    expect(isSoundPath(S1)).toBe(true);
    expect(isMediaPath(S1)).toBe(false);
    expect(isSoundPath(P1)).toBe(false);
    expect(mediaKind(S1)).toBe("sound");
    expect(mediaKind(P1)).toBe("picture");
    for (const bad of ["https://x.example/a.mp3", "q/1b4e28ba-2fa1-41d2-883f-0016d3cca427.MP3", "q/1b4e28ba-2fa1-41d2-883f-0016d3cca427.wav", "q/../a.mp3", null]) {
      expect(isSoundPath(bad)).toBe(false);
      expect(mediaKind(bad)).toBeNull();
    }
  });

  it("builds public addresses only for the right kind", () => {
    const before = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
    try {
      expect(soundUrl(S1)).toBe(`https://abc.supabase.co/storage/v1/object/public/live-quiz-media/${S1}`);
      expect(soundUrl(P1)).toBeNull();
      expect(mediaUrl(S1)).toBeNull();
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = before;
    }
  });
});

describe("questions with sounds", () => {
  const base: LiveQuestion = { text: "ได้ยินคำว่าอะไร", choices: ["cat", "", "cut", "cap"], answer: 2, seconds: 20 };

  it("keeps choice sounds next to their choices and listen only with a sound", () => {
    const cleaned = cleanQuestion({ ...base, snd: S1, listen: true, snds: [S2, S1, null, "x"] });
    expect(cleaned.choices).toEqual(["cat", "cut", "cap"]);
    expect(cleaned.snds).toEqual([S2, null, null]);
    expect(cleaned.snd).toBe(S1);
    expect(cleaned.listen).toBe(true);
    const noSound = cleanQuestion({ ...base, listen: true, snd: P1, snds: [null, null, null, null] });
    expect(noSound.snd).toBeUndefined();
    expect(noSound.listen).toBeUndefined();
    expect(noSound.snds).toBeUndefined();
  });

  it("reads saved rows defensively", () => {
    const [q1, q2] = questionsFromJson([
      { text: "a", choices: ["x", "y"], answer: 0, seconds: 20, snd: S1, listen: true, snds: [null, S2] },
      { text: "b", choices: ["x", "y"], answer: 1, seconds: 20, snd: "https://evil.example/a.mp3", listen: true, snds: ["nope", null] },
    ]);
    expect(q1).toMatchObject({ snd: S1, listen: true, snds: [null, S2] });
    expect(q2.snd).toBeUndefined();
    expect(q2.listen).toBeUndefined();
    expect(q2.snds).toBeUndefined();
  });

  it("homework questions carry sounds", () => {
    const [q] = homeworkQuestionsFromJson([{ text: "a", choices: ["x", "y"], snd: S1, listen: true, snds: [S2, null] }], false);
    expect(q).toMatchObject({ snd: S1, listen: true, snds: [S2, null] });
  });

  it("flash cards keep the question sound", () => {
    const [pair] = cardPairs([{ ...base, choices: ["cat", "cut"], answer: 1, snd: S1, listen: true }]);
    expect(pair).toMatchObject({ snd: S1, listen: true, back: "cut" });
  });

  it("live snapshots refuse anything but our sound names", () => {
    const snapshot = { v: 1, phase: "question", roster: [], refused: [], title: "t", total: 1, max: 10, question: { i: 0, text: "a", choices: ["x", "y"], seconds: 20, remainingMs: 1000, snd: S1, snds: [null, S2], listen: true } };
    expect(readSnapshot(snapshot)?.question?.snd).toBe(S1);
    expect(readSnapshot({ ...snapshot, question: { ...snapshot.question, snd: "https://evil.example/a.mp3" } })).toBeNull();
    expect(readSnapshot({ ...snapshot, question: { ...snapshot.question, snds: ["x", null] } })).toBeNull();
    expect(readSnapshot({ ...snapshot, question: { ...snapshot.question, listen: "yes" } })).toBeNull();
  });

  it("counts sounds in 'used in n sets' together with pictures", () => {
    expect(picturesInQuestion({ img: P1, snd: S1, snds: [S2, null] })).toEqual([P1, S1, S2]);
    const usage = pictureUsage([
      { questions: [{ snd: S1 }, { snd: S1, snds: [S2, null] }] },
      { questions: [{ img: P1, snds: [S1, null] }] },
    ]);
    expect(usage.get(S1)).toBe(2);
    expect(usage.get(S2)).toBe(1);
    expect(usage.get(P1)).toBe(1);
  });
});

describe("sound encoding helpers", () => {
  it("cuts the quiet start and end but keeps a short pad", () => {
    const rate = 1000;
    const samples = new Float32Array(3000);
    for (let index = 1000; index < 2000; index += 1) samples[index] = 0.5;
    expect(trimSilence(samples, rate, 0.015, 0.1)).toEqual([900, 2100]);
    expect(trimSilence(new Float32Array(100), rate)).toEqual([0, 0]);
  });

  it("evens the volume (at most x4) and converts to 16-bit", () => {
    expect(normalizeGain(Float32Array.from([0.1, -0.2]))).toBe(4);
    expect(normalizeGain(Float32Array.from([0.89, 0]))).toBeCloseTo(1);
    expect(Array.from(floatToInt16(Float32Array.from([1, -1, 0, 2])))).toEqual([32767, -32768, 0, 32767]);
  });

  it("encodes a small mono MP3 (about 180 kB for 30 s)", async () => {
    const rate = 22050;
    const samples = new Int16Array(rate * 2);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.round(8000 * Math.sin((index * 2 * Math.PI * 440) / rate));
    const bytes = await encodeMp3(samples, rate, 48);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xe0).toBe(0xe0);
    const perSecond = bytes.length / 2;
    expect(perSecond * 30).toBeLessThan(250 * 1024);
    expect(perSecond).toBeGreaterThan(4000);
  });
});
