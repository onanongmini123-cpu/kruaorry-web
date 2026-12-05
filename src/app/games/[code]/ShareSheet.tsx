"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, MoreHorizontal, Share2, X } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { SITE_ORIGIN } from "@/lib/site";
import { facebookShareUrl, libraryShareText, libraryShareUrl, lineShareUrl } from "@/lib/libraryShare";
import { QuizImage } from "@/components/live/QuizImage";
import { isMediaPath } from "@/lib/liveQuizMediaPath";
import { libraryText } from "@/lib/libraryText";
import type { LiveLang } from "@/lib/liveQuizText";

/** "แชร์" in the action row of a library set (ครูเลือกแบบ A, 5 ธ.ค.): opens a sheet with LINE, Facebook, copy and more. */
export function ShareButton({ code, title, cover, lang = "th" }: { code: string; title: string; cover: string; lang?: LiveLang }) {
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
        <Share2 size={18} aria-hidden="true" /> {libraryText(lang).share}
      </button>
      {open && <ShareSheet code={code} title={title} cover={cover} lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareSheet({ code, title, cover, lang, onClose }: { code: string; title: string; cover: string; lang: LiveLang; onClose: () => void }) {
  const t = libraryText(lang);
  const url = libraryShareUrl(typeof window === "undefined" ? SITE_ORIGIN : window.location.origin, code, lang);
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
      await navigator.share({ title, text: libraryShareText(title, lang), url });
    } catch {
      // Closed the phone's menu: nothing to do.
    }
  };

  return (
    <div className="kru-fg-sheet" role="presentation" onClick={onClose}>
      <div className="kru-fg-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="kru-fg-share-title" onClick={(event) => event.stopPropagation()}>
        <span className="kru-fg-sheet__grab" aria-hidden="true" />
        <div className="kru-fg-sheet__head">
          <h2 id="kru-fg-share-title">{t.shareTitle}</h2>
          <button ref={closeRef} type="button" className="kru-fg-sheet__close" onClick={onClose} aria-label={t.close}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="kru-fg-sheet__preview">
          <span className="kru-fg-sheet__cover" aria-hidden="true">
            {isMediaPath(cover) ? <QuizImage path={cover} alt="" /> : cover}
          </span>
          <span>
            <b>{title}</b>
            <small>{t.shareSub}</small>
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
            {copied === "yes" ? t.copied : t.copyLink}
          </button>
          {canShare && (
            <button type="button" className="kru-fg-target" onClick={more}>
              <span className="kru-fg-target__dot kru-fg-target__dot--more"><MoreHorizontal size={22} aria-hidden="true" /></span>
              {t.moreApps}
            </button>
          )}
        </div>
        <div className="kru-fg-sheet__link">
          <input ref={linkRef} readOnly value={url} aria-label={t.linkLabel} onFocus={(event) => event.currentTarget.select()} />
          <button type="button" onClick={copy}>{copied === "yes" ? t.copiedShort : t.copyShort}</button>
        </div>
        {copied === "manual" && <p className="kru-fg-sheet__hint" role="status">{t.copyManualHint}</p>}
        {copied === "yes" && <p className="kru-fg-sheet__hint" role="status">{t.copiedHint}</p>}
      </div>
    </div>
  );
}
