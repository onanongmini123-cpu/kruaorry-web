import localFont from "next/font/local";

// Sarabun Bold, the board's handwriting-style font (SIL Open Font License, src/fonts/README.md).
// Only the whiteboard loads it. Two files tied to Thai and Latin letters, like the site fonts.
export const sarabunLatin = localFont({
  src: "../../fonts/sarabun-latin-700.woff2",
  weight: "700",
  variable: "--font-sarabun-latin",
  display: "swap",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

export const sarabunThai = localFont({
  src: "../../fonts/sarabun-thai-700.woff2",
  weight: "700",
  variable: "--font-sarabun-thai",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+02D7, U+0303, U+0331, U+0E01-0E5B, U+200C-200D, U+25CC" }],
});

export const SARABUN_CLASSES = `${sarabunLatin.variable} ${sarabunThai.variable}`;

/** The board font for canvases (letters, saved pictures): Sarabun, then the system's Thai font. */
export const BOARD_FONT = `${sarabunLatin.style.fontFamily}, ${sarabunThai.style.fontFamily}, Tahoma, sans-serif`;
