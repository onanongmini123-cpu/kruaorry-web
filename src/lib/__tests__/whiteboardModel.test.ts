import { describe, expect, it } from "vitest";
import {
  coverRect,
  fitObjsToPaper,
  hitObj,
  imageIds,
  newPage,
  objRect,
  onCover,
  paperAspect,
  parseBoardState,
  placeImage,
  placeTemplate,
  placeText,
  roundPoints,
  toShares,
  type BoardObj,
} from "../whiteboard/model";
import { firstBoard, seedBoard } from "../whiteboard/seed";
import { EXPORT_SIZES, exportAspect, exportFileName, printPageSize, wrapLines } from "../whiteboard/export";
import { TEMPLATE_IDS, TEMPLATE_TABS, drawTemplate, templateSvg } from "../whiteboard/templates";
import { WHITEBOARD_TEXT } from "../whiteboard/text";

describe("whiteboard coordinates", () => {
  it("keeps x and w as shares of the width, y of the height, and an object's h of the width", () => {
    const obj = { x: 0.1, y: 0.2, w: 0.5, h: 0.25 };
    expect(objRect(obj, 1000, 500)).toEqual({ left: 100, top: 100, width: 500, height: 250 });
    // The same object on a taller paper keeps its shape (h follows the width).
    expect(objRect(obj, 1000, 1400)).toEqual({ left: 100, top: 280, width: 500, height: 250 });
  });

  it("measures a cover's y and h against the height", () => {
    expect(coverRect({ x: 0.1, y: 0.5, w: 0.2, h: 0.1 }, 1000, 500)).toEqual({ left: 100, top: 250, width: 200, height: 50 });
  });

  it("turns pixels into shares and never divides by zero", () => {
    expect(toShares(250, 100, 1000, 400)).toEqual([0.25, 0.25]);
    expect(toShares(10, 10, 0, 0)).toEqual([0, 0]);
  });

  it("finds the top-most object under a point, with a margin in pixels", () => {
    const objs: BoardObj[] = [
      { t: "clock", x: 0.1, y: 0.1, w: 0.3, h: 0.3 },
      { t: "box", x: 0.2, y: 0.2, w: 0.3, h: 0.1 },
    ];
    expect(hitObj(objs, 0.25, 0.25, 1000, 500)).toBe(1);
    expect(hitObj(objs, 0.12, 0.12, 1000, 500)).toBe(0);
    expect(hitObj(objs, 0.9, 0.9, 1000, 500)).toBe(-1);
    // 15 px left of the first object: missed without a margin, found with 22 px.
    expect(hitObj(objs, 0.085, 0.15, 1000, 500)).toBe(-1);
    expect(hitObj(objs, 0.085, 0.15, 1000, 500, 22)).toBe(0);
  });

  it("knows when a point is on an answer cover", () => {
    const covers = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }];
    expect(onCover(covers, 0.15, 0.15)).toBe(true);
    expect(onCover(covers, 0.5, 0.5)).toBe(false);
  });

  it("gives each paper its shape", () => {
    expect(paperAspect("wide")).toBeCloseTo(16 / 9);
    expect(paperAspect("a4p")).toBeCloseTo(210 / 297);
    expect(paperAspect("a3l")).toBeCloseTo(420 / 297);
  });
});

