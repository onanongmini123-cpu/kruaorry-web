"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, Download, Maximize2, Play, RotateCcw, SkipForward, Trophy, Users, X } from "lucide-react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import {
  CHOICE_STYLES,
  answerPoints,
  choiceCounts,
  inboxTopic,
  rankPlayers,
  readAnswer,
  readJoin,
  resultsCsv,
  roomTopic,
  uniqueNickname,
  type HostSnapshot,
  type LivePhase,
  type LiveQuizSet,
  type PlayerRecord,
  type ScoreLine,
} from "@/lib/liveQuiz";
import { closeLiveQuizRoom, openLiveQuizRoom, type OpenedRoom } from "@/lib/liveQuizData";

/** Late answers within this margin still count (network delay after the buzzer). */
const ANSWER_GRACE_MS = 1500;
/** Joins arrive in bursts; the roster goes out once per burst. */
const ROSTER_DEBOUNCE_MS = 400;

type Connection = "connecting" | "ready" | "error";

export function LiveQuizHost({
  supabase,
  set,
  onExit,
  onPlayAgain,
}: {
  supabase: SupabaseClient;
  set: LiveQuizSet;
  onExit: () => void;
  onPlayAgain: () => void;
}) {
  const questions = set.questions;
  const [room, setRoom] = useState<OpenedRoom | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [phase, setPhase] = useState<LivePhase>("lobby");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  /** A copy of the players for rendering (the live map is mutated by incoming messages). */
  const [view, setView] = useState<PlayerRecord[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  const players = useRef(new Map<string, PlayerRecord>());
  const pidByTag = useRef(new Map<string, string>());
  const refused = useRef(new Set<string>());
  const phaseRef = useRef<LivePhase>("lobby");
  const indexRef = useRef(0);
  const startedAt = useRef(0);
  const deltas = useRef(new Map<string, { points: number; correct: 1 | 0 | -1 }>());
  const roomChannel = useRef<RealtimeChannel | null>(null);
  const rosterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomRef = useRef<OpenedRoom | null>(null);
  const closedRef = useRef(false);

  const rerender = useCallback(
    () => setView(Array.from(players.current.values(), (player) => ({ ...player, answers: player.answers.slice() }))),
    [],
  );

  const snapshot = useCallback((): HostSnapshot => {
    const list = Array.from(players.current.values());
    const base: HostSnapshot = {
      v: 1,
      phase: phaseRef.current,
      title: set.title,
      total: questions.length,
      max: roomRef.current?.maxPlayers ?? 0,
      roster: list.map((player) => [player.tag, player.name]),
      refused: Array.from(refused.current),
    };
    const index = indexRef.current;
    const question = questions[index];
    if (phaseRef.current === "question" && question) {
      base.question = {
        i: index,
        text: question.text,
        choices: question.choices,
        seconds: question.seconds,
        remainingMs: Math.max(0, startedAt.current + question.seconds * 1000 - Date.now()),
      };
    }
    if ((phaseRef.current === "reveal" || phaseRef.current === "end") && question) {
      if (phaseRef.current === "reveal") {
        base.reveal = { i: index, answer: question.answer, counts: choiceCounts(list, index, question.choices.length) };
      }
      const scores: Record<string, ScoreLine> = {};
      for (const player of rankPlayers(list)) {
        const delta = deltas.current.get(player.pid);
        scores[player.tag] = [player.score, player.rank, delta?.points ?? 0, delta?.correct ?? -1];
      }
      base.scores = scores;
    }
    if (phaseRef.current === "end") {
      base.podium = rankPlayers(list).slice(0, 3).map((player) => [player.name, player.score]);
    }
    return base;
  }, [questions, set.title]);

  const broadcast = useCallback(() => {
    const channel = roomChannel.current;
    if (!channel) return;
    void channel.send({ type: "broadcast", event: "state", payload: snapshot() });
  }, [snapshot]);

  const scheduleRoster = useCallback(() => {
    if (rosterTimer.current) return;
    rosterTimer.current = setTimeout(() => {
      rosterTimer.current = null;
      broadcast();
      rerender();
    }, ROSTER_DEBOUNCE_MS);
  }, [broadcast, rerender]);

  const reveal = useCallback(() => {
    if (phaseRef.current !== "question") return;
    const index = indexRef.current;
    const question = questions[index];
    deltas.current = new Map();
    for (const player of players.current.values()) {
      const answer = player.answers[index];
      deltas.current.set(player.pid, {
        points: answer?.points ?? 0,
        correct: !answer ? -1 : answer.choice === question.answer ? 1 : 0,
      });
    }
    phaseRef.current = "reveal";
    setPhase("reveal");
    rerender();
    broadcast();
  }, [broadcast, questions, rerender]);

  const startQuestion = useCallback((index: number) => {
    indexRef.current = index;
    startedAt.current = Date.now();
    for (const player of players.current.values()) {
      while (player.answers.length <= index) player.answers.push(null);
    }
    phaseRef.current = "question";
    setQuestionIndex(index);
    setRemainingMs(questions[index].seconds * 1000);
    setPhase("question");
    rerender();
    broadcast();
  }, [broadcast, questions, rerender]);

  const finish = useCallback(() => {
    phaseRef.current = "end";
    setPhase("end");
    rerender();
    broadcast();
    if (roomRef.current && !closedRef.current) {
      closedRef.current = true;
      void closeLiveQuizRoom(supabase, roomRef.current.roomId, players.current.size);
    }
  }, [broadcast, rerender, supabase]);

  // Open the room once, listen for phones, close it when leaving.
  useEffect(() => {
    let cancelled = false;
    const playerMap = players.current;
    let inbox: RealtimeChannel | null = null;
    let roomCh: RealtimeChannel | null = null;

    const onJoin = (payload: unknown) => {
      const join = readJoin(payload);
      if (!join || phaseRef.current === "closed") return;
      const existing = players.current.get(join.pid);
      if (!existing && !refused.current.has(join.tag) && phaseRef.current !== "end") {
        const max = roomRef.current?.maxPlayers ?? 0;
        if (players.current.size >= max || pidByTag.current.has(join.tag)) {
          refused.current.add(join.tag);
        } else {
          const taken = new Set(Array.from(players.current.values(), (player) => player.name));
          players.current.set(join.pid, {
            pid: join.pid,
            tag: join.tag,
            name: uniqueNickname(join.name, taken),
            score: 0,
            correctCount: 0,
            answers: Array.from({ length: phaseRef.current === "lobby" ? 0 : indexRef.current + 1 }, () => null),
          });
          pidByTag.current.set(join.tag, join.pid);
        }
      }
      // New, returning (refreshed phone) or refused: everyone gets the current state.
      scheduleRoster();
    };

    const onAnswer = (payload: unknown) => {
      const answer = readAnswer(payload);
      if (!answer || phaseRef.current !== "question" || answer.i !== indexRef.current) return;
      const player = players.current.get(answer.pid);
      const question = questions[answer.i];
      if (!player || !question || answer.c >= question.choices.length) return;
      while (player.answers.length <= answer.i) player.answers.push(null);
      if (player.answers[answer.i]) return;
      const elapsed = Date.now() - startedAt.current;
      const limit = question.seconds * 1000;
      if (elapsed > limit + ANSWER_GRACE_MS) return;
      const correct = answer.c === question.answer;
      const points = answerPoints(correct, elapsed, limit);
      player.answers[answer.i] = { choice: answer.c, points, ms: elapsed };
      player.score += points;
      if (correct) player.correctCount += 1;
      rerender();
      const everyone = Array.from(players.current.values()).every((p) => p.answers[answer.i]);
      if (everyone) reveal();
    };

    (async () => {
      const opened = await openLiveQuizRoom(supabase, set.id);
      if (cancelled) {
        if (opened.ok) void closeLiveQuizRoom(supabase, opened.value.roomId, 0);
        return;
      }
      if (!opened.ok) {
        setOpenError(opened.missing ? "ระบบเกมแข่งสดยังไม่เปิดใช้งาน" : opened.message);
        return;
      }
      roomRef.current = opened.value;
      setRoom(opened.value);

      let ready = 0;
      const markReady = (status: string) => {
        if (status === "SUBSCRIBED") {
          ready += 1;
          if (ready === 2) {
            setConnection("ready");
            broadcast();
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnection("error");
        }
      };
      roomCh = supabase.channel(roomTopic(opened.value.pin), { config: { broadcast: { self: false, ack: false } } });
      roomChannel.current = roomCh;
      roomCh.subscribe(markReady);
      inbox = supabase
        .channel(inboxTopic(opened.value.pin), { config: { broadcast: { self: false, ack: false } } })
        .on("broadcast", { event: "join" }, ({ payload }) => onJoin(payload))
        .on("broadcast", { event: "answer" }, ({ payload }) => onAnswer(payload));
      inbox.subscribe(markReady);
    })();

    return () => {
      cancelled = true;
      if (rosterTimer.current) clearTimeout(rosterTimer.current);
      if (roomCh) {
        phaseRef.current = "closed";
        void roomCh.send({ type: "broadcast", event: "state", payload: snapshot() });
      }
      if (roomRef.current && !closedRef.current) {
        closedRef.current = true;
        void closeLiveQuizRoom(supabase, roomRef.current.roomId, playerMap.size);
      }
      // Give the "closed" message a moment to leave before the socket goes.
      setTimeout(() => {
        if (roomCh) void supabase.removeChannel(roomCh);
        if (inbox) void supabase.removeChannel(inbox);
      }, 300);
    };
    // The room belongs to this mount; re-running would open a second room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown and automatic reveal.
  useEffect(() => {
    if (phase !== "question") return;
    const question = questions[questionIndex];
    const tick = () => {
      const left = startedAt.current + question.seconds * 1000 - Date.now();
      setRemainingMs(Math.max(0, left));
      if (left <= 0) reveal();
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [phase, questionIndex, questions, reveal]);

  // Leaving mid-game ends it for every phone; ask first.
  useEffect(() => {
    if (phase !== "question" && phase !== "reveal") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const joinUrl = useMemo(() => {
    if (!room || typeof window === "undefined") return "";
    return `${window.location.origin}/play?pin=${room.pin}`;
  }, [room]);

  useEffect(() => {
    if (!joinUrl) return;
    let active = true;
    QRCode.toDataURL(joinUrl, { margin: 1, width: 260, color: { dark: "#2e2160", light: "#ffffff" } })
      .then((url) => { if (active) setQrDataUrl(url); })
      .catch(() => { if (active) setQrDataUrl(null); });
    return () => { active = false; };
  }, [joinUrl]);

  const removePlayer = (pid: string) => {
    const player = players.current.get(pid);
    if (!player) return;
    players.current.delete(pid);
    pidByTag.current.delete(player.tag);
    refused.current.add(player.tag);
    scheduleRoster();
    rerender();
  };

  const next = () => {
    const nextIndex = indexRef.current + 1;
    if (nextIndex < questions.length) startQuestion(nextIndex);
    else finish();
  };

  // During a game the first tap only asks; a second tap within 4 seconds leaves.
  const requestExit = () => {
    if (phase !== "question" && phase !== "reveal") {
      onExit();
      return;
    }
    if (confirmExit) {
      onExit();
      return;
    }
    setConfirmExit(true);
    setTimeout(() => setConfirmExit(false), 4000);
  };

  const fullscreen = () => {
    const element = document.documentElement;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (element.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
  };

  const downloadResults = () => {
    const csv = resultsCsv(set.title, questions, Array.from(players.current.values()));
    const safeTitle = set.title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) || "เกมแข่งสด";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `ผลเกมแข่งสด - ${safeTitle}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (openError) {
    return (
      <section className="kru-live-stage kru-live-stage--center">
        <p className="kru-live-error" role="alert">{openError}</p>
        <Button variant="secondary" icon={ArrowLeft} onClick={onExit}>กลับ</Button>
      </section>
    );
  }

  if (!room) {
    return (
      <section className="kru-live-stage kru-live-stage--center" aria-busy="true">
        <p role="status">กำลังเปิดห้อง…</p>
      </section>
    );
  }

  const list = view;
  const ranked = rankPlayers(list);
  const question = questions[questionIndex];
  const answeredCount = list.filter((player) => player.answers[questionIndex]).length;
  const displayHost = typeof window === "undefined" ? "kruaorry.com" : window.location.host.replace(/^www\./, "");

  return (
    <section className="kru-live-stage" data-phase={phase}>
      <header className="kru-live-bar">
        <div className="kru-live-bar__left">
          <button type="button" className="kru-live-bar__btn" onClick={requestExit} aria-label="ออกจากเกม">
            <X size={20} aria-hidden="true" />
          </button>
          {confirmExit
            ? <span className="kru-live-bar__title" role="alert">แตะ ✕ อีกครั้งเพื่อจบเกม (นักเรียนจะออกจากห้อง)</span>
            : <span className="kru-live-bar__title">{set.title}</span>}
        </div>
        <div className="kru-live-bar__right">
          {phase !== "lobby" && <span className="kru-live-bar__pin">รหัส {room.pin}</span>}
          <span className="kru-live-bar__count"><Users size={18} aria-hidden="true" /> {list.length}/{room.maxPlayers}</span>
          <span className="kru-live-bar__dot" data-state={connection} title={connection === "ready" ? "เชื่อมต่อแล้ว" : connection === "error" ? "เชื่อมต่อไม่ได้" : "กำลังเชื่อมต่อ"} />
          <button type="button" className="kru-live-bar__btn" onClick={fullscreen} aria-label="เต็มจอ">
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {phase === "lobby" && (
        <div className="kru-live-lobby">
          <div className="kru-live-join">
            <p className="kru-live-join__step">ให้นักเรียนเปิด <b>{displayHost}/play</b> หรือสแกน QR</p>
            <p className="kru-live-join__label">รหัสห้อง</p>
            <p className="kru-live-join__pin" aria-label={`รหัสห้อง ${room.pin.split("").join(" ")}`}>{room.pin.slice(0, 3)} {room.pin.slice(3)}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qrDataUrl && <img className="kru-live-join__qr" src={qrDataUrl} alt="QR code สำหรับเข้าห้อง" width={220} height={220} />}
            {connection === "error" && <p className="kru-live-error">เชื่อมต่อระบบเรียลไทม์ไม่ได้ ลองรีเฟรชหน้านะคะ</p>}
          </div>
          <div className="kru-live-roster">
            <div className="kru-live-roster__head">
              <h2>นักเรียนในห้อง {list.length}/{room.maxPlayers} คน</h2>
              <Button size="lg" icon={Play} onClick={() => startQuestion(0)} disabled={list.length === 0 || connection !== "ready"}>
                เริ่มเกม
              </Button>
            </div>
            {list.length === 0 ? (
              <p className="kru-live-roster__empty">รอนักเรียนเข้าห้อง…</p>
            ) : (
              <ul className="kru-live-roster__list">
                {list.map((player) => (
                  <li key={player.pid}>
                    <span>{player.name}</span>
                    <button type="button" onClick={() => removePlayer(player.pid)} aria-label={`ให้ ${player.name} ออกจากห้อง`}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {room.maxPlayers <= 10 && (
              <p className="kru-live-upsell">
                บัญชีฟรีเล่นได้ {room.maxPlayers} คนต่อห้อง · <Link href="/membership">สมาชิก Teacher เล่นได้ 60 คน</Link>
              </p>
            )}
            {list.length >= room.maxPlayers && <p className="kru-live-hint">ห้องเต็มแล้ว นักเรียนคนต่อไปจะเข้าไม่ได้</p>}
            <p className="kru-live-hint">แตะ × ที่ชื่อเพื่อให้นักเรียนออกจากห้อง (เช่น ชื่อไม่เหมาะสม)</p>
          </div>
        </div>
      )}

      {phase === "question" && question && (
        <div className="kru-live-question">
          <div className="kru-live-question__meta">
            <span>ข้อ {questionIndex + 1}/{questions.length}</span>
            <span className="kru-live-timer" aria-live="off">{Math.ceil(remainingMs / 1000)}</span>
            <span>ตอบแล้ว {answeredCount}/{list.length}</span>
          </div>
          <h1 className="kru-live-question__text">{question.text}</h1>
          <ul className="kru-live-answers" data-count={question.choices.length}>
            {question.choices.map((choice, index) => (
              <li key={index} style={{ ["--choice" as string]: CHOICE_STYLES[index].color }}>
                <span aria-hidden="true">{CHOICE_STYLES[index].symbol}</span> {choice}
              </li>
            ))}
          </ul>
          <div className="kru-live-question__foot">
            <Button variant="secondary" icon={SkipForward} onClick={reveal}>เฉลยเลย</Button>
          </div>
        </div>
      )}

      {phase === "reveal" && question && (
        <div className="kru-live-reveal">
          <div className="kru-live-question__meta">
            <span>ข้อ {questionIndex + 1}/{questions.length}</span>
            <span>ตอบแล้ว {answeredCount}/{list.length}</span>
          </div>
          <h1 className="kru-live-question__text">{question.text}</h1>
          <ul className="kru-live-answers kru-live-answers--reveal" data-count={question.choices.length}>
            {question.choices.map((choice, index) => {
              const counts = choiceCounts(list, questionIndex, question.choices.length);
              const most = Math.max(1, ...counts);
              return (
                <li key={index} data-correct={index === question.answer ? "true" : "false"} style={{ ["--choice" as string]: CHOICE_STYLES[index].color }}>
                  <span className="kru-live-answers__label">
                    <span aria-hidden="true">{index === question.answer ? "✓" : CHOICE_STYLES[index].symbol}</span> {choice}
                  </span>
                  <span className="kru-live-answers__bar" style={{ width: `${(counts[index] / most) * 100}%` }} />
                  <span className="kru-live-answers__count">{counts[index]} คน</span>
                </li>
              );
            })}
          </ul>
          <div className="kru-live-top">
            <h2>อันดับตอนนี้</h2>
            <ol>
              {ranked.slice(0, 5).map((player) => (
                <li key={player.pid}>
                  <span className="kru-live-top__rank">{player.rank}</span>
                  <span className="kru-live-top__name">{player.name}</span>
                  <span className="kru-live-top__score">{player.score.toLocaleString("th-TH")}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="kru-live-question__foot">
            <Button size="lg" icon={questionIndex + 1 < questions.length ? Play : Trophy} onClick={next}>
              {questionIndex + 1 < questions.length ? "ข้อต่อไป" : "ดูผลสรุป"}
            </Button>
          </div>
        </div>
      )}

      {phase === "end" && (
        <div className="kru-live-end">
          <h1>🏆 สรุปผล</h1>
          <ol className="kru-live-podium">
            {[1, 0, 2].map((place) => {
              const player = ranked[place];
              if (!player) return <li key={place} className="kru-live-podium__empty" />;
              return (
                <li key={place} data-place={place + 1}>
                  <span className="kru-live-podium__medal" aria-hidden="true">{["🥇", "🥈", "🥉"][place]}</span>
                  <span className="kru-live-podium__name">{player.name}</span>
                  <span className="kru-live-podium__score">{player.score.toLocaleString("th-TH")} คะแนน</span>
                  <span className="kru-live-podium__block">{place + 1}</span>
                </li>
              );
            })}
          </ol>
          <div className="kru-live-end__table">
            <table>
              <thead>
                <tr><th>อันดับ</th><th>ชื่อ</th><th>ตอบถูก</th><th>คะแนน</th></tr>
              </thead>
              <tbody>
                {ranked.map((player) => (
                  <tr key={player.pid}>
                    <td>{player.rank}</td>
                    <td>{player.name}</td>
                    <td>{player.correctCount}/{questions.length}</td>
                    <td>{player.score.toLocaleString("th-TH")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="kru-live-end__actions">
            <Button icon={Download} variant="secondary" onClick={downloadResults} disabled={list.length === 0}>ดาวน์โหลดผล (เปิดใน Excel)</Button>
            <Button icon={RotateCcw} variant="secondary" onClick={onPlayAgain}>เล่นชุดนี้อีกรอบ</Button>
            <Button icon={ArrowLeft} variant="ghost" onClick={onExit}>กลับไปที่ชุดคำถาม</Button>
          </div>
        </div>
      )}
    </section>
  );
}
