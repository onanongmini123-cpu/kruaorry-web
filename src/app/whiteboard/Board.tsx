"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { trackEvent } from "@/lib/analytics";
import { canvasBlob, exportFileName, printPageSize, renderPage } from "@/lib/whiteboard/export";
import { WHITEBOARD_GATING, canAddPage, whiteboardLimits } from "@/lib/whiteboard/gating";
import { LINES, PAPERS, PEN_COLORS, PEN_ORDER, PEN_SIZES, STAMP_SIZES, TEXT_SIZES, imageIds, isTextObj, type LineId, type PaperId, type PenColor, type StampKind } from "@/lib/whiteboard/model";
import { firstBoard, seedBoard } from "@/lib/whiteboard/seed";
import { COMBINING_MARK, STAMP_TABS } from "@/lib/whiteboard/stamps";
import { isQuotaError, loadBoard, loadImage, loadUiPrefs, markWelcomeSeen, newImageId, pruneImages, saveBoard, saveImage, saveUiPrefs, shrinkImage, welcomeSeen } from "@/lib/whiteboard/storage";
import { TEMPLATE_TABS, templateSvg } from "@/lib/whiteboard/templates";
import { WHITEBOARD_TEXT } from "@/lib/whiteboard/text";
import { WhiteboardEngine, type PaperElements } from "./engine";
import { BOARD_FONT, SARABUN_CLASSES } from "./font";

type Dialog =
  | { kind: "text"; index: number; txt: string; fs: number; c: PenColor }
  | { kind: "clear" }
  | { kind: "deletePage" }
  | { kind: "print" }
  | { kind: "upgrade"; reason: "pages" | "template" | "export"; then?: () => void };

const TIMER_SECONDS = [30, 60, 120, 180, 300] as const;