describe("fitObjsToPaper (changing the paper)", () => {
  it("shrinks an object that would run off the bottom and keeps its shape", () => {
    // On a wide paper (16:9) an object 0.5 wide and 0.5 high (of the width) starting at y 0.4
    // reaches 0.4 + 0.5 × 16/9 ≈ 1.29 of the height.
    const objs: BoardObj[] = [{ t: "clock", x: 0.1, y: 0.4, w: 0.5, h: 0.5 }];
    fitObjsToPaper(objs, "wide");
    const [o] = objs;
    expect(o.w / o.h).toBeCloseTo(1);
    expect(o.y + o.h * paperAspect("wide")).toBeLessThanOrEqual(0.9801);
  });

  it("never shrinks below 20 % and moves the object up instead", () => {
    const objs: BoardObj[] = [{ t: "clock", x: 0.1, y: 0.95, w: 0.5, h: 0.5 }];
    fitObjsToPaper(objs, "wide");
    expect(objs[0].w).toBeCloseTo(0.1);
    expect(objs[0].y).toBeGreaterThanOrEqual(0.02);
    expect(objs[0].y + objs[0].h * paperAspect("wide")).toBeLessThanOrEqual(0.9801);
  });

  it("moves an object back from the right edge", () => {
    const objs: BoardObj[] = [{ t: "box", x: 0.8, y: 0.1, w: 0.4, h: 0.1 }];
    fitObjsToPaper(objs, "a4p");
    expect(objs[0].x + objs[0].w).toBeLessThanOrEqual(0.98);
  });

  it("leaves an object that fits alone", () => {
    const objs: BoardObj[] = [{ t: "box", x: 0.1, y: 0.1, w: 0.3, h: 0.1 }];
    fitObjsToPaper(objs, "a4p");
    expect(objs[0]).toEqual({ t: "box", x: 0.1, y: 0.1, w: 0.3, h: 0.1 });
  });
});

describe("placing new things", () => {
  it("keeps a new template within 70 % of the paper's height", () => {
    const page = newPage("wide");
    const obj = placeTemplate(page, "th4b", 0.5, 1600, 900);
    expect(obj.h * 1600).toBeLessThanOrEqual(0.7 * 900 + 0.001);
    expect(obj.w / obj.h).toBeCloseTo(0.5);
  });

  it("centres new text with a small step per text box", () => {
    const page = newPage();
    const a = placeText(page, "ab", 0.05, "k");
    page.objs.push(a);
    const b = placeText(page, "ab", 0.05, "k");
    expect(a.x).toBeCloseTo((1 - a.w) / 2);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBeGreaterThan(a.y);
  });

  it("keeps a picture's shape and fits a tall picture into the paper", () => {
    const tall = placeImage("abcdef12", 0.5, 1600, 900);
    expect(tall.h).toBeCloseTo(tall.w / 0.5);
    expect(tall.h * 1600).toBeLessThanOrEqual(0.85 * 900 + 0.001);
  });
});

describe("first open", () => {
  it("is one blank page: full screen 16:9 with Thai handwriting lines", () => {
    const board = firstBoard();
    expect(board.pages).toHaveLength(1);
    expect(board.cur).toBe(0);
    expect(board.pages[0]).toEqual(newPage("wide", "th4"));
    expect(parseBoardState(JSON.parse(JSON.stringify(board)))).toEqual(board);
  });

  it("gives fresh sample pages each time, so adding them never shares objects with a board", () => {
    const a = seedBoard("th").pages;
    const b = seedBoard("th").pages;
    expect(a).toHaveLength(3);
    expect(a).toEqual(b);
    expect(a[0]).not.toBe(b[0]);
    expect(a[0].pieces).not.toBe(b[0].pieces);
  });
});

describe("parseBoardState", () => {
  it("accepts the sample board unchanged", () => {
    const seed = seedBoard("th");
    expect(parseBoardState(JSON.parse(JSON.stringify(seed)))).toEqual(seed);
    expect(seed.pages).toHaveLength(3);
  });

  it("drops what it does not understand and never trusts a picture id", () => {
    const state = parseBoardState({
      pages: [{
        paper: "nope",
        bg: "dot",
        strokes: [{ c: "x", w: 6, p: [[0.1, 0.1], ["a", 1]] }, { c: "v", w: 6, p: [] }],
        pieces: [{ ch: "ก", k: "c", x: 0.1, y: 0.1, s: 0.1 }, { ch: "" }],
        objs: [{ t: "_img", img: "../../etc", ar: 1, x: 0, y: 0, w: 0.2, h: 0.2 }, { t: "_txt", txt: "", fs: 0.05 }, { t: "clock", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }],
        covers: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2, o: true }],
        undo: ["s", "s", "p", "z"],
        shade: 5,
      }],
      cur: 9,
    });
    expect(state).not.toBeNull();
    const page = state!.pages[0];
    expect(page.paper).toBe("wide");
    expect(page.bg).toBe("dot");
    expect(page.strokes).toEqual([{ c: "k", w: 6, p: [[0.1, 0.1]] }]);
    expect(page.pieces).toHaveLength(1);
    expect(page.objs).toEqual([{ t: "clock", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }]);
    // Only as many undo steps as there are strokes and letters.
    expect(page.undo).toEqual(["s", "p"]);
    expect(page.shade).toBe(0.99);
    expect(state!.cur).toBe(0);
  });

  it("returns null for nothing usable", () => {
    expect(parseBoardState(null)).toBeNull();
    expect(parseBoardState({ pages: [] })).toBeNull();
    expect(parseBoardState("x")).toBeNull();
  });

  it("lists the picture ids still in use", () => {
    const state = seedBoard();
    state.pages[0].objs.push({ t: "_img", img: "abcdef12", ar: 1, x: 0, y: 0, w: 0.2, h: 0.2 });
    expect([...imageIds(state)]).toEqual(["abcdef12"]);
  });

  it("rounds stroke points to 4 decimals", () => {
    expect(roundPoints([[0.123456, 0.987654]])).toEqual([[0.1235, 0.9877]]);
  });
});

