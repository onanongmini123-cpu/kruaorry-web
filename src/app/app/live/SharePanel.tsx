"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Link2, Link2Off, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { trackEvent } from "@/lib/analytics";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import { shareLiveQuizSet } from "@/lib/liveQuizData";
import { liveText, type LiveLang } from "@/lib/liveQuizText";

export function shareUrl(code: string): string {
  const origin = typeof window === "undefined" ? "https://kruaorry.com" : window.location.origin;
  return `${origin}/s/${code}`;
}

/** Turn a set's share link on or off, and hand the link out (copy, LINE, QR). */
export function SharePanel({
  supabase,
  set,
  lang,
  onChange,
  onClose,
}: {
  supabase: SupabaseClient;
  set: LiveQuizSet;
  lang: LiveLang;
  onChange: (code: string | null) => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  const code = set.shareCode ?? null;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const url = code ? shareUrl(code) : "";

  useEffect(() => {
    if (!url) return;
    let active = true;
    QRCode.toDataURL(url, { margin: 1, width: 200, color: { dark: "#1d1640", light: "#ffffff" } })
      .then((data) => { if (active) setQr(data); })
      .catch(() => { if (active) setQr(null); });
    return () => { active = false; };
  }, [url]);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setMessage(null);
    const result = await shareLiveQuizSet(supabase, set.id, on);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.code === "missing" ? t.missing : t.shareError);
      return;
    }
    if (on) trackEvent("share_link_create");
    else setMessage(t.shareStopped);
    setCopied(false);
    onChange(result.value);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const lineHref = `https://line.me/R/msg/text/?${encodeURIComponent(`${set.title}\n${url}`)}`;

  return (
    <div className="kru-live-picker__backdrop" role="dialog" aria-modal="true" aria-label={t.shareTitle} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div className="kru-live-picker kru-live-share">
        <div className="kru-live-picker__head">
          <h2>{t.shareTitle}</h2>
          <button type="button" className="kru-live-icon" onClick={onClose} aria-label={t.close}><X size={20} aria-hidden="true" /></button>
        </div>
        <p className="kru-live-share__set"><b>{set.title}</b> · {t.sharedCount(set.questions.length)}</p>
        <p className="kru-live-hint">{t.shareIntro}</p>

        {code ? (
          <>
            <p className="kru-live-share__on"><Link2 size={18} aria-hidden="true" /> {t.shareOn}</p>
            <div className="kru-live-share__link">
              <input className="kru-input" value={url} readOnly aria-label={t.shareTitle} onFocus={(event) => event.target.select()} />
              <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? t.shareCopied : t.shareCopy}</Button>
            </div>
            <div className="kru-live-share__more">
              <a className="kru-btn kru-btn--secondary" href={lineHref} target="_blank" rel="noopener noreferrer">{t.shareLine}</a>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr && <img src={qr} alt={t.shareQr} width={120} height={120} className="kru-live-share__qr" />}
            </div>
            <div className="kru-live-picker__foot">
              <Button variant="ghost" icon={Link2Off} onClick={() => toggle(false)} loading={busy}>{t.shareStop}</Button>
            </div>
          </>
        ) : (
          <div>
            <Button icon={Link2} onClick={() => toggle(true)} loading={busy}>{t.shareMake}</Button>
          </div>
        )}
        {message && <p className="kru-live-hint" role="status">{message}</p>}
      </div>
    </div>
  );
}
