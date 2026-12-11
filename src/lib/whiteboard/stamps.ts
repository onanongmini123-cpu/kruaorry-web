import type { StampKind } from "./model";

/*
 * Letters and symbols to place on the board (ตัวอักษรและสัญลักษณ์). Thai vowels and tone marks
 * that sit above or below a letter are drawn so they land exactly on a consonant (see
 * WhiteboardEngine.pieceElement: draw "อ" + the mark, then cut the "อ" out).
 */

const THAI_CONSONANTS = [..."กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ"];
const THAI_VOWELS = ["ะ", "า", "ิ", "ี", "ึ", "ื", "ุ", "ู", "เ", "แ", "โ", "ไ", "ใ", "ั", "ำ", "็", "ฤ", "ฦ"];
const THAI_TONES = ["่", "้", "๊", "๋", "์"];
const SIGNS = [..."+−×÷=<>%.()"];

/** A combining mark that sits above or below a consonant (drawn on its own canvas). */
export const COMBINING_MARK = /[ัิ-ฺ็-๎]/;

export type StampTabId = "consonants" | "vowels" | "tones" | "lower" | "upper" | "digits" | "thaiDigits" | "pictures" | "units";

export interface StampTab {
  id: StampTabId;
  label: { th: string; en: string };
  items: readonly (readonly [string, StampKind])[];
}

const mark = (chars: readonly string[], kind: StampKind) => chars.map((ch) => [ch, kind] as const);

export const STAMP_TABS: readonly StampTab[] = [
  { id: "consonants", label: { th: "พยัญชนะ", en: "Consonants" }, items: mark(THAI_CONSONANTS, "c") },
  { id: "vowels", label: { th: "สระ", en: "Vowels" }, items: mark(THAI_VOWELS, "v") },
  { id: "tones", label: { th: "วรรณยุกต์", en: "Tone marks" }, items: mark(THAI_TONES, "t") },
  { id: "lower", label: { th: "abc", en: "abc" }, items: [..."abcdefghijklmnopqrstuvwxyz"].map((ch) => [ch, "aeiou".includes(ch) ? "v" : "c"] as const) },
  { id: "upper", label: { th: "ABC", en: "ABC" }, items: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((ch) => [ch, "AEIOU".includes(ch) ? "v" : "c"] as const) },
  { id: "digits", label: { th: "123", en: "123" }, items: [...mark([..."0123456789"], "c"), ...mark(SIGNS, "v")] },
  { id: "thaiDigits", label: { th: "๑๒๓", en: "๑๒๓" }, items: [...mark([..."๐๑๒๓๔๕๖๗๘๙"], "c"), ...mark(SIGNS, "v")] },
  {
    id: "pictures",
    label: { th: "ภาพวิทย์", en: "Science pictures" },
    items: mark(["🌱", "🌳", "🌸", "🐛", "🦋", "🐸", "🐟", "🐦", "🐔", "🥚", "☀️", "💧", "☁️", "🌧️", "🔥", "🧲", "💡", "🔋", "🌍", "🌙", "⭐", "🪨", "🧊", "🌡️"], "e"),
  },
  {
    id: "units",
    label: { th: "หน่วย/ลูกศร", en: "Units/arrows" },
    items: [...mark(["→", "←", "⇄", "↑", "↓", "°C", "cm", "m", "g", "kg", "mL", "L"], "c"), ["วินาที", "c"], ["นาที", "c"]],
  },
];

/** Where the nth placed letter goes (rows of 8 from the top left), like the prototype. */
export function stampSpot(count: number): { x: number; y: number } {
  return { x: 0.06 + (count % 8) * 0.11, y: 0.14 + (Math.floor(count / 8) % 5) * 0.17 };
}
