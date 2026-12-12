"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { parseEmailPrefToken } from "@/lib/emailPrefs";

type State = "loading" | "invalid" | "subscribed" | "optedOut" | "error";

const WORDS = {
  th: {
    title: "ตั้งค่าอีเมลแนะนำการใช้งาน",
    loading: "กำลังตรวจลิงก์…",
    invalid: "ลิงก์นี้ใช้ไม่ได้ ลองเปิดจากอีเมลฉบับล่าสุดอีกครั้ง หรือตอบกลับอีเมลได้เลยค่ะ",
    subscribed: "ตอนนี้คุณครูได้รับอีเมลแนะนำการใช้งานจากครูอรรี่",
    optedOut: "ยกเลิกรับอีเมลแนะนำแล้วค่ะ จะไม่ส่งอีเมลแนะนำอีก (อีเมลยืนยันการสมัครและเปิดสิทธิ์ยังส่งตามปกติ)",
    unsubscribe: "ยืนยันยกเลิกรับอีเมลแนะนำ",
    resubscribe: "กลับมารับอีก",
    error: "บันทึกไม่สำเร็จ ลองอีกครั้ง หรือตอบกลับอีเมลได้เลยค่ะ",
    home: "ไปหน้าแรก",
    switchLang: "English",
  },
  en: {
    title: "Email preferences",
    loading: "Checking your link…",
    invalid: "This link doesn't work. Please open the latest email again, or just reply to it.",
    subscribed: "You currently get tips emails from Kru Aorry.",
    optedOut: "You've unsubscribed from tips emails. We won't send them again (emails confirming your plan still arrive as usual).",
    unsubscribe: "Confirm: stop tips emails",
    resubscribe: "Start receiving them again",
    error: "Couldn't save that. Try again, or reply to the email.",
    home: "Go to the home page",
    switchLang: "ภาษาไทย",
  },
} as const;

export function EmailPreferences() {
  const supabase = useMemo(() => createClient(), []);
  const [lang, setLang] = useState<"th" | "en">("th");
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const t = WORDS[lang];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const parsed = parseEmailPrefToken(new URLSearchParams(window.location.search).get("token"));
      setToken(parsed);
      if (!parsed) { setState("invalid"); return; }
      void supabase.rpc("email_pref_status", { p_token: parsed }).then(({ data, error }) => {
        if (error) setState("error");
        else if (data === null || data === undefined) setState("invalid");
        else setState(data === true ? "optedOut" : "subscribed");
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [supabase]);

  const change = async (optOut: boolean) => {
    if (!token || busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("email_pref_set", { p_token: token, p_opt_out: optOut });
    setBusy(false);
    if (error || data !== true) { setState("error"); return; }
    setState(optOut ? "optedOut" : "subscribed");
  };

  return (
    <main className="kru-pref">
      <div className="kru-pref__card">
        <h1>{t.title}</h1>
        {state === "loading" ? <p role="status">{t.loading}</p> : null}
        {state === "invalid" ? <p role="alert">{t.invalid}</p> : null}
        {state === "error" ? <p role="alert">{t.error}</p> : null}
        {state === "subscribed" ? (
          <>
            <p role="status">{t.subscribed}</p>
            <button type="button" className="kru-pref__btn kru-pref__btn--primary" disabled={busy} onClick={() => void change(true)}>{t.unsubscribe}</button>
          </>
        ) : null}
        {state === "optedOut" ? (
          <>
            <p role="status">{t.optedOut}</p>
            <button type="button" className="kru-pref__btn" disabled={busy} onClick={() => void change(false)}>{t.resubscribe}</button>
          </>
        ) : null}
        {state === "error" && token ? (
          <button type="button" className="kru-pref__btn" disabled={busy} onClick={() => window.location.reload()}>↻</button>
        ) : null}
        <div className="kru-pref__foot">
          <Link href="/">{t.home}</Link>
          <button type="button" className="kru-pref__link" onClick={() => setLang(lang === "th" ? "en" : "th")}>{t.switchLang}</button>
        </div>
      </div>
      <style jsx>{`
        .kru-pref { min-height: 70vh; display: grid; place-items: center; padding: 24px 16px; }
        .kru-pref__card { width: min(100%, 440px); display: grid; gap: 16px; padding: 24px; border: 1px solid var(--border-subtle); border-radius: 16px; background: var(--surface-card); }
        h1 { margin: 0; font-size: 22px; color: var(--text-strong); }
        p { margin: 0; line-height: 1.7; overflow-wrap: anywhere; }
        .kru-pref__btn { min-height: 48px; padding: 10px 18px; border: 1px solid var(--border-brand); border-radius: 12px; background: var(--surface-card); color: var(--brand); font: inherit; font-weight: 700; cursor: pointer; }
        .kru-pref__btn--primary { background: var(--brand); color: #fff; }
        .kru-pref__btn:disabled { opacity: .6; cursor: progress; }
        .kru-pref__foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 44px; }
        .kru-pref__link { min-height: 44px; border: 0; background: none; color: var(--brand); font: inherit; text-decoration: underline; cursor: pointer; }
      `}</style>
    </main>
  );
}
