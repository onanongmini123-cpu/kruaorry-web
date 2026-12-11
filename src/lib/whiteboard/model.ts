/*
 * ไวท์บอร์ดครู (/whiteboard): the board's data, kept in the browser only (รอบ 1: no database).
 *
 * Every position is stored as a share of the paper, so a board looks the same on any screen and
 * after the paper size changes:
 *   - x and w are shares of the paper's width, y is a share of its height;
 *   - an inserted object's h (template, text, picture) is a share of the paper's WIDTH, so its
 *     shape never changes with the paper's height;
 *   - a cover (ปิดคำตอบ) uses shares of the height for y and h, like the shade (ม่าน).
 * The prototype (docs/whiteboard/prototype-v4.7.html) uses the same rules.
 */

export type PenColor = "c" | "v" | "t" | "k";
export type PaperId = "wide" | "a4p" | "a4l" | "a3p" | "a3l";
export type LineId = "blank" | "th4" | "en4" | "grid" | "dot";
export type StampKind = "c" | "v" | "t" | "e";

/** Pen colours: น้ำเงิน (consonant), แดง (vowel), เขียว (tone mark), ดำ. */
export const PEN_COLORS: Record<PenColor, string> = { c: "#1f5fd6", v: "#e0312f", t: "#14a050", k: "#1d1d1d" };
export const PEN_ORDER: readonly PenColor[] = ["c", "v", "t", "k"];
export const PEN_SIZES = [3, 6, 12] as const;

/** Paper sizes: id and width ÷ height. */
export const PAPERS: readonly { id: PaperId; aspect: number }[] = [
  { id: "wide", aspect: 16 / 9 },
  { id: "a4p", aspect: 210 / 297 },
  { id: "a4l", aspect: 297 / 210 },
  { id: "a3p", aspect: 297 / 420 },
  { id: "a3l", aspect: 420 / 297 },
];
export const LINES: readonly LineId[] = ["blank", "th4", "en4", "grid", "dot"];

export interface Stroke {
  c: PenColor;
  /** Pen size (3, 6, 12); drawn as w × paper width ÷ 1000 (an eraser four times wider). */
  w: number;
  /** An eraser stroke. */
  e?: boolean;
  /** Points as [x share, y share]. */
  p: [number, number][];
}

export interface Piece {
  ch: string;
  k: StampKind;
  x: number;
  y: number;
  /** Font size as a share of the paper width. */
  s: number;
  /** 1 = faint (ตัวจาง ให้นักเรียนเขียนตาม). */
  f?: 0 | 1;
}

export interface TemplateObj { t: string; x: number; y: number; w: number; h: number }
export interface TextObj { t: "_txt"; txt: string; fs: number; c: PenColor; x: number; y: number; w: number; h: number }
/** A picture: `img` is its id in IndexedDB (the picture itself is never in localStorage). */
export interface ImageObj { t: "_img"; img: string; ar: number; x: number; y: number; w: number; h: number }
export type BoardObj = TemplateObj | TextObj | ImageObj;

export interface Cover { x: number; y: number; w: number; h: number; /** opened (only the dashed outline shows) */ o?: boolean }

export type UndoStep = "s" | "p";

export interface Page {
  paper: PaperId;
  bg: LineId;
  strokes: Stroke[];
  pieces: Piece[];
  objs: BoardObj[];
  undo: UndoStep[];
  covers: Cover[];
  /** Top edge of the shade as a share of the height, or null when there is none. */
  shade: number | null;
}

export interface BoardState {
  v: 1;
  pages: Page[];
  cur: number;
}

export const TEXT_SIZES = [0.035, 0.05, 0.07, 0.1] as const;
export const STAMP_SIZES = [0.07, 0.1, 0.15] as const;

export function isTextObj(obj: BoardObj): obj is TextObj {
  return obj.t === "_txt";
}

export function isImageObj(obj: BoardObj): obj is ImageObj {
  return obj.t === "_img";
}

export function paperAspect(paper: PaperId): number {
  return (PAPERS.find((entry) => entry.id === paper) ?? PAPERS[0]).aspect;
}

export function newPage(paper: PaperId = "wide", bg: LineId = "th4"): Page {
  return { paper, bg, strokes: [], pieces: [], objs: [], undo: [], covers: [], shade: null };
}

/* ---------- shares ↔ pixels ---------- */

export interface Rect { left: number; top: number; width: number; height: number }

/** An inserted object's box in pixels on a paper W × H (h is a share of the width). */
export function objRect(obj: Pick<BoardObj, "x" | "y" | "w" | "h">, W: number, H: number): Rect {
  return { left: obj.x * W, top: obj.y * H, width: obj.w * W, height: obj.h * W };
}

