import { COMBINING_MARK } from "./stamps";
import { templateSvg } from "./templates";
import { PEN_COLORS, isImageObj, isTextObj, paperAspect, type Page, type PaperId, type Piece, type Stroke } from "./model";

/*
 * Saving a page as a picture (PNG) and printing it: the page is drawn again on a canvas at the
 * paper's own size. Only what is on the paper goes in (background, templates, pictures, text,
 * letters, ink); the ✥ ◢ ✕ buttons, answer covers and the shade never do.
 */

/** Picture size in pixels: A4 at 300 dpi; A3 has the same shape and the same pixels (see README). */
export const EXPORT_SIZES: Record<PaperId, readonly [number, number]> = {
  wide: [1920, 1080],
  a4p: [2480, 3508],
  a4l: [3508, 2480],
  a3p: [2480, 3508],
  a3l: [3508, 2480],
};

/** The print page for a paper (16:9 prints on A4 landscape). */
export function printPageSize(paper: PaperId): string {
  switch (paper) {
    case "a4p": return "A4 portrait";
    case "a3p": return "A3 portrait";
    case "a3l": return "A3 landscape";
    default: return "A4 landscape";
  }
}

export const LATIN = /[a-zA-Z0-9]/;
const LATIN_FONT = "Arial, Helvetica, sans-serif";

/** The font for a letter on the board (Latin letters and digits use Arial, like the prototype). */
export function pieceFont(piece: Pick<Piece, "ch" | "k">, fs: number, boardFont: string): string {
  if (piece.k === "e") return `${fs}px ${boardFont}`;
  return `700 ${fs}px ${LATIN.test(piece.ch) ? LATIN_FONT : boardFont}`;
}

/** Where the baseline sits in a line box of height `lineHeight` (as CSS places it). */
export function baselineIn(g: Pick<CanvasRenderingContext2D, "measureText">, lineHeight: number, fs: number): number {
  const m = g.measureText("กHg");
  const ascent = m.fontBoundingBoxAscent || fs * 0.95;
  const descent = m.fontBoundingBoxDescent || fs * 0.3;
  return (lineHeight - (ascent + descent)) / 2 + ascent;
}

/**
 * How a lone vowel or tone mark is laid out so it lands on a consonant placed at the same spot.
 * The consonant is a line of text (line-height 1) whose box starts at the piece's x, y; the mark is
 * drawn as "อ" + mark with the SAME baseline, then the "อ" is cut away. The canvas reaches past
 * that box as far as the mark's own ink goes (above for ี ั ่ …, below for ุ ู), plus a margin, so
 * nothing is ever clipped. All numbers are in CSS pixels; `left`/`top` are offsets from the
 * piece's x, y.
 */
export interface MarkLayout { left: number; top: number; w: number; h: number; textX: number; baseline: number }

export function markLayout(g: Pick<CanvasRenderingContext2D, "measureText" | "font">, ch: string, fs: number): MarkLayout {
  const text = `อ${ch}`;
  const m = g.measureText(text);
  const margin = Math.max(3, Math.ceil(fs * 0.06));
  const baseline = baselineIn(g, fs, fs);
  const inkLeft = Math.max(0, m.actualBoundingBoxLeft || 0);
  const inkRight = Math.max(m.width, m.actualBoundingBoxRight || m.width);
  const inkUp = m.actualBoundingBoxAscent || fs;
  const inkDown = m.actualBoundingBoxDescent || fs * 0.3;
  const padL = Math.ceil(inkLeft) + margin;
  const top = Math.floor(Math.min(0, baseline - inkUp - margin));
  const bottom = Math.ceil(Math.max(fs, baseline + inkDown + margin));
  return { left: -padL, top, w: Math.ceil(padL + inkRight + margin), h: bottom - top, textX: padL, baseline: baseline - top };
}

/**
 * Draws a lone Thai vowel or tone mark for a piece whose box starts at (x, y): "อ" + the mark,
 * then the "อ" is cut away (destination-out, with a 2 px outline so no edge stays).
 */
