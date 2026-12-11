import { drawMark, markLayout, pieceFont, strokePath } from "@/lib/whiteboard/export";
import {
  PEN_COLORS,
  fitObjsToPaper,
  hitObj,
  isImageObj,
  isTextObj,
  newPage,
  onCover,
  paperAspect,
  placeCover,
  placeImage,
  placeTemplate,
  placeText,
  roundPoints,
  type BoardObj,
  type BoardState,
  type LineId,
  type Page,
  type PaperId,
  type PenColor,
  type Piece,
  type StampKind,
  type Stroke,
  type UndoStep,
} from "@/lib/whiteboard/model";
import { COMBINING_MARK, stampSpot } from "@/lib/whiteboard/stamps";
import { drawTemplate } from "@/lib/whiteboard/templates";
import type { WhiteboardText } from "@/lib/whiteboard/text";

/*
 * The paper itself (กระดาษ): background, inserted things, ink, their buttons, letters, covers and
 * the shade, in that order from the bottom. It is plain DOM + one canvas driven by pointer events,
 * like the prototype (docs/whiteboard/prototype-v4.7.html), so drawing never re-renders React:
 * ink is added to the canvas segment by segment as the pen moves.
 */

export interface PaperElements {
  desk: HTMLElement;
  paper: HTMLElement;
  bg: SVGSVGElement;
  objs: HTMLElement;
  ink: HTMLCanvasElement;
  grips: HTMLElement;
  pieces: HTMLElement;
  covers: HTMLElement;
  trash: HTMLElement;
}

export interface EngineHooks {
  /** Something on the board changed: "data" must be saved; "view" only re-draws the controls. */
  changed: (kind: "data" | "view") => void;
  toast: (message: string) => void;
  editText: (index: number) => void;
  imageUrl: (id: string) => string | undefined;
  requestImage: (id: string) => void;
}

export interface EngineOptions {
  lang: "th" | "en";
  text: WhiteboardText;
  /** CSS font-family of Sarabun. */
  font: string;
}

const TAP_DISTANCE = 0.006;
const HOVER_MARGIN = 22;
const MOBILE = 760;

export class WhiteboardEngine {
  state: BoardState;
  pen: PenColor = "c";
  size = 6;
  tool: "pen" | "erase" = "pen";
  sel = -1;
  hov = -1;
  csel = -1;
  W = 0;
  H = 0;
  private redoStack: [UndoStep, Stroke | Piece][] = [];
  private cleanup: (() => void)[] = [];
  private stroke: Stroke | null = null;

  constructor(private els: PaperElements, state: BoardState, private hooks: EngineHooks, private opts: EngineOptions) {
    this.state = state;
    this.bind();
  }

  get page(): Page {
    return this.state.pages[this.state.cur];
  }

  destroy(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
  }

  /* ---------- size and drawing ---------- */

  layout(): void {
    const { desk, paper, bg, ink } = this.els;
    const aspect = paperAspect(this.page.paper);
    const style = getComputedStyle(desk);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const dw = desk.clientWidth - padX;
    const dh = window.innerWidth <= MOBILE && !desk.closest(".wb--focus") ? window.innerHeight * 0.6 : desk.clientHeight - padY;
    let w = dw;
    let h = w / aspect;
    if (h > dh) {
      h = dh;
      w = h * aspect;
    }
    this.W = Math.max(200, Math.floor(w));
    this.H = Math.max(120, Math.floor(this.W / aspect));
    paper.style.width = `${this.W}px`;
    paper.style.height = `${this.H}px`;
    bg.setAttribute("viewBox", `0 0 ${this.W} ${this.H}`);
    bg.innerHTML = drawTemplate(this.page.bg, this.W, this.H, this.opts.lang);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ink.width = Math.round(this.W * dpr);
    ink.height = Math.round(this.H * dpr);
    ink.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  redraw(): void {
    this.drawObjs();
    this.applyGrips();
    this.drawCovers();
    this.drawInk();
    this.drawPieces();
  }

  private drawInk(): void {
    const g = this.els.ink.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, this.W, this.H);
    for (const stroke of this.page.strokes) strokePath(g, stroke, this.W, this.H);
  }

