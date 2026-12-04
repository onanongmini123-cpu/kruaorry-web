"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { SpeakButton } from "@/components/live/SpeakButton";
import { trackEvent } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import {
  classNumber,
  homeworkNickname,
  playPlan,
  submitHomework,
  type HomeworkInfo,
  type HomeworkSubmitResult,
} from "@/lib/liveQuizHomework";
import { formatDue, homeworkText, type HomeworkText } from "@/lib/liveQuizHomeworkText";
import type { LiveLang } from "@/lib/liveQuizText";
import { useLiveLang } from "@/lib/useLiveLang";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";
import { isMediaPath } from "@/lib/liveQuizMediaPath";

type Stage = "join" | "play" | "done";

interface Progress {
  stage: Stage;
  nickname: string;
  studentNo: number | null;
  seed: number;
  index: number;
  answers: (number | null)[];
  /** Seconds spent on each question until it was answered (original order). */
  times: number[];
  /** When the question on screen was shown or last answered (ms). */
  since: number;
  result: HomeworkSubmitResult | null;
}

const MAX_SECONDS = 3600;
// Only called from event handlers (answer, next, start), never while rendering.
const clock = () => Date.now();
const fresh = (count: number) => ({ answers: Array.from({ length: count }, () => null), times: Array.from({ length: count }, () => 0), since: clock() });

const storageKey = (code: string) => `kruaorry.homework.${code}`;
const newSeed = () => {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  } catch {
    return Math.floor(Math.random() * 2 ** 32);
  }
};

function readProgress(info: HomeworkInfo): Progress | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(info.code));
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Progress>;
    const count = info.questions.length;
    if (!saved || !homeworkNickname(saved.nickname) || typeof saved.seed !== "number") return null;
    if (!Array.isArray(saved.answers) || saved.answers.length !== count) return null;
    if (saved.stage !== "play" && saved.stage !== "done") return null;
    return {
      stage: saved.stage,
      nickname: homeworkNickname(saved.nickname),
      studentNo: classNumber(saved.studentNo ?? null),
      seed: saved.seed,
      index: Math.min(Math.max(Number(saved.index) || 0, 0), count - 1),
      answers: saved.answers.map((item) => (typeof item === "number" ? item : null)),
      times: Array.isArray(saved.times) && saved.times.length === count
        ? saved.times.map((item) => (typeof item === "number" && item >= 0 ? Math.min(item, MAX_SECONDS) : 0))
        : Array.from({ length: count }, () => 0),
      since: typeof saved.since === "number" ? saved.since : Date.now(),
      result: saved.stage === "done" && saved.result ? saved.result : null,
    };
  } catch {
    return null;
  }
}

function writeProgress(code: string, progress: Progress | null) {
  try {
    if (progress) window.sessionStorage.setItem(storageKey(code), JSON.stringify(progress));
    else window.sessionStorage.removeItem(storageKey(code));
  } catch {
    // Private browsing may refuse storage; the homework still works until the page is refreshed.
  }
}

const subscribeNothing = () => () => undefined;

export function HomeworkPlay({ info }: { info: HomeworkInfo }) {
  // Progress lives in this browser tab, so the page renders in the browser only.
  const inBrowser = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [lang, setLang] = useLiveLang();
  const t = homeworkText(lang);
  return (
    <div className="kru-hw" lang={lang}>
      <header className="kru-hw__bar">
        <div className="kru-hw__bar-in">
          <div className="kru-hw__from">
            <Mascot size={30} decorative />
            <span>{t.from(info.teacherName)}</span>
            <LiveLangToggle lang={lang} onChange={setLang} />
          </div>
          <h1 className="kru-hw__title">{info.title}</h1>
          <p className="kru-hw__meta">{t.count(info.questionCount)} · {t.dueUntil(formatDue(info.dueAt, lang))}</p>
        </div>
      </header>
      {!info.isOpen ? (
        <main className="kru-hw__main">
          <div className="kru-hw__center">
            <span className="kru-hw__hero" aria-hidden="true">⏰</span>
            <h2>{t.closed}</h2>
            <p>{t.closedHint}</p>
          </div>
        </main>
      ) : inBrowser ? (
        <HomeworkRun info={info} lang={lang} t={t} />
      ) : (
        <main className="kru-hw__main" aria-busy="true" />
      )}
    </div>
  );
}