describe("saving and printing sizes", () => {
  it("makes A4 at 300 dpi and 16:9 at 1920 × 1080, in the paper's shape", () => {
    expect(EXPORT_SIZES.a4p).toEqual([2480, 3508]);
    expect(EXPORT_SIZES.a4l).toEqual([3508, 2480]);
    expect(EXPORT_SIZES.wide).toEqual([1920, 1080]);
    for (const paper of ["wide", "a4p", "a4l", "a3p", "a3l"] as const) expect(Number.isNaN(exportAspect(paper))).toBe(false);
  });

  it("prints on the paper it was made for (16:9 on A4 landscape)", () => {
    expect(printPageSize("a4p")).toBe("A4 portrait");
    expect(printPageSize("a3l")).toBe("A3 landscape");
    expect(printPageSize("wide")).toBe("A4 landscape");
  });

  it("names the file after the page and the day", () => {
    expect(exportFileName(2, new Date(2026, 11, 11))).toBe("kruaorry-whiteboard-p2-20261211.png");
  });

  it("wraps text between words, and breaks a word that is too long", () => {
    const g = { measureText: (s: string) => ({ width: [...s].length * 10 }) as TextMetrics };
    expect(wrapLines(g, "ab cd ef", 50)).toEqual(["ab cd", "ef"]);
    expect(wrapLines(g, "abcdefghij", 40)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapLines(g, "a\nb", 100)).toEqual(["a", "b"]);
  });
});

describe("templates", () => {
  it("draws every listed template and background", () => {
    for (const id of TEMPLATE_IDS) expect(drawTemplate(id, 320, 200).length, id).toBeGreaterThan(0);
    for (const bg of ["th4", "en4", "grid", "dot"]) expect(drawTemplate(bg, 320, 200).length, bg).toBeGreaterThan(0);
    expect(drawTemplate("blank", 320, 200)).toBe("");
  });

  it("has the prototype's three tabs", () => {
    expect(TEMPLATE_TABS.map((tab) => tab.length)).toEqual([11, 12, 6]);
  });

  it("makes a standalone SVG", () => {
    expect(templateSvg("clock", 100, 100)).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  });
});

describe("words", () => {
  it("uses the agreed Thai title and description", () => {
    expect(WHITEBOARD_TEXT.th.pageTitle).toBe("ไวท์บอร์ดออนไลน์สำหรับครู ฟรี | KruAorry");
    expect(WHITEBOARD_TEXT.th.pageDescription).toBe("กระดานสอนหน้าห้อง เขียนได้ทั้งไทย อังกฤษ คณิต วิทย์ แทรกตารางหลักเลข นาฬิกา วัฏจักร ปิดคำตอบ ม่าน จับเวลา ใช้ฟรีสำหรับสมาชิก");
  });

  it("has every Thai word in English too", () => {
    expect(Object.keys(WHITEBOARD_TEXT.en).sort()).toEqual(Object.keys(WHITEBOARD_TEXT.th).sort());
  });
});
