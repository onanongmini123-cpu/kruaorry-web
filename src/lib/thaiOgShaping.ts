import glyphMap from "./thaiOgGlyphs.json";

/*
 * Link-preview images (next/og) draw every glyph where the font's default puts it, without the
 * font's Thai mark rules, so a tone mark over an upper vowel or a tall consonant (ป ฝ ฟ ฬ)
 * lands on top of something else. Anuphan already carries the moved glyphs those rules pick;
 * scripts/og-font/build_og_font.py gives them private-use code points in
 * src/fonts/og/anuphan-og-thai-700.ttf. This file does what the font's rules (GSUB ccmp +
 * rlig) would do and swaps in those code points. Only for text drawn with that font.
 */

const TONES = new Set(["่", "้", "๊", "๋", "์"]);
const LIG_TONES = new Set(["่", "้", "๊", "๋"]);
const LOWER = new Set(["ุ", "ู", "ฺ"]);
const NIKHAHIT = "ํ";
const SARA_AM = "ำ";
const SARA_AA = "า";
const UPPER_VOWELS = ["ั", "็", "ิ", "ี", "ึ", "ื"];
const TALL = new Set(["ป", "ฝ", "ฟ"]);

/** A glyph in the run: the character itself, or the name of one of the font's alternate glyphs. */
type Token = string;

