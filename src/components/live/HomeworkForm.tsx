"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { BarChart3, Backpack, Check, Copy } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { trackEvent } from "@/lib/analytics";
import {
  HOMEWORK_FREE_STUDENTS,
  HOMEWORK_MAX_DAYS,
  createHomework,
  dateInputValue,
  defaultDueDate,
  dueFromDateInput,
} from "@/lib/liveQuizHomework";
import { homeworkText } from "@/lib/liveQuizHomeworkText";
import type { LiveLang } from "@/lib/liveQuizText";
import "./HomeworkForm.css";

const NAME_KEY = "kruaorry.homework.teacherName";

export function homeworkUrl(code: string): string {
  const origin = typeof window === "undefined" ? "https://kruaorry.com" : window.location.origin;
  return `${origin}/hw/${code}`;
}

function rememberedName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Give a question set as homework: settings, then the link / QR / code to send to students. */
export function HomeworkForm({
  supabase,
  source,
  title,
  lang,
  note,
}: {
  supabase: SupabaseClient;
  source: { setId: string } | { libraryCode: string };
  title: string;
  lang: LiveLang;
  note?: string | null;
}) {
  const t = homeworkText(lang);
  const [today] = useState(() => new Date());
  const [teacherName, setTeacherName] = useState(rememberedName);
  const [due, setDue] = useState(() => dateInputValue(defaultDueDate(today)));
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleChoices, setShuffleChoices] = useState(true);
  const [showAnswers, setShowAnswers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"limit" | "date" | "signin" | "failed" | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const dueAt = dueFromDateInput(due);
    if (!dueAt) {
      setProblem("date");
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await createHomework(supabase, source, {
      teacherName,
      dueAt: dueAt.toISOString(),
      shuffleQuestions,
      shuffleChoices,
      showAnswers,
    });
    setBusy(false);
    if (!result.ok) {
      setProblem(result.code === "limit" ? "limit" : result.code === "invalid" ? "date" : result.code === "signin" ? "signin" : "failed");
      return;
    }
    try {
      window.localStorage.setItem(NAME_KEY, teacherName.trim());
    } catch {
      // Remembering the name is only a convenience.
    }
    trackEvent("homework_create", { source: "setId" in source ? "set" : "library", mode: showAnswers ? "practice" : "test" });
    setCode(result.value);
  };

  if (code) return <HomeworkShare code={code} title={title} lang={lang} />;

  const max = dateInputValue(new Date(today.getTime() + (HOMEWORK_MAX_DAYS - 1) * 864e5));
  return (
    <form className="kru-hwf" onSubmit={create}>
      <p className="kru-hwf__hint">{t.assignIntro}</p>
      {note && <p className="kru-hwf__hint">{note}</p>}
      <label className="kru-hwf__field">
        <span>{t.teacherName}</span>
        <input className="kru-input" maxLength={40} placeholder={t.teacherNamePlaceholder} value={teacherName} onChange={(event) => setTeacherName(event.target.value)} />
      </label>
      <label className="kru-hwf__field">
        <span>{t.dueDate}</span>
        <input className="kru-input" type="date" min={dateInputValue(today)} max={max} value={due} onChange={(event) => setDue(event.target.value)} required />
        <small>{t.dueDateHint}</small>
      </label>
      <label className="kru-hwf__check"><input type="checkbox" checked={shuffleQuestions} onChange={(event) => setShuffleQuestions(event.target.checked)} /> {t.shuffleQuestions}</label>
      <label className="kru-hwf__check"><input type="checkbox" checked={shuffleChoices} onChange={(event) => setShuffleChoices(event.target.checked)} /> {t.shuffleChoices}</label>
      <label className="kru-hwf__check">
        <input type="checkbox" checked={showAnswers} onChange={(event) => setShowAnswers(event.target.checked)} />
        <span>{t.showAnswers}<small>{t.showAnswersOff}</small></span>
      </label>
      {problem && (
        <p className="kru-hwf__msg" role="alert">
          {problem === "limit" ? <>{t.limitFree} <Link href={lang === "en" ? "/en/membership" : "/membership"}>→</Link></>
            : problem === "date" ? t.badDate
            : problem === "signin" ? t.needSignin
            : t.createFailed}
        </p>
      )}
      <div>
        <Button type="submit" icon={Backpack} loading={busy}>{busy ? t.creating : t.create}</Button>
      </div>
      <p className="kru-hwf__small">{t.freeNote(HOMEWORK_FREE_STUDENTS)}</p>
    </form>
  );
}

/** After creating: link, LINE, QR and the 7-digit code for /play. */
export function HomeworkShare({ code, title, lang, compact = false }: { code: string; title: string; lang: LiveLang; compact?: boolean }) {
  const t = homeworkText(lang);
  const url = homeworkUrl(code);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#1d1640", light: "#ffffff" } })
      .then((data) => { if (active) setQr(data); })
      .catch(() => { if (active) setQr(null); });
    return () => { active = false; };
  }, [url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const lineHref = `https://line.me/R/msg/text/?${encodeURIComponent(`${t.brand}: ${title}\n${url}`)}`;
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  return (
    <div className="kru-hwf">
      {!compact && <p className="kru-hwf__ok"><Check size={18} aria-hidden="true" /> {t.created}</p>}
      <div className="kru-hwf__link">
        <input className="kru-input" value={url} readOnly aria-label={t.copyLink} onFocus={(event) => event.target.select()} />
        <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? t.copied : t.copyLink}</Button>
      </div>
      <div className="kru-hwf__more">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr && <img src={qr} alt={`QR ${t.homeworkCode} ${spaced}`} width={132} height={132} className="kru-hwf__qr" />}
        <div className="kru-hwf__code">
          <span>{t.homeworkCode}</span>
          <b>{spaced}</b>
          <small>{t.orPlay} <span>kruaorry.com/play</span></small>
        </div>
      </div>
      <div className="kru-hwf__actions">
        <a className="kru-btn kru-btn--secondary" href={lineHref} target="_blank" rel="noopener noreferrer">{t.shareLine}</a>
        {!compact && <Link className="kru-btn kru-btn--ghost" href={`/app/live/homework/${code}`}><BarChart3 size={18} aria-hidden="true" /> {t.seeResults}</Link>}
      </div>
    </div>
  );
}
