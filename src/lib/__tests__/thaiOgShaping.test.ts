import { describe, expect, it } from "vitest";
import glyphMap from "../thaiOgGlyphs.json";
import { shapeThaiForOg, stripEmoji } from "../thaiOgShaping";

const pua = (hex: string) => String.fromCodePoint(parseInt(hex, 16));
const ZWSP = "​";

describe("shapeThaiForOg", () => {
  it("leaves words without stacked marks alone", () => {
    expect(shapeThaiForOg("แม่สี")).toBe("แม่สี");
    expect(shapeThaiForOg("ไม้")).toBe("ไม้");
    expect(shapeThaiForOg("ผู้")).toBe("ผู้");
  });

  it("raises a tone mark that sits on an upper vowel", () => {
    expect(shapeThaiForOg("ที่")).toBe(`ที${pua("E030")}`);
    expect(shapeThaiForOg("นี้")).toBe(`นี${pua("E031")}`);
    expect(shapeThaiForOg("กิ๊")).toBe(`กิ${pua("E032")}`);
  });

  it("moves marks left over the tall consonants ป ฝ ฬ", () => {
    expect(shapeThaiForOg("ป่")).toBe(`ป${pua("E020")}`);
    expect(shapeThaiForOg("ปี่")).toBe(`ป${pua("E013")}${pua("E040")}`);
    expect(shapeThaiForOg("ฝั่ง")).toBe(`ฝ${pua("E010")}${pua("E040")}ง`);
    expect(shapeThaiForOg("ฬ่")).toBe(`${pua("E007")}${pua("E020")}`);
  });

  it("follows the font for ฟ: tone marks move, sara i and ii stay", () => {
    expect(shapeThaiForOg("ฟ้า")).toBe(`ฟ${pua("E021")}า`);
    expect(shapeThaiForOg("ฟี่")).toBe(`ฟี${pua("E030")}`);
  });

  it("joins a tone mark with the circle of sara am", () => {
    expect(shapeThaiForOg("น้ำ")).toBe(`น${pua("E061")}า`);
    expect(shapeThaiForOg("ป้ำ")).toBe(`ป${pua("E065")}า`);
    expect(shapeThaiForOg("คำ")).toBe("คํา");
  });

  it("moves a tone mark left after a lower vowel under ป ฝ ฟ", () => {
    expect(shapeThaiForOg("ปุ่ม")).toBe(`ปุ${pua("E020")}ม`);
  });

  it("drops the tail of ญ ฐ and lowers vowels under ฎ ฏ", () => {
    expect(shapeThaiForOg("ญุ")).toBe(`${pua("E001")}ุ`);
    expect(shapeThaiForOg("ฐุ")).toBe(`${pua("E004")}ุ`);
    expect(shapeThaiForOg("ฎุ")).toBe(`${pua("E002")}${pua("E050")}`);
  });

  it("uses the ligature for ฤๅ", () => {
    expect(shapeThaiForOg("ฤๅษี")).toBe(`${pua("E070")}ษี`);
  });

  it("marks word breaks so long Thai names can wrap", () => {
    const shaped = shapeThaiForOg("ภาษาไทยที่ยาวมาก");
    expect(shaped.split(ZWSP).length).toBeGreaterThan(2);
    expect(shaped.replaceAll(ZWSP, "")).toBe(shapeThaiForOg("ภาษา") + "ไทย" + `ที${pua("E030")}` + "ยาวมาก");
  });

  it("keeps Latin, numbers and spaces as they are", () => {
    expect(shapeThaiForOg("Fruits 10 ข้อ")).toBe("Fruits 10 ข้อ");
  });

  it("removes emoji (the renderer would fetch them from the internet)", () => {
    expect(stripEmoji("🎨 ศิลปะ ✨")).toBe("ศิลปะ");
    expect(shapeThaiForOg("👩‍🏫 ครู 1️⃣")).toBe("ครู 1");
  });
});

describe("thaiOgGlyphs.json", () => {
  it("gives every alternate glyph its own private-use code point", () => {
    const codes = [
      ...Object.values(glyphMap.glyphs),
      ...Object.entries(glyphMap.composites).filter(([name]) => !name.startsWith("_")).map(([, spec]) => (spec as { code: string }).code),
    ];
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      const value = parseInt(code, 16);
      expect(value).toBeGreaterThanOrEqual(0xe000);
      expect(value).toBeLessThanOrEqual(0xf8ff);
    }
  });
});