const name = (char: string) => `uni${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
const isLig = (token: Token) => token.startsWith("lig:");
const ligName = (tone: string) => `uni0E4D${name(tone).slice(3)}`;

const narrowable = new Set([...UPPER_VOWELS, ...TONES, NIKHAHIT]);
const fNarrowable = new Set(["ั", ...TONES, "็", NIKHAHIT]);
const afterUpper = new Set([
  ...UPPER_VOWELS, ...UPPER_VOWELS.map((c) => `${c}.narrow`), ...TONES, "๎", NIKHAHIT, `${NIKHAHIT}.narrow`,
]);
const takesShortBase = new Set(["ญ", "ฎ", "ฏ", "ฐ", "ฤ", "ฦ"]);
const BASE_ALT: Record<string, string> = {
  "ญ": "uni0E0D.less", "ฎ": "uni0E0E.short", "ฏ": "uni0E0F.short",
  "ฐ": "uni0E10.less", "ฤ": "uni0E24.short", "ฦ": "uni0E26.short",
};
const SHORT_WITH_SMALL_LOWER = new Set(["uni0E0E.short", "uni0E0F.short", "uni0E24.short", "uni0E26.short"]);
const LO_HIGH_MARKS = new Set(["ั", ...TONES, "็", "๎", ...UPPER_VOWELS.slice(2), NIKHAHIT]);

const isNarrow = (token: Token) => token.endsWith(".narrow");

function shapeRun(chars: string[]): Token[] {
  // ccmp 1: sara am = nikhahit + sara aa.
  const split: Token[] = [];
  for (const char of chars) {
    if (char === SARA_AM) split.push(NIKHAHIT, SARA_AA);
    else split.push(char);
  }
  // ccmp 2: tone + nikhahit (either order) = one ligature glyph.
  const glyphs: Token[] = [];
  for (let i = 0; i < split.length; i += 1) {
    const a = split[i];
    const b = split[i + 1];
    if (b !== undefined && ((LIG_TONES.has(a) && b === NIKHAHIT) || (a === NIKHAHIT && LIG_TONES.has(b)))) {
      glyphs.push(`lig:${LIG_TONES.has(a) ? a : b}`);
      i += 1;
    } else {
      glyphs.push(a);
    }
  }
  // ccmp 3: the font's contextual rules, one position at a time, first rule that fits.
  for (let i = 0; i < glyphs.length; i += 1) {
    const g = glyphs[i];
    const prev = glyphs[i - 1];
    const prev2 = glyphs[i - 2];
    const next = glyphs[i + 1];
    if (takesShortBase.has(g) && next !== undefined && LOWER.has(next)) glyphs[i] = BASE_ALT[g];
    else if (LOWER.has(g) && prev !== undefined && SHORT_WITH_SMALL_LOWER.has(prev)) glyphs[i] = `${g}.small`;
    else if (TONES.has(g) && prev !== undefined && afterUpper.has(prev)) glyphs[i] = `${g}.small`;
    else if (g === "ฬ" && next !== undefined && (LO_HIGH_MARKS.has(next) || isLig(next))) glyphs[i] = "uni0E2C.short";
    else if (prev === "ฟ" && fNarrowable.has(g)) glyphs[i] = `${g}.narrow`;
    else if ((prev === "ป" || prev === "ฝ" || prev === "uni0E2C.short") && narrowable.has(g)) glyphs[i] = `${g}.narrow`;
    else if (isLig(g) && prev !== undefined && (TALL.has(prev) || prev === "uni0E2C.short")) glyphs[i] = `${g}.narrow`;
    else if (TONES.has(g) && prev !== undefined && TONES.has(prev.replace(".narrow", "")) && isNarrow(prev)) glyphs[i] = `${g}.small`;
    else if (TONES.has(g) && prev !== undefined && LOWER.has(prev) && prev2 !== undefined && TALL.has(prev2)) glyphs[i] = `${g}.narrow`;
    else if (UPPER_VOWELS.includes(g) && prev !== undefined && isNarrow(prev) && UPPER_VOWELS.includes(prev.replace(".narrow", ""))) glyphs[i] = `${g}.narrow`;
  }
  // A small tone mark stacked on a narrow mark moves left with it (the font does this by positioning).
  for (let i = 1; i < glyphs.length; i += 1) {
    if (glyphs[i].endsWith(".small") && TONES.has(glyphs[i][0]) && isNarrow(glyphs[i - 1])) glyphs[i] = `${glyphs[i]}.narrow`;
  }
  // rlig: ฤๅ ฦๅ.
  const out: Token[] = [];
  for (let i = 0; i < glyphs.length; i += 1) {
    if ((glyphs[i] === "ฤ" || glyphs[i] === "ฦ") && glyphs[i + 1] === "ๅ") {
      out.push(`${name(glyphs[i])}0E45`);
      i += 1;
    } else {
      out.push(glyphs[i]);
    }
  }
  return out;
}

const CODES: Record<string, string> = Object.fromEntries([
  ...Object.entries(glyphMap.glyphs).map(([glyph, code]) => [glyph, String.fromCodePoint(parseInt(code, 16))]),
  ...Object.entries(glyphMap.composites)
    .filter((entry): entry is [string, { base: string; code: string }] => typeof entry[1] === "object")
    .map(([glyph, spec]) => [glyph, String.fromCodePoint(parseInt(spec.code, 16))]),
]);

function tokenText(token: Token): string {
  if (token.length === 1) return token;
  // "่.small" style tokens are named from their character; ligatures from the tone.
  let glyph: string;
  if (isLig(token)) {
    const [, rest] = token.split(":");
    const tone = rest[0];
    glyph = `${ligName(tone)}${rest.slice(1)}`;
  } else if (token.startsWith("uni")) {
    glyph = token;
  } else {
    glyph = `${name(token[0])}${token.slice(1)}`;
  }
  const code = CODES[glyph];
  if (code) return code;
  // No alternate in the font (should not happen): keep the plain character.
  return isLig(token) ? `${token.split(":")[1][0]}${NIKHAHIT}` : token.startsWith("uni") ? String.fromCodePoint(parseInt(token.slice(3, 7), 16)) : token[0];
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}⃣︎️‍]/gu;

/** Emoji are dropped: the image renderer would fetch them from the internet at draw time. */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI, "").replace(/\s+/g, " ").trim();
}

const ZWSP = "\u200B";
const thaiWords = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("th", { granularity: "word" }) : null;

/** Thai has no spaces between words; a zero-width space (which the font has) lets the renderer wrap there. */
function markWordBreaks(text: string): string {
  if (!thaiWords) return text;
  let out = "";
  let prevThai = false;
  for (const { segment } of thaiWords.segment(text)) {
    const thai = /[\u0E01-\u0E5B]/.test(segment);
    if (thai && prevThai) out += ZWSP;
    out += segment;
    prevThai = thai;
  }
  return out;
}

/** Text ready for the link-preview font: emoji removed, Thai marks swapped for the font's placed glyphs. */
export function shapeThaiForOg(text: string): string {
  const chars = Array.from(markWordBreaks(stripEmoji(text)));
  let result = "";
  let run: string[] = [];
  const flush = () => {
    if (run.length) result += shapeRun(run).map(tokenText).join("");
    run = [];
  };
  for (const char of chars) {
    const code = char.codePointAt(0)!;
    if (code >= 0x0e01 && code <= 0x0e5b) run.push(char);
    else {
      flush();
      result += char;
    }
  }
  flush();
  return result;
}
