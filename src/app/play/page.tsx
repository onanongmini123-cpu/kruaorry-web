"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import {
  CHOICE_STYLES,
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
  if (!inBrowser) {
    return (
      <main className="kru-play" aria-busy="true">
        <header className="kru-play__top"><span className="kru-play__brand">⚡ เกมแข่งสด</span></header>
      </main>
    );
  }
  return <PlayGame />;
}

function PlayGame() {
  const supabase = useMemo(() => createClient(), []);
  const [arrival] = useState(arrivalStep);
  const [step, setStep] = useState<Step>(arrival.step);
  const [pinInput, setPinInput] = useState(arrival.pin);
  const [nameInput, setNameInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [state, setState] = useState<HostSnapshot | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<{ i: number; c: number } | null>(null);
  const [sendError, setSendError] = useState(false);
  const [connectKey, setConnectKey] = useState(0);

  const inbox = useRef<RealtimeChannel | null>(null);
  const currentQuestion = useRef(-1);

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
      setMessage("รหัสห้องมี 6 หลัก ดูจากจอของคุณครูนะ");
      return;
    }
    setChecking(true);
    const open = await isLiveQuizRoomOpen(supabase, pin);
    setChecking(false);
    if (open === false) {
      setMessage("ไม่พบห้องนี้ ตรวจรหัสอีกครั้งนะ");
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
      setMessage("พิมพ์ชื่อเล่นก่อนนะ");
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
    <main className="kru-play" data-phase={state?.phase ?? step.kind}>
      <header className="kru-play__top">
        <span className="kru-play__brand">⚡ เกมแข่งสด</span>
        {seat && step.kind === "in" && <span className="kru-play__me">{seat.name}</span>}
      </header>

      {step.kind === "pin" && (
        <form className="kru-play__card" onSubmit={submitPin}>
          <h1>ใส่รหัสห้อง</h1>
          <p className="kru-play__sub">ดูรหัส 6 หลักจากจอของคุณครู</p>
          <input
            className="kru-play__input kru-play__input--pin"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9 ]*"
            maxLength={7}
            placeholder="123 456"
            aria-label="รหัสห้อง 6 หลัก"
            value={pinInput}
            onChange={(event) => setPinInput(event.target.value)}
          />
          {message && <p className="kru-play__msg" role="alert">{message}</p>}
          <button type="submit" className="kru-play__go" disabled={checking}>{checking ? "กำลังตรวจ…" : "ต่อไป"}</button>
        </form>
      )}

      {step.kind === "name" && (
        <form className="kru-play__card" onSubmit={submitName}>
          <p className="kru-play__sub">ห้อง {step.pin}</p>
          <h1>ชื่อเล่นของหนู</h1>
          <input
            className="kru-play__input"
            autoComplete="nickname"
            maxLength={LIVE_QUIZ_LIMITS.nicknameMax + 8}
            placeholder="เช่น น้องมิว"
            aria-label="ชื่อเล่น"
            value={nameInput}
            onChange={(event) => setNameInput(event.target.value)}
            autoFocus
          />
          {message && <p className="kru-play__msg" role="alert">{message}</p>}
          <button type="submit" className="kru-play__go">เข้าร่วม!</button>
          <button type="button" className="kru-play__link" onClick={leave}>เปลี่ยนรหัสห้อง</button>
        </form>
      )}

      {step.kind === "joining" && (
        <section className="kru-play__card" aria-busy="true">
          <div className="kru-play__spinner" aria-hidden="true" />
          <p role="status">กำลังเข้าห้อง {step.seat.pin}…</p>
        </section>
      )}

      {step.kind === "lost" && (
        <section className="kru-play__card">
          <h1>เข้าห้องไม่ได้ 😢</h1>
          <p className="kru-play__sub">คุณครูอาจยังไม่ได้เปิดหน้าจอเกม หรืออินเทอร์เน็ตไม่เสถียร</p>
          <button type="button" className="kru-play__go" onClick={() => { setStep({ kind: "joining", seat: { ...step.seat } }); setConnectKey((key) => key + 1); }}>ลองอีกครั้ง</button>
          <button type="button" className="kru-play__link" onClick={leave}>ใส่รหัสใหม่</button>
        </section>
      )}

      {step.kind === "refused" && (
        <section className="kru-play__card">
          <h1>เข้าห้องนี้ไม่ได้</h1>
          <p className="kru-play__sub">ห้องอาจเต็มแล้ว หรือคุณครูให้ออกจากห้อง บอกคุณครูนะ</p>
          <button type="button" className="kru-play__go" onClick={leave}>กลับ</button>
        </section>
      )}

      {step.kind === "in" && <InRoom state={state} seat={step.seat} deadline={deadline} now={now} picked={picked} sendError={sendError} onAnswer={answer} onLeave={leave} />}
    </main>
  );
}