export function drawMark(g: CanvasRenderingContext2D, ch: string, color: string, fs: number, font: string, x: number, y: number): void {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return;
  probe.font = font;
  const box = markLayout(probe, ch, fs);
  const scale = Math.max(1, g.getTransform().a);
  const layer = document.createElement("canvas");
  layer.width = Math.ceil(box.w * scale);
  layer.height = Math.ceil(box.h * scale);
  const l = layer.getContext("2d");
  if (!l) return;
  l.scale(scale, scale);
  l.font = font;
  l.fillStyle = color;
  l.textBaseline = "alphabetic";
  l.fillText(`อ${ch}`, box.textX, box.baseline);
  l.globalCompositeOperation = "destination-out";
  l.strokeStyle = "#000";
  l.lineWidth = 2;
  l.fillText("อ", box.textX, box.baseline);
  l.strokeText("อ", box.textX, box.baseline);
  g.drawImage(layer, x + box.left, y + box.top, box.w, box.h);
}


type SegmenterCtor = new (lang: string, opts: { granularity: "word" | "grapheme" }) => { segment(t: string): Iterable<{ segment: string }> };
const IntlSegmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;

/** Letters as the reader sees them (a Thai consonant keeps its vowel and tone mark). */
function graphemes(text: string): string[] {
  return IntlSegmenter ? [...new IntlSegmenter("th", { granularity: "grapheme" }).segment(text)].map((s) => s.segment) : [...text];
}

/** Splits text into lines no wider than maxWidth, breaking between words (Thai words too). */
export function wrapLines(g: Pick<CanvasRenderingContext2D, "measureText">, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const pieces = IntlSegmenter ? [...new IntlSegmenter("th", { granularity: "word" }).segment(para)].map((s) => s.segment) : para.split(/(\s+)/);
    let line = "";
    for (const piece of pieces) {
      const next = line + piece;
      if (line && g.measureText(next).width > maxWidth) {
        out.push(line.replace(/\s+$/, ""));
        line = piece.replace(/^\s+/, "");
      } else {
        line = next;
      }
      // A single word longer than the box is broken by letters (word-break: break-word).
      while (line && g.measureText(line).width > maxWidth && graphemes(line).length > 1) {
        const chars = graphemes(line);
        let cut = chars.length - 1;
        while (cut > 1 && g.measureText(chars.slice(0, cut).join("")).width > maxWidth) cut -= 1;
        out.push(chars.slice(0, cut).join(""));
        line = chars.slice(cut).join("");
      }
    }
    out.push(line);
  }
  return out;
}

export function strokePath(g: CanvasRenderingContext2D, stroke: Stroke, W: number, H: number, points = stroke.p): void {
  if (points.length === 0) return;
  g.save();
  g.globalCompositeOperation = stroke.e ? "destination-out" : "source-over";
  g.strokeStyle = stroke.e ? "#000" : PEN_COLORS[stroke.c];
  g.lineWidth = ((stroke.e ? stroke.w * 4 : stroke.w) * W) / 1000;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(points[0][0] * W, points[0][1] * H);
  if (points.length === 1) g.lineTo(points[0][0] * W + 0.1, points[0][1] * H);
  for (const [x, y] of points) g.lineTo(x * W, y * H);
  g.stroke();
  g.restore();
}