  private objElement(obj: BoardObj, index: number): HTMLElement {
    const { W } = this;
    const el = document.createElement("div");
    el.dataset.o = String(index);
    el.style.left = `${obj.x * W}px`;
    el.style.top = `${obj.y * this.H}px`;
    el.style.width = `${obj.w * W}px`;
    if (isTextObj(obj)) {
      el.className = "wb-obj wb-obj--txt";
      const inner = document.createElement("div");
      inner.textContent = obj.txt;
      inner.style.fontSize = `${obj.fs * W}px`;
      inner.style.color = PEN_COLORS[obj.c];
      el.appendChild(inner);
      return el;
    }
    if (isImageObj(obj)) {
      el.className = "wb-obj wb-obj--img";
      el.style.height = `${(obj.w / obj.ar) * W}px`;
      const src = this.hooks.imageUrl(obj.img);
      if (src) {
        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        img.draggable = false;
        el.appendChild(img);
      } else {
        el.classList.add("wb-obj--loading");
        this.hooks.requestImage(obj.img);
      }
      return el;
    }
    el.className = "wb-obj";
    const w = obj.w * W;
    const h = obj.h * W;
    el.style.height = `${h}px`;
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${drawTemplate(obj.t, w, h, this.opts.lang)}</svg>`;
    return el;
  }

  private drawObjs(): void {
    const { objs, grips } = this.els;
    objs.replaceChildren();
    grips.replaceChildren();
    this.page.objs.forEach((obj, i) => {
      if (isImageObj(obj)) obj.h = obj.w / obj.ar;
      const el = this.objElement(obj, i);
      objs.appendChild(el);
      if (isTextObj(obj)) obj.h = Math.max(0.02, el.offsetHeight / this.W);
      this.addGrips(obj, i);
    });
  }

  private addGrips(obj: BoardObj, i: number): void {
    const { W, H } = this;
    const { text } = this.opts;
    const x = obj.x * W;
    const y = obj.y * H;
    const w = obj.w * W;
    const h = obj.h * W;
    const make = (cls: string, kind: string, label: string, glyph: string, left: number, top: number) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `wb-gr ${cls}`;
      b.dataset.o = String(i);
      b.dataset.g = kind;
      b.title = label;
      b.setAttribute("aria-label", label);
      b.textContent = glyph;
      b.style.left = `${left}px`;
      b.style.top = `${top}px`;
      this.els.grips.appendChild(b);
    };
    const out = document.createElement("div");
    out.className = "wb-out";
    out.dataset.o = String(i);
    Object.assign(out.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    this.els.grips.appendChild(out);
    make("wb-gr--mv", "mv", text.move, "✥", x - 16, y - 16);
    make("wb-gr--rs", "rs", text.resize, "◢", x + w - 30, y + h - 30);
    make("wb-gr--dx", "dx", text.remove, "✕", x + w - 16, y - 16);
    if (isTextObj(obj)) make("wb-gr--ed", "ed", text.editText, "✎", x - 16, y + h - 16);
  }

  applyGrips(): void {
    for (const el of this.els.grips.querySelectorAll<HTMLElement>("[data-o]")) {
      const i = Number(el.dataset.o);
      el.classList.toggle("is-visible", i === this.hov || i === this.sel);
    }
  }

  pieceElement(piece: Piece, index: number): HTMLElement {
    const fs = Math.max(10, piece.s * this.W);
    const el = document.createElement("div");
    el.className = `wb-pc${piece.f ? " wb-pc--faint" : ""}`;
    el.dataset.i = String(index);
    el.style.left = `${piece.x * this.W}px`;
    el.style.top = `${piece.y * this.H}px`;
    el.setAttribute("aria-hidden", "true");
    const font = pieceFont(piece, fs, this.opts.font);
    if (piece.k !== "e" && COMBINING_MARK.test(piece.ch)) {
      const probe = document.createElement("canvas").getContext("2d");
      if (!probe) return el;
      probe.font = font;
      const box = markLayout(probe, piece.ch, fs);
      // The canvas reaches past the letter's box (above for ี ่ …, below for ุ ู); the piece's
      // own x, y stay where a consonant at the same spot starts, so the mark lands on it.
      el.dataset.ox = String(box.left);
      el.dataset.oy = String(box.top);
      el.style.left = `${piece.x * this.W + box.left}px`;
      el.style.top = `${piece.y * this.H + box.top}px`;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cv = document.createElement("canvas");
      cv.width = Math.ceil(box.w * dpr);
      cv.height = Math.ceil(box.h * dpr);
      cv.style.width = `${box.w}px`;
      cv.style.height = `${box.h}px`;
      const g = cv.getContext("2d");
      if (g) {
        g.scale(dpr, dpr);
        drawMark(g, piece.ch, PEN_COLORS[piece.k], fs, font, -box.left, -box.top);
      }
      el.appendChild(cv);
      return el;
    }
    el.textContent = piece.ch;
    el.style.font = font;
    // The font shorthand resets line-height to "normal"; keep it at 1 so a letter's baseline is the
    // one drawMark and the PNG export use, and a vowel at the same x, y sits on its consonant.
    el.style.lineHeight = "1";
    if (piece.k !== "e") el.style.color = PEN_COLORS[piece.k];
    return el;
  }

  private drawPieces(): void {
    this.els.pieces.replaceChildren(...this.page.pieces.map((piece, i) => this.pieceElement(piece, i)));
  }

  drawCovers(): void {
    const { W, H } = this;
    const { text } = this.opts;
    const box = this.els.covers;
    box.replaceChildren();
    const grip = (cls: string, kind: string, label: string, glyph: string) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `wb-cg ${cls}`;
      b.dataset.cg = kind;
      b.title = label;
      b.setAttribute("aria-label", label);
      b.textContent = glyph;
      return b;
    };
    this.page.covers.forEach((cover, i) => {
      const el = document.createElement("div");
      el.className = `wb-cv${cover.o ? " is-open" : ""}${i === this.csel ? " is-selected" : ""}`;
      el.dataset.c = String(i);
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", cover.o ? text.cover : text.coverTap);
      Object.assign(el.style, { left: `${cover.x * W}px`, top: `${cover.y * H}px`, width: `${cover.w * W}px`, height: `${cover.h * H}px` });
      const label = document.createElement("span");
      label.textContent = cover.o ? "" : text.coverTap;
      el.append(label, grip("wb-cg--mv", "mv", text.move, "✥"), grip("wb-cg--rs", "rs", text.resize, "◢"), grip("wb-cg--dx", "dx", text.coverRemove, "✕"));
      box.appendChild(el);
    });
    if (this.page.shade != null) {
      const shade = document.createElement("div");
      shade.className = "wb-shade";
      shade.style.top = `${this.page.shade * H}px`;
      const handle = document.createElement("b");
      handle.className = "wb-sh";
      handle.dataset.cg = "sh";
      handle.textContent = text.shadeDrag;
      handle.setAttribute("role", "slider");
      handle.setAttribute("aria-label", text.shadeDrag);
      handle.setAttribute("aria-valuenow", String(Math.round(this.page.shade * 100)));
      shade.append(handle, grip("wb-cg--dx", "shx", text.shadeRemove, "✕"));
      box.appendChild(shade);
    }
  }

  /* ---------- pointer handling ---------- */

  private pos(e: PointerEvent | MouseEvent): [number, number] {
    const r = this.els.paper.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement | Window | Document, type: K, fn: (e: HTMLElementEventMap[K]) => void): void {
    const listener = fn as EventListener;
    el.addEventListener(type, listener);
    this.cleanup.push(() => el.removeEventListener(type, listener));
  }

  private bind(): void {
    const { ink, pieces, grips, covers, paper, trash } = this.els;

    // ink
    this.on(ink, "pointerdown", (e) => {
      if (e.button > 0) return;
      if (this.sel >= 0 || this.hov >= 0 || this.csel >= 0) {
        this.sel = -1;
        this.hov = -1;
        const hadCover = this.csel >= 0;
        this.csel = -1;
        this.applyGrips();
        if (hadCover) this.drawCovers();
        this.hooks.changed("view");
      }
      ink.setPointerCapture(e.pointerId);
      const stroke: Stroke = { c: this.pen, w: this.size, ...(this.tool === "erase" ? { e: true } : {}), p: [this.pos(e)] };
      this.stroke = stroke;
      this.page.strokes.push(stroke);
      this.page.undo.push("s");
      this.redoStack = [];
      const g = ink.getContext("2d");
      if (g) strokePath(g, stroke, this.W, this.H);
    });
    this.on(ink, "pointermove", (e) => {
      const stroke = this.stroke;
      if (!stroke) return;
      const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      const g = ink.getContext("2d");
      for (const ev of events.length ? events : [e]) {
        const last = stroke.p[stroke.p.length - 1];
        const next = this.pos(ev);
        stroke.p.push(next);
        if (g) strokePath(g, stroke, this.W, this.H, [last, next]);
      }
    });
    const end = () => {
      const stroke = this.stroke;
      if (!stroke) return;
      this.stroke = null;
      const p0 = stroke.p[0];
      const pl = stroke.p[stroke.p.length - 1];
      const tap = !stroke.e && stroke.p.length < 6 && Math.hypot(pl[0] - p0[0], pl[1] - p0[1]) < TAP_DISTANCE;
      const hit = tap ? hitObj(this.page.objs, p0[0], p0[1], this.W, this.H, 0) : -1;
      if (hit >= 0) {
        // A tap on an inserted thing selects it and leaves no dot.
        this.page.strokes.pop();
        this.page.undo.pop();
        this.sel = hit;
        this.redraw();
        this.hooks.changed("view");
        return;
      }
      stroke.p = roundPoints(stroke.p);
      this.hooks.changed("data");
    };
    this.on(ink, "pointerup", end);
    this.on(ink, "pointercancel", end);

    // letters: drag, or drop on the trash to delete
    let drag: { i: number; el: HTMLElement; dx: number; dy: number; moved: boolean } | null = null;
    this.on(pieces, "pointerdown", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(".wb-pc");
      if (!el) return;
      e.preventDefault();
      const i = Number(el.dataset.i);
      const piece = this.page.pieces[i];
      if (!piece) return;
      const [x, y] = this.pos(e);
      drag = { i, el, dx: x - piece.x, dy: y - piece.y, moved: false };
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-dragging");
      trash.classList.add("is-shown");
    });
    this.on(pieces, "pointermove", (e) => {
      if (!drag) return;
      const [x, y] = this.pos(e);
      const piece = this.page.pieces[drag.i];
      piece.x = x - drag.dx;
      piece.y = y - drag.dy;
      drag.moved = true;
      drag.el.style.left = `${piece.x * this.W + Number(drag.el.dataset.ox ?? 0)}px`;
      drag.el.style.top = `${piece.y * this.H + Number(drag.el.dataset.oy ?? 0)}px`;
      const t = trash.getBoundingClientRect();
      trash.classList.toggle("is-hot", e.clientY > t.top - 12 && e.clientX > t.left - 20 && e.clientX < t.right + 20);
    });
    const dropPiece = () => {
      if (!drag) return;
      const hot = trash.classList.contains("is-hot");
      trash.classList.remove("is-shown", "is-hot");
      if (hot) {
        this.page.pieces.splice(drag.i, 1);
        // Keep the undo list in step with the letters still on the page.
        const last = this.page.undo.lastIndexOf("p");
        if (last >= 0) this.page.undo.splice(last, 1);
        this.hooks.toast(this.opts.text.deleted);
      }
      drag = null;
      this.redraw();
      this.hooks.changed("data");
    };
    this.on(pieces, "pointerup", dropPiece);
    this.on(pieces, "pointercancel", dropPiece);

    // object buttons: ✥ move · ◢ resize · ✕ delete · ✎ edit text
    let og: { i: number; k: string; sx: number; sy: number; b0: BoardObj; btn: HTMLElement } | null = null;
    this.on(grips, "pointerdown", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>(".wb-gr");
      if (!btn) return;
      e.preventDefault();
      const i = Number(btn.dataset.o);
      const obj = this.page.objs[i];
      if (!obj) return;
      if (btn.dataset.g === "dx") {
        this.sel = -1;
        this.hov = -1;
        this.page.objs.splice(i, 1);
        this.redraw();
        this.hooks.changed("data");
        this.hooks.toast(this.opts.text.objDeleted);
        return;
      }
      if (btn.dataset.g === "ed") {
        this.hooks.editText(i);
        return;
      }
      const [x, y] = this.pos(e);
      og = { i, k: btn.dataset.g ?? "mv", sx: x, sy: y, b0: { ...obj }, btn };
      this.sel = i;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add("is-active");
      this.applyGrips();
    });
    this.on(grips, "pointermove", (e) => {
      if (!og) return;
      const [x, y] = this.pos(e);
      const obj = this.page.objs[og.i];
      const dx = x - og.sx;
      const dy = y - og.sy;
      if (og.k === "mv") {
        obj.x = og.b0.x + dx;
        obj.y = og.b0.y + dy;
      } else {
        obj.w = Math.max(0.08, og.b0.w + dx);
        obj.h = isImageObj(obj) ? obj.w / obj.ar : Math.max(0.05, og.b0.h + (dy * this.H) / this.W);
      }
      const el = this.els.objs.children[og.i] as HTMLElement | undefined;
      if (!el) return;
      Object.assign(el.style, { left: `${obj.x * this.W}px`, top: `${obj.y * this.H}px`, width: `${obj.w * this.W}px` });
      if (isTextObj(obj)) {
        obj.h = Math.max(0.02, el.offsetHeight / this.W);
      } else {
        el.style.height = `${obj.h * this.W}px`;
        if (og.k === "rs" && !isImageObj(obj)) {
          const w = obj.w * this.W;
          const h = obj.h * this.W;
          el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${drawTemplate(obj.t, w, h, this.opts.lang)}</svg>`;
        }
      }
      const out = this.els.grips.querySelector<HTMLElement>(`.wb-out[data-o="${og.i}"]`);
      if (out) Object.assign(out.style, { left: `${obj.x * this.W}px`, top: `${obj.y * this.H}px`, width: `${obj.w * this.W}px`, height: `${obj.h * this.W}px` });
    });
    const dropObj = () => {
      if (!og) return;
      og = null;
      this.redraw();
      this.hooks.changed("data");
    };
    this.on(grips, "pointerup", dropObj);
    this.on(grips, "pointercancel", dropObj);

    // answer covers and the shade
    let dr: { k: string; i: number; el: HTMLElement; sx: number; sy: number; c0: { x: number; y: number; w: number; h: number } } | null = null;
    this.on(covers, "pointerdown", (e) => {
      const target = e.target as HTMLElement;
      const cg = target.closest<HTMLElement>("[data-cg]");
      const cv = target.closest<HTMLElement>(".wb-cv");
      e.preventDefault();
      const [x, y] = this.pos(e);
      if (cg?.dataset.cg === "shx") {
        this.page.shade = null;
        this.drawCovers();
        this.hooks.changed("data");
        return;
      }
      if (cg?.dataset.cg === "dx" && cv) {
        this.page.covers.splice(Number(cv.dataset.c), 1);
        this.csel = -1;
        this.drawCovers();
        this.hooks.changed("data");
        return;
      }
      if (cg?.dataset.cg === "sh") {
        const shade = covers.querySelector<HTMLElement>(".wb-shade");
        if (!shade) return;
        dr = { k: "sh", i: -1, el: shade, sx: x, sy: y, c0: { x: 0, y: 0, w: 0, h: 0 } };
        cg.setPointerCapture(e.pointerId);
        return;
      }
      if (cv) {
        const i = Number(cv.dataset.c);
        dr = { k: cg?.dataset.cg ?? "tap", i, el: cv, sx: x, sy: y, c0: { ...this.page.covers[i] } };
        cv.setPointerCapture(e.pointerId);
      }
    });
    this.on(covers, "pointermove", (e) => {
      if (!dr) return;
      const [x, y] = this.pos(e);
      if (dr.k === "sh") {
        this.page.shade = Math.max(0, Math.min(0.99, y));
        dr.el.style.top = `${this.page.shade * this.H}px`;
        return;
      }
      const cover = this.page.covers[dr.i];
      const dx = x - dr.sx;
      const dy = y - dr.sy;
      if (dr.k === "mv") {
        cover.x = dr.c0.x + dx;
        cover.y = dr.c0.y + dy;
      } else if (dr.k === "rs") {
        cover.w = Math.max(0.05, dr.c0.w + dx);
        cover.h = Math.max(0.04, dr.c0.h + dy);
      } else {
        return;
      }
      Object.assign(dr.el.style, { left: `${cover.x * this.W}px`, top: `${cover.y * this.H}px`, width: `${cover.w * this.W}px`, height: `${cover.h * this.H}px` });
    });
    const dropCover = () => {
      if (!dr) return;
      if (dr.k === "tap") {
        const cover = this.page.covers[dr.i];
        cover.o = !cover.o;
        if (!cover.o) delete cover.o;
        this.csel = dr.i;
      }
      if (dr.k === "sh" && this.page.shade != null && this.page.shade >= 0.97) this.page.shade = null;
      dr = null;
      this.drawCovers();
      this.hooks.changed("data");
    };
    this.on(covers, "pointerup", dropCover);
    this.on(covers, "pointercancel", dropCover);

    // a mouse near an inserted thing shows its buttons (never through a cover)
    this.on(paper, "pointermove", (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      const [x, y] = this.pos(e);
      const h = onCover(this.page.covers, x, y) ? -1 : hitObj(this.page.objs, x, y, this.W, this.H, HOVER_MARGIN);
      if (h !== this.hov) {
        this.hov = h;
        this.applyGrips();
      }
    });
    this.on(paper, "pointerleave", () => {
      if (this.hov >= 0) {
        this.hov = -1;
        this.applyGrips();
      }
    });
  }

  /* ---------- actions ---------- */

  undo(): void {
    const step = this.page.undo.pop();
    if (step === "s") {
      const stroke = this.page.strokes.pop();
      if (stroke) this.redoStack.push(["s", stroke]);
    } else if (step === "p") {
      const piece = this.page.pieces.pop();
      if (piece) this.redoStack.push(["p", piece]);
    }
    this.redraw();
    this.hooks.changed("data");
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    if (next[0] === "s") this.page.strokes.push(next[1] as Stroke);
    else this.page.pieces.push(next[1] as Piece);
    this.page.undo.push(next[0]);
    this.redraw();
    this.hooks.changed("data");
  }

  canUndo(): boolean {
    return this.page.undo.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  clearPage(): void {
    const page = this.page;
    page.strokes = [];
    page.pieces = [];
    page.objs = [];
    page.covers = [];
    page.shade = null;
    page.undo = [];
    this.redoStack = [];
    this.sel = -1;
    this.csel = -1;
    this.redraw();
    this.hooks.changed("data");
  }

  goTo(index: number): void {
    if (index < 0 || index >= this.state.pages.length) return;
    this.state.cur = index;
    this.sel = -1;
    this.hov = -1;
    this.csel = -1;
    this.redoStack = [];
    this.layout();
    this.hooks.changed("data");
  }

  addPage(): void {
    const page = newPage(this.page.paper, this.page.bg);
    this.state.pages.push(page);
    this.goTo(this.state.pages.length - 1);
  }

  /** Adds pages after the existing ones (nothing is replaced) and shows the first of them. */
  appendPages(pages: Page[]): void {
    if (!pages.length) return;
    const first = this.state.pages.length;
    this.state.pages.push(...pages);
    this.goTo(first);
  }

  deletePage(): void {
    if (this.state.pages.length <= 1) return;
    this.state.pages.splice(this.state.cur, 1);
    this.goTo(Math.max(0, this.state.cur - 1));
  }

  setPaper(paper: PaperId): void {
    this.page.paper = paper;
    fitObjsToPaper(this.page.objs, paper);
    this.layout();
    this.hooks.changed("data");
  }

  setBackground(bg: LineId): void {
    this.page.bg = bg;
    this.layout();
    this.hooks.changed("data");
  }

  insertTemplate(t: string, aspect: number): void {
    this.page.objs.push(placeTemplate(this.page, t, aspect, this.W, this.H));
    this.sel = this.page.objs.length - 1;
    this.redraw();
    this.hooks.changed("data");
  }

  addText(txt: string, fs: number, c: PenColor): void {
    this.page.objs.push(placeText(this.page, txt, fs, c));
    this.sel = this.page.objs.length - 1;
    this.redraw();
    this.hooks.changed("data");
  }

  /** Changes a text box; empty text deletes it. */
  updateText(index: number, txt: string, fs: number, c: PenColor): void {
    const obj = this.page.objs[index];
    if (!obj || !isTextObj(obj)) return;
    if (!txt) {
      this.page.objs.splice(index, 1);
      this.sel = -1;
    } else {
      Object.assign(obj, { txt, fs, c });
    }
    this.redraw();
    this.hooks.changed("data");
  }

  addImage(id: string, ar: number): void {
    this.page.objs.push(placeImage(id, ar, this.W, this.H));
    this.sel = this.page.objs.length - 1;
    this.redraw();
    this.hooks.changed("data");
  }

  addCover(): void {
    this.page.covers.push(placeCover(this.page));
    this.drawCovers();
    this.hooks.changed("data");
  }

  /** Puts the shade on (at 30 % from the top) or takes it off; true when it is now on. */
  toggleShade(): boolean {
    this.page.shade = this.page.shade == null ? 0.3 : null;
    this.drawCovers();
    this.hooks.changed("data");
    return this.page.shade != null;
  }

  addStamp(ch: string, k: StampKind, size: number, faint: boolean): void {
    const spot = stampSpot(this.page.pieces.length);
    this.page.pieces.push({ ch, k, ...spot, s: size, ...(faint && k !== "e" ? { f: 1 as const } : {}) });
    this.page.undo.push("p");
    this.redoStack = [];
    this.drawPieces();
    this.hooks.changed("data");
  }
}
