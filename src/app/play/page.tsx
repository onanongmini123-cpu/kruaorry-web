"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { createClient } from "@/lib/supabase/client";
import {
  CHOICE_COLORS,
  LIVE_QUIZ_LIMITS,
  inboxTopic,
  isPlayerId,
  isRoomPin,
  normalizeNickname,
  pinFromInput,
  randomId,
  readSnapshot,
  roomTopic,
  type HostSnapshot,
} from "@/lib/liveQuiz";
import { isLiveQuizRoomOpen } from "@/lib/liveQuizData";
import { choiceLetter, formatNumber, liveText, type LiveLang, type LiveText } from "@/lib/liveQuizText";
import { useLiveLang } from "@/lib/useLiveLang";
import "./play.css";

const SESSION_KEY = "kruaorry.liveQuiz.player";
const JOIN_RETRY_MS = 3000;
const JOIN_ATTEMPTS = 8;

interface Seat { pin: string; pid: string; tag: string; name: string }

type Step =
  | { kind: "pin" }
  | { kind: "name"; pin: string }
  | { kind: "joining"; seat: Seat }
  | { kind: "in"; seat: Seat }
  | { kind: "refused"; seat: Seat }
  | { kind: "lost"; seat: Seat };

function readSeat(): Seat | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const seat = JSON.parse(raw) as Partial<Seat>;
    if (!isRoomPin(seat.pin) || !isPlayerId(seat.pid) || !isPlayerId(seat.tag) || !normalizeNickname(seat.name)) return null;
    return seat as Seat;
  } catch {
    return null;
  }
}

function writeSeat(seat: Seat | null) {
  try {
    if (seat) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(seat));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Private browsing may refuse storage; the game still works until the page is refreshed.
  }
}

/** Where the phone arrived from: a QR link (?pin=) or a refresh in the middle of a game. */
function arrivalStep(): { step: Step; pin: string } {
  const fromUrl = pinFromInput(new URLSearchParams(window.location.search).get("pin") ?? "");
  const seat = readSeat();
  if (seat && (!fromUrl || fromUrl === seat.pin)) return { step: { kind: "joining", seat }, pin: seat.pin };
  if (isRoomPin(fromUrl)) return { step: { kind: "name", pin: fromUrl }, pin: fromUrl };
  return { step: { kind: "pin" }, pin: fromUrl };
}

const subscribeNothing = () => () => undefined;

export default function PlayPage() {
  // The game reads the address bar and session storage, so it renders in the browser only.
  const inBrowser = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!inBrowser) return <main className="kru-play" aria-busy="true" />;
  return <PlayGame />;
}