function loadImageEl(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export interface RenderOptions {
  lang: "th" | "en";
  /** CSS font-family of the board font (Sarabun). */
  font: string;
  /** Picture id → an address the browser can load (object URL). */
  imageUrl: (id: string) => string | undefined;
  /** The small "kruaorry.com" mark at the bottom right. */
  logo: boolean;
  /** Blank out what the answer covers hide (print "ซ่อนคำตอบ"). */
  hideCovered?: boolean;
  /** Override the size (tests); defaults to EXPORT_SIZES. */
  size?: readonly [number, number];
}

/** Draws one page on a new canvas at its paper size. */
export async function renderPage(page: Page, options: RenderOptions): Promise<HTMLCanvasElement> {
  const [W, H] = options.size ?? EXPORT_SIZES[page.paper];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no canvas");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);

  // 1. background lines
  const bg = await loadImageEl(svgUrl(templateSvg(page.bg, W, H, options.lang)));
  if (bg) g.drawImage(bg, 0, 0, W, H);

  // 2. inserted things, in order
  const unit = W / 1000;
  for (const obj of page.objs) {
    const left = obj.x * W;
    const top = obj.y * H;
    const w = obj.w * W;
    const h = obj.h * W;
    if (isTextObj(obj)) {
      const fs = obj.fs * W;
      const lineHeight = fs * 1.35;
      g.save();
      g.font = `700 ${fs}px ${options.font}`;
      g.fillStyle = PEN_COLORS[obj.c];
      g.textBaseline = "alphabetic";
      const padX = 4 * unit;
      const padY = 2 * unit;
      const lines = wrapLines(g, obj.txt, Math.max(1, w - padX * 2));
      const base = baselineIn(g, lineHeight, fs);
      lines.forEach((line, i) => g.fillText(line, left + padX, top + padY + i * lineHeight + base));
      g.restore();
    } else if (isImageObj(obj)) {
      const src = options.imageUrl(obj.img);
      const img = src ? await loadImageEl(src) : null;
      if (img) g.drawImage(img, left, top, w, w / obj.ar);
    } else {
      g.save();
      g.fillStyle = "#fff";
      g.strokeStyle = "#ece8f6";
      g.lineWidth = Math.max(1, unit);
      g.beginPath();
      g.roundRect(left, top, w, h, 6 * unit);
      g.fill();
      g.stroke();
      g.restore();
      const svg = await loadImageEl(svgUrl(templateSvg(obj.t, w, h, options.lang)));
      if (svg) g.drawImage(svg, left, top, w, h);
    }
  }

  // 3. ink on its own layer, so the eraser removes ink only
  const ink = document.createElement("canvas");
  ink.width = W;
  ink.height = H;
  const ig = ink.getContext("2d");
  if (ig) {
    for (const stroke of page.strokes) strokePath(ig, stroke, W, H);
    g.drawImage(ink, 0, 0);
  }

  // 4. letters and symbols
  for (const piece of page.pieces) {
    const fs = Math.max(10, piece.s * W);
    const font = pieceFont(piece, fs, options.font);
    const color = piece.k === "e" ? "#1d1d1d" : PEN_COLORS[piece.k];
    g.save();
    g.globalAlpha = piece.f ? 0.28 : 1;
    if (piece.k !== "e" && COMBINING_MARK.test(piece.ch)) {
      drawMark(g, piece.ch, color, fs, font, piece.x * W, piece.y * H);
    } else {
      g.font = font;
      g.fillStyle = color;
      g.textBaseline = "alphabetic";
      g.fillText(piece.ch, piece.x * W, piece.y * H + baselineIn(g, fs, fs));
    }
    g.restore();
  }

  // 5. "ซ่อนคำตอบ": what the covers hide prints as an empty box
  if (options.hideCovered) {
    g.save();
    for (const cover of page.covers) {
      const r = { x: cover.x * W, y: cover.y * H, w: cover.w * W, h: cover.h * H };
      g.fillStyle = "#fff";
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = "#b9a8f5";
      g.setLineDash([6 * unit, 4 * unit]);
      g.lineWidth = 2 * unit;
      g.strokeRect(r.x, r.y, r.w, r.h);
    }
    g.restore();
  }

  // 6. the small site mark
  if (options.logo) {
    const fs = Math.round(Math.min(W, H) * 0.018);
    g.save();
    g.font = `600 ${fs}px Arial, Helvetica, sans-serif`;
    g.fillStyle = "rgba(124, 92, 240, 0.55)";
    g.textAlign = "right";
    g.textBaseline = "bottom";
    g.fillText("kruaorry.com", W - fs * 0.9, H - fs * 0.6);
    g.restore();
  }
  return canvas;
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/png"));
}

/** File name for a saved page: kruaorry-whiteboard-p<page>-<yyyymmdd>.png */
export function exportFileName(pageNumber: number, now = new Date()): string {
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `kruaorry-whiteboard-p${pageNumber}-${d}.png`;
}

/** The paper's shape check used by tests: width ÷ height of the export equals the paper's. */
export function exportAspect(paper: PaperId): number {
  const [w, h] = EXPORT_SIZES[paper];
  return Math.abs(w / h - paperAspect(paper)) < 0.01 ? w / h : NaN;
}