function InRoom({
  state,
  seat,
  deadline,
  now,
  picked,
  sendError,
  onAnswer,
  onLeave,
}: {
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
        <p className="kru-play__big" aria-hidden="true">🎉</p>
        <h1>เข้าห้องแล้ว!</h1>
        <p className="kru-play__name">{seat.name}</p>
        <p className="kru-play__sub">เห็นชื่อตัวเองบนจอไหม? รอคุณครูเริ่มเกมนะ</p>
        {state && <p className="kru-play__sub">ในห้องตอนนี้ {state.roster.length} คน</p>}
      </section>
    );
  }

  if (state.phase === "closed") {
    return (
      <section className="kru-play__card">
        <h1>คุณครูปิดห้องแล้ว</h1>
        <button type="button" className="kru-play__go" onClick={onLeave}>เข้าห้องใหม่</button>
      </section>
    );
  }

  const line = state.scores?.[seat.tag];

  if (state.phase === "question" && state.question) {
    const question = state.question;
    const left = Math.max(0, Math.ceil((deadline - now) / 1000));
    const mine = picked && picked.i === question.i ? picked.c : null;
    if (mine !== null) {
      return (
        <section className="kru-play__card">
          <p className="kru-play__big" aria-hidden="true" style={{ color: CHOICE_STYLES[mine].color }}>{CHOICE_STYLES[mine].symbol}</p>
          <h1>ส่งคำตอบแล้ว!</h1>
          <p className="kru-play__sub">รอเพื่อน ๆ … เหลือ {left} วินาที</p>
          {sendError && <p className="kru-play__msg" role="alert">ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตนะ</p>}
        </section>
      );
    }
    if (left === 0) {
      return (
        <section className="kru-play__card">
          <p className="kru-play__big" aria-hidden="true">⏰</p>
          <h1>หมดเวลา!</h1>
          <p className="kru-play__sub">รอดูเฉลยบนจอนะ</p>
        </section>
      );
    }
    return (
      <section className="kru-play__question">
        <div className="kru-play__qmeta">
          <span>ข้อ {question.i + 1}/{state.total}</span>
          <span className="kru-play__timer">{left}</span>
        </div>
        <p className="kru-play__qtext">{question.text}</p>
        <div className="kru-play__choices" data-count={question.choices.length}>
          {question.choices.map((choice, index) => (
            <button
              key={index}
              type="button"
              className="kru-play__choice"
              style={{ ["--choice" as string]: CHOICE_STYLES[index].color }}
              onClick={() => onAnswer(index)}
            >
              <span className="kru-play__symbol" aria-hidden="true">{CHOICE_STYLES[index].symbol}</span>
              <span>{choice}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (state.phase === "reveal") {
    const correct = line?.[3] ?? -1;
    return (
      <section className="kru-play__card" data-result={correct === 1 ? "right" : correct === 0 ? "wrong" : "none"}>
        <p className="kru-play__big" aria-hidden="true">{correct === 1 ? "✅" : correct === 0 ? "❌" : "⏰"}</p>
        <h1>{correct === 1 ? "ถูกต้อง!" : correct === 0 ? "ยังไม่ถูกนะ" : "ไม่ได้ตอบ"}</h1>
        {correct === 1 && <p className="kru-play__points">+{line?.[2].toLocaleString("th-TH")}</p>}
        {correct !== 1 && <p className="kru-play__sub">ดูเฉลยบนจอคุณครูนะ</p>}
        {line && (
          <p className="kru-play__sub">
            คะแนนรวม <b>{line[0].toLocaleString("th-TH")}</b> · อันดับที่ <b>{line[1]}</b> จาก {state.roster.length}
          </p>
        )}
      </section>
    );
  }

  if (state.phase === "end") {
    const rank = line?.[1] ?? null;
    return (
      <section className="kru-play__card">
        <p className="kru-play__big" aria-hidden="true">{rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "🎉"}</p>
        <h1>{rank ? `อันดับที่ ${rank}` : "จบเกมแล้ว"}</h1>
        {line && <p className="kru-play__points">{line[0].toLocaleString("th-TH")} คะแนน</p>}
        <p className="kru-play__sub">เก่งมาก! ขอบคุณที่ร่วมเล่นนะ</p>
        <button type="button" className="kru-play__link" onClick={onLeave}>เข้าห้องใหม่</button>
      </section>
    );
  }

  return null;
}