function PlayGame() {
  const supabase = useMemo(() => createClient(), []);
  const [deviceLang, setDeviceLang] = useLiveLang();
  const [arrival] = useState(arrivalStep);
  const [step, setStep] = useState<Step>(arrival.step);
  const [pinInput, setPinInput] = useState(arrival.pin);
  const [nameInput, setNameInput] = useState("");
  const [message, setMessage] = useState<"codeInvalid" | "codeNotFound" | "nameMissing" | null>(null);
  const [checking, setChecking] = useState(false);
  const [state, setState] = useState<HostSnapshot | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<{ i: number; c: number } | null>(null);
  const [sendError, setSendError] = useState(false);
  const [connectKey, setConnectKey] = useState(0);

  const inbox = useRef<RealtimeChannel | null>(null);
  const currentQuestion = useRef(-1);

  // Inside a room the phone speaks the teacher's language.
  const lang: LiveLang = (step.kind === "in" && state?.lang) || deviceLang;
  const t = liveText(lang);

  const seat = step.kind === "joining" || step.kind === "in" || step.kind === "refused" || step.kind === "lost" ? step.seat : null;

  // Connected to a room: listen to the teacher's screen and ask to join until accepted.
  useEffect(() => {
    if (!seat) return;
    let attempts = 0;
    let accepted = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const send = supabase.channel(inboxTopic(seat.pin));
    inbox.current = send;

    const askToJoin = () => {
      if (accepted) return;
      if (attempts >= JOIN_ATTEMPTS) {
        setStep((current) => (current.kind === "joining" ? { kind: "lost", seat } : current));
        return;
      }
      attempts += 1;
      void send.httpSend("join", { pid: seat.pid, tag: seat.tag, name: seat.name }).catch(() => undefined);
      retry = setTimeout(askToJoin, JOIN_RETRY_MS);
    };

    const room = supabase
      .channel(roomTopic(seat.pin), { config: { broadcast: { self: false, ack: false } } })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        const snapshot = readSnapshot(payload);
        if (!snapshot) return;
        if (snapshot.refused.includes(seat.tag)) {
          accepted = true;
          writeSeat(null);
          setStep({ kind: "refused", seat });
          return;
        }
        const mine = snapshot.roster.find(([tag]) => tag === seat.tag);
        if (!mine && snapshot.phase !== "closed") return;
        if (mine && !accepted) {
          accepted = true;
          if (retry) clearTimeout(retry);
          const confirmed = { ...seat, name: mine[1] };
          writeSeat(confirmed);
          setStep((current) => (current.kind === "joining" || current.kind === "lost" ? { kind: "in", seat: confirmed } : current));
        }
        if (snapshot.phase === "closed" || snapshot.phase === "end") writeSeat(null);
        if (snapshot.question && snapshot.question.i !== currentQuestion.current) {
          currentQuestion.current = snapshot.question.i;
          setPicked(null);
          setSendError(false);
          setDeadline(Date.now() + snapshot.question.remainingMs);
          setNow(Date.now());
        }
        setState(snapshot);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") askToJoin();
      });

    return () => {
      if (retry) clearTimeout(retry);
      void supabase.removeChannel(room);
      void supabase.removeChannel(send);
      inbox.current = null;
    };
    // Reconnect only when the seat itself changes (not on every step update).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seat?.pin, seat?.pid, connectKey, supabase]);

  // Clock for the countdown.
  useEffect(() => {
    if (state?.phase !== "question") return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [state?.phase]);

  const submitPin = async (event: React.FormEvent) => {
    event.preventDefault();
    const pin = pinFromInput(pinInput);
    if (!isRoomPin(pin)) {
      setMessage("codeInvalid");
      return;
    }
    setChecking(true);
    const open = await isLiveQuizRoomOpen(supabase, pin);
    setChecking(false);
    if (open === false) {
      setMessage("codeNotFound");
      return;
    }
    setMessage(null);
    setStep({ kind: "name", pin });
  };

  const submitName = (event: React.FormEvent) => {
    event.preventDefault();
    if (step.kind !== "name") return;
    const name = normalizeNickname(nameInput);
    if (!name) {
      setMessage("nameMissing");
      return;
    }
    setMessage(null);
    const newSeat: Seat = { pin: step.pin, pid: randomId(), tag: randomId(), name };
    writeSeat(newSeat);
    setStep({ kind: "joining", seat: newSeat });
  };

  const answer = useCallback((choice: number) => {
    const question = state?.question;
    const send = inbox.current;
    if (!question || !seat || !send || picked) return;
    setPicked({ i: question.i, c: choice });
    setSendError(false);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
    const payload = { pid: seat.pid, i: question.i, c: choice };
    send.httpSend("answer", payload)
      .catch(() => send.httpSend("answer", payload))
      .catch(() => setSendError(true));
  }, [picked, seat, state?.question]);

  const leave = () => {
    writeSeat(null);
    setState(null);
    setPicked(null);
    currentQuestion.current = -1;
    setNameInput("");
    setStep({ kind: "pin" });
  };

  return (
    <main className="kru-play" lang={lang} data-phase={state?.phase ?? step.kind}>
      <header className="kru-play__top">
        <span className="kru-play__brand"><Mascot size={30} decorative /> KruAorry · {t.brand}</span>
        {seat && step.kind === "in"
          ? <span className="kru-play__me">{seat.name}</span>
          : <LiveLangToggle lang={deviceLang} onChange={setDeviceLang} />}
      </header>

      {step.kind === "pin" && (
        <form className="kru-play__card" onSubmit={submitPin}>
          <Mascot size={72} decorative />
          <h1>{t.enterCode}</h1>
          <p className="kru-play__sub">{t.codeHint}</p>
          <input
            className="kru-play__input kru-play__input--pin"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9 ]*"
            maxLength={7}
            placeholder="123 456"
            aria-label={t.codeLabel}
            value={pinInput}
            onChange={(event) => setPinInput(event.target.value)}
          />
          {message && <p className="kru-play__msg" role="alert">{t[message]}</p>}
          <button type="submit" className="kru-play__go" disabled={checking}>{checking ? t.checking : t.continue}</button>
        </form>
      )}

      {step.kind === "name" && (
        <form className="kru-play__card" onSubmit={submitName}>
          <p className="kru-play__chip">{t.roomN(step.pin)}</p>
          <h1>{t.yourName}</h1>
          <input
            className="kru-play__input"
            autoComplete="nickname"
            maxLength={LIVE_QUIZ_LIMITS.nicknameMax + 8}
            placeholder={t.namePlaceholder}
            aria-label={t.nickname}
            value={nameInput}
            onChange={(event) => setNameInput(event.target.value)}
            autoFocus
          />
          {message && <p className="kru-play__msg" role="alert">{t[message]}</p>}
          <button type="submit" className="kru-play__go">{t.join}</button>
          <button type="button" className="kru-play__link" onClick={leave}>{t.changeCode}</button>
        </form>
      )}

      {step.kind === "joining" && (
        <section className="kru-play__card" aria-busy="true">
          <div className="kru-play__spinner" aria-hidden="true" />
          <p role="status">{t.joining(step.seat.pin)}</p>
        </section>
      )}

      {step.kind === "lost" && (
        <section className="kru-play__card">
          <h1>{t.lostTitle}</h1>
          <p className="kru-play__sub">{t.lostHint}</p>
          <button type="button" className="kru-play__go" onClick={() => { setStep({ kind: "joining", seat: { ...step.seat } }); setConnectKey((key) => key + 1); }}>{t.retry}</button>
          <button type="button" className="kru-play__link" onClick={leave}>{t.newCode}</button>
        </section>
      )}

      {step.kind === "refused" && (
        <section className="kru-play__card">
          <h1>{t.refusedTitle}</h1>
          <p className="kru-play__sub">{t.refusedHint}</p>
          <button type="button" className="kru-play__go" onClick={leave}>{t.back}</button>
        </section>
      )}

      {step.kind === "in" && (
        <InRoom t={t} lang={lang} state={state} seat={step.seat} deadline={deadline} now={now} picked={picked} sendError={sendError} onAnswer={answer} onLeave={leave} />
      )}
    </main>
  );
}

