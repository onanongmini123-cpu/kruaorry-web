import { newPage, type BoardState, type Page } from "./model";

/** A member's very first board: one blank page (full screen 16:9 · Thai handwriting lines). */
export function firstBoard(): BoardState {
  return { v: 1, pages: [newPage("wide", "th4")], cur: 0 };
}

/**
 * The sample pages that "✨ ดูตัวอย่าง" adds, like the prototype: มา/มี + a clock · a cycle and a
 * place-value chart · two questions with an answer cover and a shade.
 */
export function seedBoard(lang: "th" | "en" = "th"): BoardState {
  const first = newPage("wide", "th4");
  first.pieces = [
    { ch: "ม", k: "c", x: 0.06, y: 0.11, s: 0.11 },
    { ch: "า", k: "v", x: 0.14, y: 0.11, s: 0.11 },
    { ch: "ม", k: "c", x: 0.3, y: 0.11, s: 0.11 },
    { ch: "ี", k: "v", x: 0.3, y: 0.11, s: 0.11 },
    { ch: "ม", k: "c", x: 0.06, y: 0.52, s: 0.11, f: 1 },
    { ch: "า", k: "v", x: 0.14, y: 0.52, s: 0.11, f: 1 },
  ];
  first.objs = [{ t: "clock", x: 0.66, y: 0.42, w: 0.24, h: 0.24 }];

  const second = newPage("a4p", "blank");
  second.objs = [
    { t: "cycle", x: 0.05, y: 0.03, w: 0.9, h: 0.62 },
    { t: "place", x: 0.05, y: 0.53, w: 0.9, h: 0.58 },
  ];

  const third: Page = newPage("a4l", "blank");
  const q = lang === "en"
    ? ["1)  25 + 17 = ?", "Answer  42", "2)  What do plants use to make food?", "Sunlight, water and carbon dioxide"]
    : ["ข้อ 1)  25 + 17 = ?", "ตอบ  42", "ข้อ 2)  พืชใช้อะไรในการสร้างอาหาร?", "แสงแดด น้ำ และแก๊สคาร์บอนไดออกไซด์"];
  third.objs = [
    { t: "_txt", x: 0.05, y: 0.06, w: 0.7, h: 0.1, txt: q[0], fs: 0.06, c: "k" },
    { t: "_txt", x: 0.08, y: 0.27, w: 0.4, h: 0.1, txt: q[1], fs: 0.06, c: "v" },
    { t: "_txt", x: 0.05, y: 0.5, w: 0.9, h: 0.1, txt: q[2], fs: 0.05, c: "k" },
    { t: "_txt", x: 0.08, y: 0.7, w: 0.88, h: 0.1, txt: q[3], fs: 0.05, c: "t" },
  ];
  third.covers = [{ x: 0.06, y: 0.24, w: 0.38, h: 0.19 }];
  third.shade = 0.64;

  return { v: 1, pages: [first, second, third], cur: 0 };
}
