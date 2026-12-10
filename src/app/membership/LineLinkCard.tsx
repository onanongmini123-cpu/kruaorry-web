"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LINE_ADD_FRIEND_URL, lineLinkSendHref, parseLineLink, type LineLinkState } from "@/lib/lineLink";
import "./LineLinkCard.css";

const TEXT = {
  th: {
    title: "รับแจ้งเตือนทาง LINE ก่อนทดลองหมด",
    sub: "ครูอรรี่จะทักไป 1 วันก่อนหมด ไม่พลาดสื่อที่ใช้อยู่",
    step1: <>แอดเพื่อน LINE <b>KruAorry</b></>,
    add: "แอดเพื่อน",
    step2: "กดปุ่มนี้ แล้วกด \"ส่ง\" ในแชต",
    typed: "ข้อความจะพิมพ์ให้อัตโนมัติ:",
    copyTyped: "คัดลอกรหัสนี้ แล้ววางส่งในแชต:",
    send: "ส่งรหัสใน LINE",
    copySend: "คัดลอกรหัส แล้วเปิด LINE",
    copied: "คัดลอกแล้ว",
    foot: (code: string) => `ใช้คอมอยู่? เปิด LINE แล้วพิมพ์รหัส ${code} ส่งในแชต KruAorry ได้เลย · ยกเลิกได้ทุกเมื่อด้วยการพิมพ์ "ยกเลิกแจ้งเตือน" หรือบล็อก`,
    linked: "เชื่อม LINE แล้ว · ครูอรรี่จะแจ้งเตือนทาง LINE ก่อนทดลองหมด 1 วัน",
    refresh: "ส่งรหัสแล้ว? กดเพื่อตรวจสถานะ",
  },
  en: {
    title: "Get a LINE reminder before your trial ends",
    sub: "Kru Aorry will message you 1 day before it ends",
    step1: <>Add <b>KruAorry</b> as a LINE friend</>,
    add: "Add friend",
    step2: "Tap this, then press \"Send\" in the chat",
    typed: "The message is typed for you:",
    copyTyped: "Copy this code, then paste and send it in the chat:",
    send: "Send code in LINE",
    copySend: "Copy code and open LINE",
    copied: "Copied",
    foot: (code: string) => `On a computer? Open LINE and send ${code} to the KruAorry chat · Stop any time by sending "ยกเลิกแจ้งเตือน" or blocking`,
    linked: "LINE linked · Kru Aorry will remind you on LINE 1 day before your trial ends",
    refresh: "Sent the code? Tap to check",
  },
} as const;

/** 087 card on the membership page while a free trial is running. Any read error hides it. */
export function LineLinkCard({ supabase, lang }: { supabase: SupabaseClient; lang: "th" | "en" }) {
  const [state, setState] = useState<LineLinkState | null>(null);
  const [copied, setCopied] = useState(false);
  const [version, setVersion] = useState(0);
  const t = TEXT[lang];

  useEffect(() => {
    let active = true;
    void Promise.resolve(supabase.rpc("my_line_link")).then(({ data, error }) => {
      if (active && !error) setState(parseLineLink(data));
    });
    return () => { active = false; };
  }, [supabase, version]);

  if (!state) return null;
  if (state.linked) {
    return <p role="status" className="kru-line-link kru-line-link--done"><span aria-hidden="true">✅</span>{t.linked}</p>;
  }

  const send = lineLinkSendHref(process.env.NEXT_PUBLIC_LINE_OA_ID, state.code, lang);
  const copy = async () => {
    try { await navigator.clipboard.writeText(state.code); setCopied(true); } catch { /* the code is on screen */ }
  };

  return (
    <section className="kru-line-link" aria-label={t.title}>
      <div className="kru-line-link__head">
        <span className="kru-line-link__logo" aria-hidden="true">LINE</span>
        <div><strong>{t.title}</strong><small>{t.sub}</small></div>
      </div>
      <ol className="kru-line-link__steps">
        <li><span className="kru-line-link__n" aria-hidden="true">1</span><span className="kru-line-link__t">{t.step1}</span>
          <a className="kru-line-link__btn" href={LINE_ADD_FRIEND_URL} target="_blank" rel="noopener noreferrer">{t.add}</a></li>
        <li><span className="kru-line-link__n" aria-hidden="true">2</span>
          <span className="kru-line-link__t">{t.step2}<small>{send.copyFirst ? t.copyTyped : t.typed} <code>{state.code}</code></small></span>
          <a className="kru-line-link__btn kru-line-link__btn--outline" href={send.href} target="_blank" rel="noopener noreferrer"
            onClick={() => { if (send.copyFirst) void copy(); }}>
            {send.copyFirst ? (copied ? t.copied : t.copySend) : t.send}
          </a></li>
      </ol>
      <p className="kru-line-link__foot">{t.foot(state.code)}</p>
      <button type="button" className="kru-line-link__refresh" onClick={() => setVersion((v) => v + 1)}>{t.refresh}</button>
    </section>
  );
}
