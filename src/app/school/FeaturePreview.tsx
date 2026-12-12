"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { trackEvent } from "@/lib/analytics";
import { QUOTE_MESSAGE, SCHOOL_TEXT as T, featurePreviewSrc, lineOaMessageUrl } from "@/lib/schoolPack";
import { LineButton } from "./LineButton";

const FEATURES = T.benefits;
const SWIPE = 60;

/**
 * "ครูทุกคนได้" (รอบ 3): six icons, each opens a preview in a native <dialog> (focus stays inside,
 * Esc closes, screen readers hear a modal). A bottom sheet under 768px, a centred box above.
 * Closes with ✕, a tap on the dark backdrop, Esc, or a swipe down; ‹ › or a sideways swipe moves
 * to the next feature. The picture is only put in the page while the preview is open.
 */
export function FeaturePreview() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef(0);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);

  const close = useCallback(() => dialogRef.current?.close(), []);
  const step = useCallback((by: number) => {
    setIndex((i) => (i === null ? i : (i + by + FEATURES.length) % FEATURES.length));
  }, []);

  const open = (i: number, opener: HTMLButtonElement) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    openerRef.current = opener;
    scrollRef.current = window.scrollY;
    setIndex(i);
    document.documentElement.classList.add("kru-school-preview-open");
    if (!dialog.open) dialog.showModal();
    trackEvent("school_feature_preview", { feature: FEATURES[i].id });
  };

  // Whatever closed it (✕, backdrop, Esc, swipe): unlock the page, put it back where it was, return focus.
  const onClosed = () => {
    document.documentElement.classList.remove("kru-school-preview-open");
    window.scrollTo({ top: scrollRef.current });
    openerRef.current?.focus({ preventScroll: true });
    setIndex(null);
  };

  useEffect(() => () => document.documentElement.classList.remove("kru-school-preview-open"), []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
    if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
    // Keep Tab inside the preview: some browsers let it leave a modal dialog for the page's own overlays.
    if (event.key === "Tab" && dialogRef.current) {
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>("button, a[href]")];
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  };
  const onTouchStart = (event: TouchEvent) => {
    const t = event.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (dy > SWIPE * 1.5 && Math.abs(dy) > Math.abs(dx) && window.matchMedia("(max-width: 767px)").matches) close();
  };

  const feature = index === null ? null : FEATURES[index];
  return (
    <>
      <ul className="kru-school-icons">
        {FEATURES.map((item, i) => (
          <li key={item.id}>
            <button type="button" aria-haspopup="dialog" data-feature={item.id} onClick={(event) => open(i, event.currentTarget)}>
              <span aria-hidden="true">{item.icon}</span>
              {item.short}
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialogRef}
        className="kru-school-preview kru-school-noprint"
        aria-labelledby="kru-school-preview-title"
        onClose={onClosed}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {feature && (
          <div className="kru-school-preview__box">
            <button type="button" className="kru-school-preview__close" onClick={close} aria-label={T.previewClose}>✕</button>
            <div className="kru-school-preview__media">
              {/* eslint-disable-next-line @next/next/no-img-element -- a ready-made 1200px webp; no resizing service */}
              <img key={feature.id} src={featurePreviewSrc(feature.id)} alt={feature.title} width={1200} height={750} decoding="async" />
              <button type="button" className="kru-school-preview__nav is-prev" onClick={() => step(-1)} aria-label={T.previewPrev}>‹</button>
              <button type="button" className="kru-school-preview__nav is-next" onClick={() => step(1)} aria-label={T.previewNext}>›</button>
            </div>
            <h3 id="kru-school-preview-title">{feature.title}</h3>
            <p>{feature.preview}</p>
            <LineButton href={lineOaMessageUrl(QUOTE_MESSAGE)} placement={`preview_${feature.id}`} className="kru-school-line--block">{T.heroLine}</LineButton>
          </div>
        )}
      </dialog>
    </>
  );
}