/** A cover's box in pixels (y and h are shares of the height). */
export function coverRect(cover: Cover, W: number, H: number): Rect {
  return { left: cover.x * W, top: cover.y * H, width: cover.w * W, height: cover.h * H };
}

/** A point in pixels to shares of the paper. */
export function toShares(px: number, py: number, W: number, H: number): [number, number] {
  return [W > 0 ? px / W : 0, H > 0 ? py / H : 0];
}

/** The top-most inserted object under a point (shares), with a margin in pixels; -1 when none. */
export function hitObj(objs: readonly BoardObj[], x: number, y: number, W: number, H: number, margin = 0): number {
  const px = x * W;
  const py = y * H;
  for (let i = objs.length - 1; i >= 0; i -= 1) {
    const r = objRect(objs[i], W, H);
    if (px >= r.left - margin && px <= r.left + r.width + margin && py >= r.top - margin && py <= r.top + r.height + margin) return i;
  }
  return -1;
}

/** True when the point (shares) is on a cover; the objects under it must not show their buttons. */
export function onCover(covers: readonly Cover[], x: number, y: number): boolean {
  return covers.some((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
}

/**
 * After the paper changes, objects that now run off the bottom or the right edge are shrunk (never
 * below 20 %) and moved back onto the paper, keeping their shape (the prototype's rule).
 */
export function fitObjsToPaper(objs: BoardObj[], paper: PaperId): void {
  const aspect = paperAspect(paper);
  for (const obj of objs) {
    // h is a share of the width: as a share of the height it is h × aspect.
    const bottom = obj.y + obj.h * aspect;
    if (bottom > 0.98) {
      const k = Math.max(0.2, (0.98 - obj.y) / (obj.h * aspect));
      obj.w *= k;
      obj.h *= k;
      if (obj.y + obj.h * aspect > 0.98) obj.y = Math.max(0.02, 0.98 - obj.h * aspect);
    }
    if (obj.x + obj.w > 0.98) obj.x = Math.max(0.02, 0.98 - obj.w);
  }
}

/** Where a new inserted template goes: near the top left, stepping a little per object, at most 70 % of the height. */
export function placeTemplate(page: Page, t: string, aspect: number, paperW: number, paperH: number): TemplateObj {
  const n = page.objs.length;
  let w = 0.5;
  let h = w / aspect;
  if (h * paperW > 0.7 * paperH) {
    h = (0.7 * paperH) / paperW;
    w = h * aspect;
  }
  return { t, x: Math.min(0.45, 0.06 + n * 0.04), y: Math.min(0.25, 0.08 + n * 0.04), w, h };
}

/** A new text box: centred, a little lower for each text already on the page. */
export function placeText(page: Page, txt: string, fs: number, c: PenColor): TextObj {
  const n = page.objs.filter(isTextObj).length;
  const longest = Math.max(...txt.split("\n").map((line) => [...line].length));
  const w = Math.min(0.9, Math.max(0.2, longest * fs * 0.6 + 0.03));
  return { t: "_txt", txt, fs, c, x: Math.min(0.6, (1 - w) / 2 + (n % 4) * 0.03), y: Math.min(0.75, 0.38 + (n % 4) * 0.05), w, h: 0.1 };
}

/** A new picture: 55 % wide (smaller when it would be taller than 85 % of the paper), centred near the top. */
export function placeImage(img: string, ar: number, paperW: number, paperH: number): ImageObj {
  let w = 0.55;
  if ((w / ar) * paperW > 0.85 * paperH) w = ((0.85 * paperH) / paperW) * ar;
  return { t: "_img", img, ar, x: (1 - w) / 2, y: 0.05, w, h: w / ar };
}

/** A new cover, stepping down a little per cover already on the page. */
export function placeCover(page: Page): Cover {
  const n = page.covers.length;
  return { x: Math.min(0.6, 0.35 + n * 0.04), y: Math.min(0.7, 0.35 + n * 0.06), w: 0.28, h: 0.16 };
}

/* ---------- reading saved boards safely ---------- */

const num = (value: unknown, fallback: number, min = -1, max = 2): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const isPen = (value: unknown): value is PenColor => value === "c" || value === "v" || value === "t" || value === "k";
const isPaper = (value: unknown): value is PaperId => PAPERS.some((entry) => entry.id === value);
const isLine = (value: unknown): value is LineId => (LINES as readonly unknown[]).includes(value);
const isStamp = (value: unknown): value is StampKind => value === "c" || value === "v" || value === "t" || value === "e";
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null);

function parseObj(raw: unknown): BoardObj | null {
  const o = record(raw);
  if (!o || typeof o.t !== "string" || o.t.length > 20) return null;
  const box = { x: num(o.x, 0.1), y: num(o.y, 0.1), w: num(o.w, 0.3, 0.02, 1.5), h: num(o.h, 0.2, 0.01, 3) };
  if (o.t === "_txt") {
    if (typeof o.txt !== "string" || !o.txt) return null;
    return { t: "_txt", txt: o.txt.slice(0, 2000), fs: num(o.fs, 0.05, 0.01, 0.3), c: isPen(o.c) ? o.c : "k", ...box };
  }
  if (o.t === "_img") {
    if (typeof o.img !== "string" || !/^[a-z0-9-]{6,64}$/i.test(o.img)) return null;
    const ar = num(o.ar, 1, 0.05, 20);
    return { t: "_img", img: o.img, ar, ...box, h: box.w / ar };
  }
  return { t: o.t, ...box };
}

function parsePage(raw: unknown): Page | null {
  const p = record(raw);
  if (!p) return null;
  const page = newPage(isPaper(p.paper) ? p.paper : "wide", isLine(p.bg) ? p.bg : "blank");
  if (Array.isArray(p.strokes)) {
    for (const s of p.strokes) {
      const stroke = record(s);
      if (!stroke || !Array.isArray(stroke.p)) continue;
      const points = stroke.p
        .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length === 2 && typeof pt[0] === "number" && typeof pt[1] === "number" && Number.isFinite(pt[0]) && Number.isFinite(pt[1]));
      if (points.length === 0) continue;
      page.strokes.push({ c: isPen(stroke.c) ? stroke.c : "k", w: num(stroke.w, 6, 1, 50), ...(stroke.e ? { e: true } : {}), p: points });
    }
  }
  if (Array.isArray(p.pieces)) {
    for (const raw of p.pieces) {
      const piece = record(raw);
      if (!piece || typeof piece.ch !== "string" || !piece.ch || piece.ch.length > 12) continue;
      page.pieces.push({ ch: piece.ch, k: isStamp(piece.k) ? piece.k : "c", x: num(piece.x, 0.1), y: num(piece.y, 0.1), s: num(piece.s, 0.1, 0.01, 0.5), ...(piece.f ? { f: 1 as const } : {}) });
    }
  }
  if (Array.isArray(p.objs)) for (const o of p.objs) { const obj = parseObj(o); if (obj) page.objs.push(obj); }
  if (Array.isArray(p.covers)) {
    for (const raw of p.covers) {
      const c = record(raw);
      if (!c) continue;
      page.covers.push({ x: num(c.x, 0.3), y: num(c.y, 0.3), w: num(c.w, 0.28, 0.02, 1.5), h: num(c.h, 0.16, 0.02, 1.5), ...(c.o ? { o: true } : {}) });
    }
  }
  if (Array.isArray(p.undo)) page.undo = p.undo.filter((u): u is UndoStep => u === "s" || u === "p");
  // Undo steps refer to the last strokes/pieces; drop steps that no longer have one.
  const counts = { s: page.strokes.length, p: page.pieces.length };
  page.undo = page.undo.filter((u) => (counts[u] -= 1) >= 0);
  page.shade = typeof p.shade === "number" && Number.isFinite(p.shade) ? Math.min(0.99, Math.max(0, p.shade)) : null;
  return page;
}

/** A saved board from storage, cleaned; null when there is nothing usable. */
export function parseBoardState(raw: unknown): BoardState | null {
  const state = record(raw);
  if (!state || !Array.isArray(state.pages)) return null;
  const pages = state.pages.map(parsePage).filter((page): page is Page => page !== null).slice(0, 200);
  if (pages.length === 0) return null;
  const cur = typeof state.cur === "number" && Number.isInteger(state.cur) ? Math.min(pages.length - 1, Math.max(0, state.cur)) : 0;
  return { v: 1, pages, cur };
}

/** Every picture id the board still uses (the rest can be removed from IndexedDB). */
export function imageIds(state: BoardState): Set<string> {
  const ids = new Set<string>();
  for (const page of state.pages) for (const obj of page.objs) if (isImageObj(obj)) ids.add(obj.img);
  return ids;
}

/** Rounds stroke points to 4 decimals, as the prototype does, to keep storage small. */
export function roundPoints(points: [number, number][]): [number, number][] {
  return points.map(([x, y]) => [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]);
}
