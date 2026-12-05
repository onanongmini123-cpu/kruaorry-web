"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, MoreHorizontal, Share2, X } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { SITE_ORIGIN } from "@/lib/site";
import { facebookShareUrl, libraryShareText, libraryShareUrl, lineShareUrl } from "@/lib/libraryShare";
import { QuizImage } from "@/components/live/QuizImage";
import { isMediaPath } from "@/lib/liveQuizMediaPath";

/** "แชร์" in the action row of a library set (ครูเลือกแบบ A, 5 ธ.ค.): opens a sheet with LINE, Facebook, copy and more. */
export function ShareButton({ code, title, cover }: { code: string; title: string; cover: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="kru-btn kru-btn--primary kru-fg-share"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          trackEvent("library_share", { stage: "open" });
        }}
      >
        <Share2 size={18} aria-hidden="true" /> แชร์
      </button>
      {open && <ShareSheet code={code} title={title} cover={cover} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareSheet({ code, title, cover, onClose }: { code: string; title: string; cover: string; onClose: () => void }) {
  const url = libraryShareUrl(typeof window === "undefined" ? SITE_ORIGIN : window.location.origin, code);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const [copied, setCopied] = useState<"yes" | "manual" | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    trackEvent("library_share", { source: "copy" });
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      linkRef.current?.select();
      setCopied("manual");
    }
  };

  const more = async () => {
    trackEvent("library_share", { source: "more" });
    try {
      await navigator.share({ title, text: libraryShareText(title), url });
    } catch {
      // Closed the phone's menu: nothing to do.
    }
  };

  return (
    <div className="kru-fg-sheet" role="presentation" onClick={onClose}>
      <div className="kru-fg-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="kru-fg-share-title" onClick={(event) => event.stopPropagation()}>
        <span className="kru-fg-sheet__grab" aria-hidden="true" />
        <div className="kru-fg-sheet__head">
          <h2 id="kru-fg-share-title">แชร์เกมนี้ให้เพื่อนครู</h2>
          <button ref={closeRef} type="button" className="kru-fg-sheet__close" onClick={onClose} aria-label="ปิด">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="kru-fg-sheet__preview">
          <span className="kru-fg-sheet__cover" aria-hidden="true">
            {isMediaPath(cover) ? <QuizImage path={cover} alt="" /> : cover}
          </span>
          <span>
            <b>{title}</b>
            <small>kruaorry.com · กดเล่นได้เลย ไม่ต้องสมัคร</small>
          </span>
        </div>
        <div className="kru-fg-sheet__targets">
          <a className="kru-fg-target" href={lineShareUrl(url)} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("library_share", { source: "line" })}>
            <span className="kru-fg-target__dot kru-fg-target__dot--line">LINE</span>
            LINE
          </a>
          <a className="kru-fg-target" href={facebookShareUrl(url)} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("library_share", { source: "facebook" })}>
            <span className="kru-fg-target__dot kru-fg-target__dot--fb">f</span>
            Facebook
          </a>
          <button type="button" className="kru-fg-target" onClick={copy}>
            <span className="kru-fg-target__dot kru-fg-target__dot--copy">{copied === "yes" ? <Check size={22} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}</span>
            {copied === "yes" ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
          </button>
          {canShare && (
            <button type="button" className="kru-fg-target" onClick={more}>
              <span className="kru-fg-target__dot kru-fg-target__dot--more"><MoreHorizontal size={22} aria-hidden="true" /></span>
              อื่น ๆ
            </button>
          )}
        </div>
        <div className="kru-fg-sheet__link">
          <input ref={linkRef} readOnly value={url} aria-label="ลิงก์เกมนี้" onFocus={(event) => event.currentTarget.select()} />
          <button type="button" onClick={copy}>{copied === "yes" ? "คัดลอกแล้ว ✓" : "คัดลอก"}</button>
        </div>
        {copied === "manual" && <p className="kru-fg-sheet__hint" role="status">กดค้างที่ลิงก์ แล้วเลือก “คัดลอก”</p>}
        {copied === "yes" && <p className="kru-fg-sheet__hint" role="status">คัดลอกลิงก์แล้ว วางในแชตได้เลย</p>}
      </div>
    </div>
  );
}