function beep(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.18);
    });
  } catch {
    // No sound is fine.
  }
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export default function Board({ lang, userId, isPro, demo }: { lang: "th" | "en"; userId: string; isPro: boolean; demo: boolean }) {
  const t = WHITEBOARD_TEXT[lang];
  const limits = useMemo(() => whiteboardLimits(WHITEBOARD_GATING, isPro), [isPro]);

  const deskRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<SVGSVGElement>(null);
  const objsRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const gripsRef = useRef<HTMLDivElement>(null);
  const piecesRef = useRef<HTMLDivElement>(null);
  const coversRef = useRef<HTMLDivElement>(null);
  const trashRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const paperCardRef = useRef<HTMLDivElement>(null);
  const insertCardRef = useRef<HTMLDivElement>(null);
  const timerCardRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WhiteboardEngine | null>(null);
  const imageUrls = useRef(new Map<string, string>());
  const loadingImages = useRef(new Set<string>());
  const saveTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);
  const realFullscreen = useRef(false);
  const exportApproved = useRef(false);

  // What the controls show about the board (the engine owns the board itself).
  const [view, setView] = useState<{ pages: number; cur: number; paper: PaperId; bg: LineId }>({ pages: 1, cur: 0, paper: "wide", bg: "th4" });
  const sync = useCallback(() => {
    const e = engineRef.current;
    if (e) setView({ pages: e.state.pages.length, cur: e.state.cur, paper: e.page.paper, bg: e.page.bg });
  }, []);
  const [pen, setPen] = useState<PenColor>("c");
  const [size, setSize] = useState<number>(6);
  const [tool, setTool] = useState<"pen" | "erase">("pen");
  const [itab, setItab] = useState(0);
  const [stab, setStab] = useState(0);
  const [psz, setPsz] = useState<number>(0.1);
  const [faint, setFaint] = useState(false);
  // The board is drawn in the browser only (ssr: false), so remembered choices can be read at once.
  const [foldBar, setFoldBar] = useState(() => loadUiPrefs().foldBar);
  const [foldSide, setFoldSide] = useState(() => loadUiPrefs().foldSide);
  const [focus, setFocus] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toast, setToast] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [timerRun, setTimerRun] = useState<{ seconds: number; n: number } | null>(null);
  const [timerEnd, setTimerEnd] = useState<number | null>(null);
  const [timerLeft, setTimerLeft] = useState<number | null>(null);
  const [printJob, setPrintJob] = useState<{ src: string; size: string } | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  /* ---------- the engine ---------- */
  useEffect(() => {
    const els: PaperElements = {
      desk: deskRef.current!,
      paper: paperRef.current!,
      bg: bgRef.current!,
      objs: objsRef.current!,
      ink: inkRef.current!,
      grips: gripsRef.current!,
      pieces: piecesRef.current!,
      covers: coversRef.current!,
      trash: trashRef.current!,
    };
    // A member with a saved board gets it back exactly; a first visit starts on one blank page.
    const saved = loadBoard(userId);
    const state = saved ?? firstBoard();
    const urls = imageUrls.current;
    const loading = loadingImages.current;
    const engine = new WhiteboardEngine(els, state, {
      changed: (kind) => {
        sync();
        if (kind !== "data") return;
        window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => {
          if (!saveBoard(userId, engine.state)) showToast(t.storageFull);
        }, 250);
      },
      toast: showToast,
      editText: (index) => {
        const obj = engine.page.objs[index];
        if (obj && isTextObj(obj)) setDialog({ kind: "text", index, txt: obj.txt, fs: obj.fs, c: obj.c });
      },
      imageUrl: (id) => urls.get(id),
      requestImage: (id) => {
        if (loading.has(id)) return;
        loading.add(id);
        void loadImage(userId, id).then((blob) => {
          if (!blob) return;
          urls.set(id, URL.createObjectURL(blob));
          engine.redraw();
        });
      },
    }, { lang, text: t, font: BOARD_FONT });
    engineRef.current = engine;
    engine.layout();
    sync();
    saveBoard(userId, state);
    // Letters drawn on canvases need Sarabun loaded first.
    void document.fonts?.load(`700 20px ${BOARD_FONT}`).then(() => engine.layout()).catch(() => undefined);
    void document.fonts?.load(`700 20px ${BOARD_FONT}`, "กา").then(() => engine.layout()).catch(() => undefined);
    void pruneImages(userId, imageIds(state));
    if (!saved && !welcomeSeen(userId)) {
      markWelcomeSeen(userId);
      void Promise.resolve().then(() => setWelcome(true));
    }

    const device = window.matchMedia("(max-width: 760px)").matches ? "mobile" : "desktop";
    trackEvent("wb_open", { lang, device });
    const leave = () => trackEvent("wb_pages", { pages: engine.state.pages.length });
    const onResize = () => engine.layout();
    window.addEventListener("pagehide", leave);
    window.addEventListener("resize", onResize);
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(saveTimer.current);
      saveBoard(userId, engine.state);
      engine.destroy();
      engineRef.current = null;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      loading.clear();
    };
    // The board is made once per member; words and callbacks are fixed for this mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.pen = pen;
    e.size = size;
    e.tool = tool;
  }, [pen, size, tool]);

  // Folding the bar or panel, or full screen, changes the room the paper has.
  useEffect(() => {
    const frame = requestAnimationFrame(() => engineRef.current?.layout());
    return () => cancelAnimationFrame(frame);
  }, [foldBar, foldSide, focus]);

  /* ---------- top bar: one row on computers ---------- */
  // Hide the group names first, then the button words, only as far as needed for the buttons
  // (⌃ and ⇥ included) to fit on one row. Measured, so it works for both languages and any label.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const wide = window.matchMedia("(min-width: 761px)");
    // The title may shrink, so "fits" also means the title is not cut short.
    const fits = () => {
      const title = bar.firstElementChild as HTMLElement | null;
      return bar.scrollWidth <= bar.clientWidth && (!title || title.scrollWidth <= title.clientWidth + 1);
    };
    const fit = () => {
      bar.classList.remove("wb-bar--compact", "wb-bar--tight");
      if (!wide.matches || fits()) return;
      bar.classList.add("wb-bar--compact");
      if (fits()) return;
      bar.classList.add("wb-bar--tight");
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(bar);
    wide.addEventListener("change", fit);
    void document.fonts?.ready.then(fit);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", fit);
    };
  }, [view.paper, view.bg, foldBar, focus]);

  /* ---------- timer ---------- */
  useEffect(() => {
    if (!timerRun) return;
    const frame = requestAnimationFrame(() => setTimerEnd(Date.now() + timerRun.seconds * 1000));
    return () => cancelAnimationFrame(frame);
  }, [timerRun]);

  useEffect(() => {
    if (timerEnd === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
      setTimerLeft(left);
      if (left === 0) {
        setTimerEnd(null);
        beep();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [timerEnd]);

  const startTimer = (seconds: number) => {
    if (!seconds) {
      setTimerRun(null);
      setTimerEnd(null);
      setTimerLeft(null);
      return;
    }
    setTimerRun((prev) => ({ seconds, n: (prev?.n ?? 0) + 1 }));
  };
  const timerText = timerLeft === null ? "--:--" : timerLeft === 0 && timerEnd === null ? t.timeUp : clock(timerLeft);

  /* ---------- pictures ---------- */
  const insertImage = useCallback(async (file: Blob | null | undefined) => {
    const e = engineRef.current;
    if (!e || !file || !file.type.startsWith("image/")) return;
    try {
      const { blob, ar } = await shrinkImage(file);
      const id = newImageId();
      await saveImage(userId, id, blob);
      imageUrls.current.set(id, URL.createObjectURL(blob));
      e.addImage(id, ar);
      trackEvent("wb_insert", { kind: "image" });
      showToast(t.imagePlaced);
    } catch (error) {
      showToast(isQuotaError(error) ? t.storageFull : t.imageFailed);
    }
  }, [userId, showToast, t.imagePlaced, t.storageFull, t.imageFailed]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("textarea, input")) return;
      const item = [...(e.clipboardData?.items ?? [])].find((entry) => entry.type.startsWith("image/"));
      if (!item) return;
      e.preventDefault();
      void insertImage(item.getAsFile());
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [insertImage]);

  /* ---------- full screen ---------- */
  const setFullscreen = useCallback((on: boolean) => {
    setFocus(on);
    try {
      if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().then(() => { realFullscreen.current = true; }).catch(() => undefined);
      }
      if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    } catch {
      // Some browsers (iPhone) refuse: the board still fills the window.
    }
    if (!on) realFullscreen.current = false;
    if (on) {
      trackEvent("wb_fullscreen", {});
      showToast(t.fullscreenOn);
    }
  }, [showToast, t.fullscreenOn]);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && realFullscreen.current) {
        realFullscreen.current = false;
        setFocus(false);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("textarea, input")) return;
      if (e.key === "Escape" && focus && !dialog) setFullscreen(false);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !dialog) {
        e.preventDefault();
        engineRef.current?.undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z")) && !dialog) {
        e.preventDefault();
        engineRef.current?.redo();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [focus, dialog, setFullscreen]);

  /* ---------- saving a picture and printing ---------- */
  const imageUrl = useCallback((id: string) => imageUrls.current.get(id), []);

  const withExportApproval = (action: () => void) => {
    if (WHITEBOARD_GATING && !isPro && !exportApproved.current) {
      setDialog({ kind: "upgrade", reason: "export", then: () => { exportApproved.current = true; action(); } });
      return;
    }
    action();
  };

  const savePng = () => withExportApproval(async () => {
    const e = engineRef.current;
    if (!e) return;
    try {
      const canvas = await renderPage(e.page, { lang, font: BOARD_FONT, imageUrl, logo: limits.exportLogo });
      const blob = await canvasBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportFileName(e.state.cur + 1);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      trackEvent("wb_export", { type: "png" });
    } catch {
      showToast(t.exportFailed);
    }
  });

  const printNow = async (hideCovered: boolean) => {
    const e = engineRef.current;
    if (!e) return;
    setDialog(null);
    try {
      const canvas = await renderPage(e.page, { lang, font: BOARD_FONT, imageUrl, logo: limits.exportLogo, hideCovered });
      const blob = await canvasBlob(canvas);
      setPrintJob({ src: URL.createObjectURL(blob), size: printPageSize(e.page.paper) });
      trackEvent("wb_export", { type: "print" });
    } catch {
      showToast(t.exportFailed);
    }
  };

  const print = () => withExportApproval(() => {
    const e = engineRef.current;
    if (!e) return;
    if (e.page.covers.length > 0) setDialog({ kind: "print" });
    else void printNow(false);
  });

  useEffect(() => {
    if (!printJob) return;
    document.body.classList.add("wb-printing");
    const done = () => {
      document.body.classList.remove("wb-printing");
      URL.revokeObjectURL(printJob.src);
      setPrintJob(null);
    };
    window.addEventListener("afterprint", done, { once: true });
    return () => window.removeEventListener("afterprint", done);
  }, [printJob]);

  /* ---------- actions ---------- */
  const act = {
    text: () => setDialog({ kind: "text", index: -1, txt: "", fs: 0.05, c: "k" }),
    image: () => fileRef.current?.click(),
    cover: () => {
      engineRef.current?.addCover();
      trackEvent("wb_insert", { kind: "cover" });
      showToast(t.coverPlaced);
    },
    shade: () => {
      const on = engineRef.current?.toggleShade();
      if (on) {
        trackEvent("wb_insert", { kind: "shade" });
        showToast(t.shadePlaced);
      }
    },
    timer: () => {
      timerCardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      flash(timerCardRef.current);
    },
  };

  const flash = (el: HTMLElement | null) => {
    if (!el) return;
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el.animate?.([{ boxShadow: "0 0 0 3px #7c5cf0" }, { boxShadow: "0 0 0 3px transparent" }], { duration: 1400 });
  };

  const addPage = () => {
    const e = engineRef.current;
    if (!e) return;
    if (!canAddPage(e.state.pages.length, limits)) {
      setDialog({ kind: "upgrade", reason: "pages" });
      return;
    }
    e.addPage();
  };

  const addExamples = () => {
    const e = engineRef.current;
    if (!e) return;
    const pages = seedBoard(lang).pages;
    if (limits.maxPages !== null && e.state.pages.length + pages.length > limits.maxPages) {
      setDialog({ kind: "upgrade", reason: "pages" });
      return;
    }
    setWelcome(false);
    e.appendPages(pages);
    showToast(t.examplesAdded);
  };

  // On a phone the cards sit under the board: bring the board back into view after inserting.
  const showPaper = () => {
    if (window.matchMedia("(max-width: 760px)").matches) paperRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const insertTemplate = (tab: number, id: string, aspect: number) => {
    if (!limits.canUseTemplate(tab, id)) {
      setDialog({ kind: "upgrade", reason: "template" });
      return;
    }
    engineRef.current?.insertTemplate(id, aspect);
    showPaper();
    trackEvent("wb_insert", { kind: id });
    showToast(t.inserted);
  };

  const addStamp = (ch: string, k: StampKind) => {
    engineRef.current?.addStamp(ch, k, psz, faint);
    showPaper();
    trackEvent("wb_insert", { kind: "letter" });
  };

  const commitText = (d: Extract<Dialog, { kind: "text" }>) => {
    const e = engineRef.current;
    setDialog(null);
    if (!e) return;
    const txt = d.txt.replace(/\s+$/, "");
    if (d.index >= 0) {
      e.updateText(d.index, txt, d.fs, d.c);
    } else if (txt) {
      e.addText(txt, d.fs, d.c);
      trackEvent("wb_insert", { kind: "text" });
      showToast(t.textPlaced);
    }
  };

  const toggleFold = (which: "bar" | "side") => {
    const next = { foldBar: which === "bar" ? !foldBar : foldBar, foldSide: which === "side" ? !foldSide : foldSide };
    setFoldBar(next.foldBar);
    setFoldSide(next.foldSide);
    saveUiPrefs(next);
  };

  const pageCount = view.pages;
  const cur = view.cur;
  const stampTab = STAMP_TABS[stab];
  const stampNote = stab < 3 ? t.stampNotes.thai : stab < 5 ? t.stampNotes.latin : stab < 7 ? t.stampNotes.digits : t.stampNotes.pictures;

  const classes = ["wb", SARABUN_CLASSES, focus && "wb--focus", foldBar && "wb--fold-bar", foldSide && "wb--fold-side"].filter(Boolean).join(" ");

  return (
    <div className={classes} lang={lang}>
      {demo && <p className="wb-demo">{t.demoBanner}</p>}
      <header className="wb-hd">
        <Link href={lang === "en" ? "/en" : "/"} prefetch={false} className="wb-hd__logo">KruAorry</Link>
        <Link href={lang === "en" ? "/en/app" : "/app"} prefetch={false} className="wb-hd__member">{lang === "en" ? "My account" : "ไปพื้นที่สมาชิก"}</Link>
      </header>

      <div className="wb-fbar" role="toolbar" aria-label={t.fullscreenHint}>
        <button type="button" className="wb-ib" onClick={act.text} title={t.text} aria-label={t.text}>🔤</button>
        <button type="button" className="wb-ib" onClick={act.image} title={t.image} aria-label={t.image}>🖼️</button>
        <button type="button" className="wb-ib" onClick={act.cover} title={t.cover} aria-label={t.cover}>🙈</button>
        <button type="button" className="wb-ib" onClick={act.shade} title={t.shade} aria-label={t.shade}>🎭</button>
        <span className="wb-ib wb-ftm" aria-live="off">⏱️ {timerText}</span>
        <button type="button" className="wb-ib" onClick={() => setFullscreen(false)} title={t.exitFullscreen} aria-label={t.exitFullscreen}>✕</button>
      </div>

      <div className="wb-bar" ref={barRef}>
        <h1 className="wb-bar__title">🧑‍🏫 {t.title}</h1>
        <div className="wb-acts">
          <div className="wb-grp wb-grp--g1">
            <span className="wb-gl">{t.groupBoard}</span>
            <button type="button" className="wb-tbtn" title={t.paperButton} aria-label={t.paperButton} onClick={() => flash(paperCardRef.current)}>
              <i aria-hidden="true">📄</i><em>{`${t.papers[view.paper]} · ${t.lines[view.bg]}`} ▾</em>
            </button>
          </div>
          <div className="wb-grp wb-grp--g2">
            <span className="wb-gl">{t.groupInsert}</span>
            <button type="button" className="wb-tbtn" title={t.textHint} aria-label={t.text} onClick={act.text}><i aria-hidden="true">🔤</i><em>{t.text}</em></button>
            <button type="button" className="wb-tbtn" title={t.imageHint} aria-label={t.image} onClick={act.image}><i aria-hidden="true">🖼️</i><em>{t.image}</em></button>
            <button type="button" className="wb-tbtn" title={t.templatesHint} aria-label={t.templates} onClick={() => flash(insertCardRef.current)}><i aria-hidden="true">🧩</i><em>{t.templates}</em></button>
          </div>
          <div className="wb-grp wb-grp--g3">
            <span className="wb-gl">{t.groupLive}</span>
            <button type="button" className="wb-tbtn" title={t.coverHint} aria-label={t.cover} onClick={act.cover}><i aria-hidden="true">🙈</i><em>{t.cover}</em></button>
            <button type="button" className="wb-tbtn" title={t.shadeHint} aria-label={t.shade} onClick={act.shade}><i aria-hidden="true">🎭</i><em>{t.shade}</em></button>
            <button type="button" className="wb-tbtn" title={t.timer} aria-label={t.timer} onClick={act.timer}><i aria-hidden="true">⏱️</i><em>{t.timer}</em></button>
          </div>
          <div className="wb-grp wb-grp--g4">
            <button type="button" className="wb-tbtn wb-tbtn--icon" title={t.savePng} aria-label={t.savePng} onClick={savePng}><i aria-hidden="true">⬇️</i></button>
            <button type="button" className="wb-tbtn wb-tbtn--icon" title={t.print} aria-label={t.print} onClick={print}><i aria-hidden="true">🖨️</i></button>
          </div>
        </div>
        <button type="button" className="wb-tbtn wb-tbtn--primary" title={t.fullscreenHint} onClick={() => setFullscreen(true)}><i aria-hidden="true">⛶</i>{t.fullscreen}</button>
        <button type="button" className="wb-tbtn wb-tbtn--ghost" title={foldBar ? t.showBar : t.hideBar} aria-label={foldBar ? t.showBar : t.hideBar} aria-pressed={foldBar} onClick={() => toggleFold("bar")}>{foldBar ? `☰ ${t.showBar}` : "⌃"}</button>
        <button type="button" className="wb-tbtn wb-tbtn--ghost wb-only-wide" title={foldSide ? t.showSide : t.hideSide} aria-label={foldSide ? t.showSide : t.hideSide} aria-pressed={foldSide} onClick={() => toggleFold("side")}>{foldSide ? `◧ ${t.showSide}` : "⇥"}</button>
        <input ref={fileRef} type="file" accept="image/*" hidden aria-label={t.image} onChange={(e) => { void insertImage(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      <div className="wb-main">
        <div className="wb-tools" role="toolbar" aria-label={t.tools}>
          <small>{t.pens}</small>
          {PEN_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              className={`wb-pen${tool === "pen" && pen === c ? " is-on" : ""}`}
              style={{ background: PEN_COLORS[c] }}
              aria-label={t.pen(t.penNames[c])}
              title={t.pen(t.penNames[c])}
              aria-pressed={tool === "pen" && pen === c}
              onClick={() => { setPen(c); setTool("pen"); }}
            />
          ))}
          <small>{t.size}</small>
          {PEN_SIZES.map((s) => (
            <button key={s} type="button" className={`wb-tb${size === s ? " is-on" : ""}`} aria-label={t.sizeN(s)} title={t.sizeN(s)} aria-pressed={size === s} onClick={() => setSize(s)}>
              <i style={{ width: s + 3, height: s + 3 }} />
            </button>
          ))}
          <small>{t.tools}</small>
          <button type="button" className={`wb-tb${tool === "erase" ? " is-on" : ""}`} aria-label={t.eraser} title={t.eraser} aria-pressed={tool === "erase"} onClick={() => setTool(tool === "erase" ? "pen" : "erase")}>🧽</button>
          <button type="button" className="wb-tb" aria-label={t.undo} title={t.undo} onClick={() => engineRef.current?.undo()}>↶</button>
          <button type="button" className="wb-tb" aria-label={t.redo} title={t.redo} onClick={() => engineRef.current?.redo()}>↷</button>
          <button type="button" className="wb-tb" aria-label={t.clear} title={t.clear} onClick={() => setDialog({ kind: "clear" })}>🗑️</button>
        </div>

        <div className="wb-desk" ref={deskRef} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void insertImage([...e.dataTransfer.files].find((f) => f.type.startsWith("image/"))); }}>
          <div className="wb-paper" ref={paperRef} data-testid="wb-paper">
            <svg className="wb-bg" ref={bgRef} aria-hidden="true" />
            <div className="wb-objs" ref={objsRef} />
            <canvas className="wb-ink" ref={inkRef} data-testid="wb-ink" aria-label={t.title} />
            <div className="wb-grips" ref={gripsRef} />
            <div className="wb-pcs" ref={piecesRef} />
            <div className="wb-cov" ref={coversRef} />
          </div>
          <div className="wb-trash" ref={trashRef} aria-hidden="true">{t.trash}</div>
          {welcome && (
            <div className="wb-welcome" role="status">
              <span>{t.welcome}</span>
              <button type="button" aria-label={t.welcomeClose} title={t.welcomeClose} onClick={() => setWelcome(false)}>✕</button>
            </div>
          )}
          <nav className="wb-pages" aria-label={t.page}>
            {Array.from({ length: pageCount }, (_, i) => (
              <button key={i} type="button" className={i === cur ? "is-on" : ""} aria-current={i === cur ? "page" : undefined} aria-label={t.pageN(i + 1)} onClick={() => engineRef.current?.goTo(i)}>
                {i === cur ? `${t.page} ` : ""}{i + 1}
              </button>
            ))}
            <button type="button" aria-label={t.addPage} title={t.addPage} onClick={addPage}>＋</button>
            <button type="button" className="wb-pages__ex" title={t.examplesTitle} onClick={addExamples}>{t.examples}</button>
            {pageCount > 1 && <button type="button" aria-label={t.deletePage} title={t.deletePage} onClick={() => setDialog({ kind: "deletePage" })}>✕</button>}
          </nav>
        </div>

        <aside className="wb-side">
          <section className="wb-card" ref={paperCardRef} aria-label={t.boardCard}>
            <h2>{t.boardCard}</h2>
            <div className="wb-lbl">{t.paperSize}</div>
            <div className="wb-chips">
              {PAPERS.map(({ id }) => (
                <button key={id} type="button" className={view.paper === id ? "is-on" : ""} aria-pressed={view.paper === id} onClick={() => engineRef.current?.setPaper(id as PaperId)}>{t.papers[id]}</button>
              ))}
            </div>
            <div className="wb-lbl">{t.background}</div>
            <div className="wb-chips">
              {LINES.map((id) => (
                <button key={id} type="button" className={view.bg === id ? "is-on" : ""} aria-pressed={view.bg === id} onClick={() => engineRef.current?.setBackground(id as LineId)}>{t.lines[id]}</button>
              ))}
            </div>
            <p className="wb-note">{t.boardNote}</p>
          </section>

          <section className="wb-card" ref={insertCardRef} aria-label={t.insertCard}>
            <h2>{t.insertCard}</h2>
            <div className="wb-chips wb-chips--tabs" role="tablist">
              {t.insertTabs.map((label, i) => (
                <button key={label} type="button" role="tab" aria-selected={itab === i} className={itab === i ? "is-on" : ""} onClick={() => setItab(i)}>{label}</button>
              ))}
            </div>
            <div className="wb-thumbs">
              {TEMPLATE_TABS[itab].map((def) => {
                const locked = !limits.canUseTemplate(itab, def.id);
                const a = Math.max(1, Math.min(def.aspect, 2));
                return (
                  <button key={def.id} type="button" data-template={def.id} className={locked ? "is-locked" : ""} aria-label={def.label[lang]} onClick={() => insertTemplate(itab, def.id, def.aspect)}>
                    <span className="wb-thumb" style={{ aspectRatio: `${a}` }} dangerouslySetInnerHTML={{ __html: templateSvg(def.id, 320, Math.round(320 / a), lang) }} />
                    {def.label[lang]}
                    {locked && <b className="wb-lock">{t.locked}</b>}
                  </button>
                );
              })}
            </div>
            <p className="wb-note">{t.insertNote}</p>
          </section>

          <section className="wb-card" aria-label={t.stampCard}>
            <h2>{t.stampCard}</h2>
            <div className="wb-chips wb-chips--tabs" role="tablist">
              {STAMP_TABS.map((tab, i) => (
                <button key={tab.id} type="button" role="tab" aria-selected={stab === i} className={stab === i ? "is-on" : ""} onClick={() => setStab(i)}>{tab.label[lang]}</button>
              ))}
            </div>
            <div className="wb-stamps">
              {stampTab.items.map(([ch, k]) => (
                <button
                  key={ch}
                  type="button"
                  className={k === "e" || ch.length > 1 ? "is-small" : ""}
                  style={{ color: k === "e" ? undefined : PEN_COLORS[k] }}
                  aria-label={ch}
                  onClick={() => addStamp(ch, k)}
                >
                  {COMBINING_MARK.test(ch) ? `◌${ch}` : ch}
                </button>
              ))}
            </div>
            <div className="wb-chips wb-chips--row">
              <span className="wb-lbl">{t.size}</span>
              {STAMP_SIZES.map((s, i) => (
                <button key={s} type="button" className={psz === s ? "is-on" : ""} aria-pressed={psz === s} onClick={() => setPsz(s)}>{t.stampSizes[i]}</button>
              ))}
              <button type="button" className={faint ? "is-on" : ""} aria-pressed={faint} onClick={() => { setFaint(!faint); showToast(faint ? t.faintOff : t.faintOn); }}>{t.faint}</button>
            </div>
            <p className="wb-note">{stampNote} · {t.stampNotes.trash}</p>
          </section>

          <section className="wb-card" ref={timerCardRef} aria-label={t.timerCard}>
            <h2>{t.timerCard}</h2>
            <div className={`wb-timer${timerLeft === 0 && timerEnd === null ? " is-end" : ""}`} role="timer" aria-live="off">{timerText}</div>
            <div className="wb-chips wb-chips--center">
              {TIMER_SECONDS.map((s, i) => <button key={s} type="button" onClick={() => startTimer(s)}>{t.timerChips[i]}</button>)}
              <button type="button" onClick={() => startTimer(0)}>{t.stop}</button>
            </div>
          </section>
        </aside>
      </div>

      {dialog && (
        <DialogBox onClose={() => setDialog(null)} label={dialogLabel(dialog, t, cur)}>
          {dialog.kind === "text" && (
            <TextDialog dialog={dialog} t={t} onChange={setDialog} onOk={() => commitText(dialog)} onCancel={() => setDialog(null)} />
          )}
          {dialog.kind === "clear" && (
            <>
              <h3>{t.clearTitle}</h3>
              <p className="wb-dlg__muted">{t.clearBody}</p>
              <div className="wb-dlg__row">
                <button type="button" className="wb-btn wb-btn--primary" onClick={() => { engineRef.current?.clearPage(); setDialog(null); }}>{t.clearOk}</button>
                <button type="button" className="wb-btn" onClick={() => setDialog(null)}>{t.cancel}</button>
              </div>
            </>
          )}
          {dialog.kind === "deletePage" && (
            <>
              <h3>{t.deletePageTitle(cur + 1)}</h3>
              <div className="wb-dlg__row">
                <button type="button" className="wb-btn wb-btn--primary" onClick={() => { engineRef.current?.deletePage(); setDialog(null); }}>{t.deletePageOk}</button>
                <button type="button" className="wb-btn" onClick={() => setDialog(null)}>{t.cancel}</button>
              </div>
            </>
          )}
          {dialog.kind === "print" && (
            <>
              <h3>{t.printTitle}</h3>
              <div className="wb-dlg__row">
                <button type="button" className="wb-btn wb-btn--primary" onClick={() => void printNow(false)}>{t.printOpen}</button>
                <button type="button" className="wb-btn wb-btn--primary" onClick={() => void printNow(true)}>{t.printHidden}</button>
                <button type="button" className="wb-btn" onClick={() => setDialog(null)}>{t.cancel}</button>
              </div>
            </>
          )}
          {dialog.kind === "upgrade" && (
            <>
              <h3>{dialog.reason === "template" ? t.upgradeTemplate : t.upgradeTitle}</h3>
              <p className="wb-dlg__muted">{dialog.reason === "pages" ? t.upgradePages : dialog.reason === "export" ? t.upgradeExport : t.upgradeTitle}</p>
              <div className="wb-dlg__row">
                <Link prefetch={false} className="wb-btn wb-btn--primary" href={lang === "en" ? "/en/membership" : "/membership"}>{t.upgradeCta}</Link>
                {dialog.then
                  ? <button type="button" className="wb-btn" onClick={() => { const then = dialog.then; setDialog(null); then?.(); }}>{t.continueFree}</button>
                  : <button type="button" className="wb-btn" onClick={() => setDialog(null)}>{t.cancel}</button>}
              </div>
            </>
          )}
        </DialogBox>
      )}

      <div className={`wb-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite">{toast}</div>

      {printJob && createPortal(
        <div className="wb-print">
          <style>{`@page { size: ${printJob.size}; margin: 0; }`}</style>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local picture made in the browser */}
          <img src={printJob.src} alt="" onLoad={() => window.setTimeout(() => window.print(), 50)} />
        </div>,
        document.body,
      )}
    </div>
  );
}

function dialogLabel(dialog: Dialog, t: (typeof WHITEBOARD_TEXT)["th"], cur: number): string {
  switch (dialog.kind) {
    case "text": return dialog.index >= 0 ? t.textEdit : t.textNew;
    case "clear": return t.clearTitle;
    case "deletePage": return t.deletePageTitle(cur + 1);
    case "print": return t.printTitle;
    default: return t.upgradeTitle;
  }
}

function DialogBox({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = boxRef.current?.querySelector<HTMLElement>("textarea, button, a");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="wb-dlg" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="wb-dlg__box" role="dialog" aria-modal="true" aria-label={label} ref={boxRef}>{children}</div>
    </div>
  );
}

function TextDialog({ dialog, t, onChange, onOk, onCancel }: {
  dialog: Extract<Dialog, { kind: "text" }>;
  t: (typeof WHITEBOARD_TEXT)["th"];
  onChange: (d: Dialog) => void;
  onOk: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <h3>{dialog.index >= 0 ? t.textEdit : t.textNew}</h3>
      <textarea
        className="wb-dlg__text"
        rows={4}
        value={dialog.txt}
        placeholder={t.textPlaceholder}
        aria-label={dialog.index >= 0 ? t.textEdit : t.textNew}
        maxLength={2000}
        onChange={(e) => onChange({ ...dialog, txt: e.target.value })}
        onFocus={(e) => { const end = e.target.value.length; e.target.setSelectionRange(end, end); }}
      />
      <div className="wb-lbl">{t.size}</div>
      <div className="wb-chips wb-chips--center">
        {TEXT_SIZES.map((fs, i) => (
          <button key={fs} type="button" className={dialog.fs === fs ? "is-on" : ""} aria-pressed={dialog.fs === fs} onClick={() => onChange({ ...dialog, fs })}>{t.textSizes[i]}</button>
        ))}
      </div>
      <div className="wb-lbl">{t.color}</div>
      <div className="wb-chips wb-chips--center">
        {PEN_ORDER.map((c) => (
          <button key={c} type="button" className={dialog.c === c ? "is-on" : ""} aria-pressed={dialog.c === c} onClick={() => onChange({ ...dialog, c })}>
            <span className="wb-dot" style={{ background: PEN_COLORS[c] }} /> {t.penNames[c]}
          </button>
        ))}
      </div>
      <div className="wb-dlg__row">
        <button type="button" className="wb-btn wb-btn--primary" onClick={onOk}>{t.ok}</button>
        <button type="button" className="wb-btn" onClick={onCancel}>{t.cancel}</button>
      </div>
      {dialog.index >= 0 && <p className="wb-note">{t.textDeleteNote}</p>}
    </>
  );
}