function HomeworkRun({ info, lang, t }: { info: HomeworkInfo; lang: LiveLang; t: HomeworkText }) {
  const supabase = useMemo(() => createClient(), []);
  const [progress, setProgress] = useState<Progress | null>(() => readProgress(info));
  const [nameInput, setNameInput] = useState(() => progress?.nickname ?? "");
  const [numberInput, setNumberInput] = useState(() => (progress?.studentNo ? String(progress.studentNo) : ""));
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    trackEvent("homework_open", { mode: info.showAnswers ? "practice" : "test" });
  }, [info.showAnswers]);

  const save = (next: Progress | null) => {
    setProgress(next);
    writeProgress(info.code, next);
  };

  const plan = useMemo(() => (progress ? playPlan(info, progress.seed) : []), [info, progress]);

  const start = (event: React.FormEvent) => {
    event.preventDefault();
    const nickname = homeworkNickname(nameInput);
    if (!nickname) {
      setMessage(t.needName);
      return;
    }
    const studentNo = classNumber(numberInput);
    if (numberInput.trim() && studentNo === null) {
      setMessage(t.badNumber);
      return;
    }
    setMessage(null);
    save({ stage: "play", nickname, studentNo, seed: newSeed(), index: 0, ...fresh(info.questions.length), result: null });
  };

  if (!progress || progress.stage === "join") {
    return (
      <main className="kru-hw__main">
        <span className="kru-hw__hero" aria-hidden="true">🎒</span>
        <form className="kru-hw__form" onSubmit={start} style={{ display: "grid", gap: 14 }}>
          <label className="kru-hw__field">
            {t.nickname}
            <input
              className="kru-hw__input"
              autoComplete="nickname"
              maxLength={24}
              placeholder={t.nicknamePlaceholder}
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
            />
          </label>
          <label className="kru-hw__field">
            <span>{t.number} <small>{t.numberOptional}</small></span>
            <input
              className="kru-hw__input"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              value={numberInput}
              onChange={(event) => setNumberInput(event.target.value.replace(/\D/g, "").slice(0, 2))}
            />
          </label>
          {message && <p className="kru-hw__msg" role="alert">{message}</p>}
          <button type="submit" className="kru-hw__btn">{t.start}</button>
          <p className="kru-hw__note">{t.startNote}</p>
        </form>
      </main>
    );
  }

  if (progress.stage === "done" && progress.result) {
    return <HomeworkDone info={info} lang={lang} t={t} progress={progress} plan={plan} onAgain={() => {
      save({ ...progress, stage: "play", seed: newSeed(), index: 0, ...fresh(info.questions.length), result: null });
    }} />;
  }

  const step = plan[progress.index];
  const question = info.questions[step.question];
  const chosen = progress.answers[step.question];
  const shownPick = chosen === null ? null : step.choiceOrder.indexOf(chosen);
  const practice = info.showAnswers && typeof question.answer === "number";
  const locked = practice && chosen !== null;
  const isLast = progress.index === plan.length - 1;

  const pick = (shown: number) => {
    if (locked) return;
    const now = clock();
    const answers = [...progress.answers];
    answers[step.question] = step.choiceOrder[shown];
    // Time until the (last) answer on this question; reading the feedback afterwards is not counted.
    const times = [...progress.times];
    times[step.question] = Math.min(MAX_SECONDS, times[step.question] + Math.max(0, (now - progress.since) / 1000));
    save({ ...progress, answers, times, since: now });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(20);
  };

  const next = async () => {
    if (!isLast) {
      save({ ...progress, index: progress.index + 1, since: clock() });
      return;
    }
    setSending(true);
    setMessage(null);
    const times = progress.times.map((seconds, index) => (progress.answers[index] === null ? null : Math.round(seconds)));
    const sent = await submitHomework(supabase, { code: info.code, nickname: progress.nickname, studentNo: progress.studentNo, answers: progress.answers, times });
    setSending(false);
    if (!sent.ok) {
      setMessage(sent.code === "closed" ? t.closed : sent.code === "full" ? t.full : sent.code === "notfound" ? t.notFound : t.sendFailed);
      return;
    }
    trackEvent("homework_submit", { stage: sent.value.first ? "first" : "replay", mode: info.showAnswers ? "practice" : "test" });
    save({ ...progress, stage: "done", result: sent.value });
  };

  const rightNow = practice && chosen !== null ? chosen === question.answer : null;
  const percent = Math.round(((progress.index + (chosen === null ? 0 : 1)) / plan.length) * 100);
  const withPictures = Boolean(question.imgs?.some((img) => isMediaPath(img)));

  return (
    <main className="kru-hw__main">
      <div className="kru-hw__progress-row">
        <span>{t.questionN(progress.index + 1, plan.length)}</span>
      </div>
      <div className="kru-hw__progress" aria-hidden="true"><i style={{ width: `${percent}%` }} /></div>
      <div className={`kru-hw__card${question.pic || isMediaPath(question.img) ? "" : " kru-hw__card--nopic"}`}>
        {!question.listen && <SpeakButton text={question.text} label={t.listen} stopLabel={t.stop} className="kru-hw__speak" />}
        <QuestionPicture question={question} className="kru-hw__pic" imageClassName="kru-hw__photo" eager />
        {question.listen && question.snd ? (
          <div className="kru-hw__listen">
            <SoundButton path={question.snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={progress.index} className="kru-hw__listenbtn" />
            <p className="kru-hw__q">{t.listenPrompt}</p>
            <small>{t.listenAgain}</small>
          </div>
        ) : (
          <div className="kru-hw__qline">
            {question.snd && <SoundButton path={question.snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={progress.index} />}
            <p className="kru-hw__q">{question.text}</p>
          </div>
        )}
      </div>
      <div
        className={`kru-hw__choices${step.choiceOrder.length === 3 ? " kru-hw__choices--3" : ""}${shownPick !== null && shownPick >= 0 ? " has-pick" : ""}`}
        role="group"
        aria-label={question.text}
      >
        {step.choiceOrder.map((original, shown) => {
          const state = shown === shownPick
            ? rightNow === null ? " is-picked" : rightNow ? " is-right" : " is-wrong"
            : "";
          const choiceSound = question.snds?.[original];
          return (
            <div key={original} className={`kru-hw__choicewrap${choiceSound ? " kru-hw__choicewrap--snd" : ""}`}>
            <button
              type="button"
              className={`kru-hw__choice kru-hw__choice--${shown % 4}${withPictures ? ` kru-hw__choice--pic${isMediaPath(question.imgs?.[original]) ? "" : " kru-hw__choice--textonly"}` : ""}${state}`}
              aria-pressed={shown === shownPick}
              disabled={locked && shown !== shownPick}
              onClick={() => pick(shown)}
            >
              <b aria-hidden="true">{shown + 1}</b>
              {withPictures && (
                <i className="kru-hw__choiceimg">
                  {isMediaPath(question.imgs?.[original]) ? <QuizImage path={question.imgs?.[original]} eager /> : null}
                </i>
              )}
              <span>{question.choices[original]}{shown === shownPick && rightNow !== null ? (rightNow ? " ✓" : " ✗") : ""}</span>
            </button>
            {choiceSound && (
              <SoundButton path={choiceSound} label={t.playSound} stopLabel={t.stopSound} variant="mini" autoStopKey={progress.index} className="kru-hw__choicesnd" />
            )}
            </div>
          );
        })}
      </div>
      {question.snds?.some(Boolean) && <p className="kru-hw__soundtip">{t.soundTip}</p>}
      {rightNow !== null && (
        <p className={`kru-hw__toast kru-hw__toast--${rightNow ? "right" : "wrong"}`} role="status">
          <span aria-hidden="true">{rightNow ? "✅" : "❌"}</span> {rightNow ? t.right : t.wrong}
        </p>
      )}
      {message && <p className="kru-hw__msg" role="alert">{message}</p>}
      <button type="button" className="kru-hw__btn" disabled={chosen === null || sending} onClick={next}>
        {sending ? t.sending : isLast ? t.finish : `${t.next} →`}
      </button>
    </main>
  );
}

function HomeworkDone({
  info,
  lang,
  t,
  progress,
  plan,
  onAgain,
}: {
  info: HomeworkInfo;
  lang: LiveLang;
  t: HomeworkText;
  progress: Progress;
  plan: ReturnType<typeof playPlan>;
  onAgain: () => void;
}) {
  const result = progress.result!;
  // Five stars only for a perfect score; any right answer earns at least one.
  const stars = result.total > 0 ? Math.max(result.score > 0 ? 1 : 0, Math.floor((result.score / result.total) * 5)) : 0;
  const wrong = result.right && result.correct
    ? plan
        .map((step, position) => ({ step, position }))
        .filter(({ step }) => result.right?.[step.question] === false)
    : [];
  return (
    <main className="kru-hw__main">
      <section className="kru-hw__score" aria-live="polite">
        <span className="kru-hw__note">{t.scoreOf(progress.nickname, progress.studentNo)}</span>
        <span className="kru-hw__score-big">{result.score}/{result.total}</span>
        <span className="kru-hw__stars" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => <span key={index} className={index < stars ? "" : "off"}>⭐</span>)}
        </span>
        <p className="kru-hw__toast kru-hw__sent"><span aria-hidden="true">📨</span> {result.first ? t.sent : t.sentReplay}</p>
      </section>
      {result.right && result.correct ? (
        <section className="kru-hw__review">
          <h2>{wrong.length === 0 ? t.allRight : t.wrongTitle}</h2>
          {wrong.map(({ step, position }) => {
            const question = info.questions[step.question];
            const mine = progress.answers[step.question];
            const correct = result.correct?.[step.question] ?? -1;
            return (
              <div key={step.question} className="kru-hw__wrong">
                <strong>{lang === "th" ? `ข้อ ${position + 1}` : `Q${position + 1}`} {question.pic && !question.img ? `${question.pic} ` : ""}{question.text}</strong>
                <span>
                  {t.yourAnswer}: {mine === null ? <span className="kru-hw__no">{t.skipped}</span> : <span className="kru-hw__no">{question.choices[mine]}</span>}
                  {" · "}{t.answerIs}: <span className="kru-hw__ok">{question.choices[correct] ?? ""}</span>
                </span>
              </div>
            );
          })}
        </section>
      ) : (
        <p className="kru-hw__note">{t.hiddenAnswers}</p>
      )}
      <div className="kru-hw__foot" style={{ display: "grid", gap: 8 }}>
        <button type="button" className="kru-hw__btn kru-hw__btn--ghost" onClick={onAgain}>{t.again}</button>
        <p className="kru-hw__note">{t.againNote}</p>
      </div>
    </main>
  );
}