function InRoom({
  t,
  lang,
  state,
  seat,
  deadline,
  now,
  picked,
  sendError,
  onAnswer,
  onLeave,
}: {
  t: LiveText;
  lang: LiveLang;
  state: HostSnapshot | null;
  seat: Seat;
  deadline: number;
  now: number;
  picked: { i: number; c: number } | null;
  sendError: boolean;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
}) {
  if (!state || state.phase === "lobby") {
    return (
      <section className="kru-play__card">
        <Mascot size={88} decorative />
        <h1>{t.inRoom}</h1>
        <p className="kru-play__name">{seat.name}</p>
        <p className="kru-play__sub">{t.seeName}</p>
        {state && <p className="kru-play__chip">{t.inRoomCount(state.roster.length)}</p>}
      </section>
    );
  }

  if (state.phase === "closed") {
    return (
      <section className="kru-play__card">
        <h1>{t.closedTitle}</h1>
        <button type="button" className="kru-play__go" onClick={onLeave}>{t.joinAnother}</button>
      </section>
    );
  }

  const line = state.scores?.[seat.tag];

  if (state.phase === "question" && state.question) {
    const question = state.question;
    const left = Math.max(0, Math.ceil((deadline - now) / 1000));
    const share = question.seconds > 0 ? Math.min(1, Math.max(0, (deadline - now) / (question.seconds * 1000))) : 0;
    const mine = picked && picked.i === question.i ? picked.c : null;
    if (mine !== null) {
      const palette = CHOICE_COLORS[mine];
      return (
        <section className="kru-play__card">
          <span className="kru-play__bigletter" style={{ ["--choice" as string]: palette.color, ["--choice-soft" as string]: palette.soft }} aria-hidden="true">
            {choiceLetter(mine, lang)}
          </span>
          <h1>{t.sent}</h1>
          <p className="kru-play__sub">{t.waitOthers(left)}</p>
          {sendError && <p className="kru-play__msg" role="alert">{t.sendFailed}</p>}
        </section>
      );
    }
    if (left === 0) {
      return (
        <section className="kru-play__card">
          <p className="kru-play__emoji" aria-hidden="true">⏰</p>
          <h1>{t.timeUp}</h1>
          <p className="kru-play__sub">{t.watchScreen}</p>
        </section>
      );
    }
    return (
      <section className="kru-play__question">
        <div className="kru-play__qmeta">
          <span className="kru-play__chip">{t.questionOf(question.i + 1, state.total)}</span>
          <span className="kru-play__timer" aria-label={t.secondsLeft(left)}>{left}</span>
        </div>
        <div className="kru-play__bar" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></div>
        <p className="kru-play__qtext">{question.text}</p>
        <div className="kru-play__choices">
          {question.choices.map((choice, index) => {
            const palette = CHOICE_COLORS[index];
            return (
              <button
                key={index}
                type="button"
                className="kru-play__choice"
                style={{ ["--choice" as string]: palette.color, ["--choice-soft" as string]: palette.soft }}
                onClick={() => onAnswer(index)}
              >
                <span className="kru-play__letter" aria-hidden="true">{choiceLetter(index, lang)}</span>
                <span className="kru-play__choicetext">{choice}</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (state.phase === "reveal") {
    const correct = line?.[3] ?? -1;
    return (
      <section className="kru-play__card" data-result={correct === 1 ? "right" : correct === 0 ? "wrong" : "none"}>
        <p className="kru-play__emoji" aria-hidden="true">{correct === 1 ? "🌟" : correct === 0 ? "💪" : "⏰"}</p>
        <h1>{correct === 1 ? t.right : correct === 0 ? t.wrong : t.noAnswer}</h1>
        {correct === 1 && line && <p className="kru-play__points">+{formatNumber(line[2], lang)}</p>}
        {correct !== 1 && <p className="kru-play__sub">{t.checkScreen}</p>}
        {line && <p className="kru-play__chip">{t.total(formatNumber(line[0], lang), line[1], state.roster.length)}</p>}
      </section>
    );
  }

  if (state.phase === "end") {
    const rank = line?.[1] ?? null;
    return (
      <section className="kru-play__card">
        <p className="kru-play__emoji" aria-hidden="true">{rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "⭐"}</p>
        <h1>{rank ? t.finalPlace(rank) : t.gameOver}</h1>
        {line && <p className="kru-play__points">{t.points(formatNumber(line[0], lang))}</p>}
        <p className="kru-play__sub">{t.thanks}</p>
        <button type="button" className="kru-play__link" onClick={onLeave}>{t.joinAnother}</button>
      </section>
    );
  }

  return null;
}
