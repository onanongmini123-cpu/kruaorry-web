"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, Check, Download, Maximize2, Play, RotateCcw, SkipForward, Star, Users, X } from "lucide-react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { Confetti } from "@/components/live/Confetti";
import { SoundToggle } from "@/components/live/SoundToggle";
import { SpeakButton } from "@/components/live/SpeakButton";
import { ThemeBackdrop } from "@/components/live/ThemeBackdrop";
import { Button } from "@/components/ui";
import {
  answerPoints,
  choiceCounts,
  inboxTopic,
  rankPlayers,
  readAnswer,
  readJoin,
  resultsCsv,
  roomTopic,
  uniqueNickname,
  SCORING_MODES,
  type HostSnapshot,
  type LivePhase,
  type LiveQuizSet,
  type PlayerRecord,
  type ScoreLine,
  type ScoringMode,
} from "@/lib/liveQuiz";
import { closeLiveQuizRoom, openLibraryLiveRoom, openLiveQuizRoom, type OpenedRoom } from "@/lib/liveQuizData";
import { playSfx, startMusic, stopMusic, useSoundMuted } from "@/lib/liveQuizSound";
import { choiceLetter, formatNumber, liveText, type LiveLang } from "@/lib/liveQuizText";
import { answerVars, avatar, liveTheme, themeStyle, type LiveThemeId } from "@/lib/liveQuizThemes";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton, stopAllSounds } from "@/components/live/SoundButton";

/** Late answers within this margin still count (network delay after the buzzer). */
const ANSWER_GRACE_MS = 1500;
/** Joins arrive in bursts; the roster goes out once per burst. */
const ROSTER_DEBOUNCE_MS = 400;

type Connection = "connecting" | "ready" | "error";
interface Result { points: number; correct: 1 | 0 | -1; change: number }

export function LiveQuizHost({
  supabase,
  set,
  libraryCode,
  lang,
  themeId,
  scoring,
  onScoringChange,
  onLangChange,
  onExit,
  onPlayAgain,
}: {
  supabase: SupabaseClient;
  set: LiveQuizSet;
  /** A "เกมจากเพื่อนครู" set played without copying: the room opens from the library code. */
  libraryCode?: string;
  lang: LiveLang;
  themeId: LiveThemeId;
  scoring: ScoringMode;
  onScoringChange: (scoring: ScoringMode) => void;
  onLangChange: (lang: LiveLang) => void;
  onExit: () => void;
  onPlayAgain: () => void;
}) {
  const t = liveText(lang);
  const theme = liveTheme(themeId);
  const questions = set.questions;
  const [muted] = useSoundMuted();
  const [room, setRoom] = useState<OpenedRoom | null>(null);
  const [openFailed, setOpenFailed] = useState<"missing" | "failed" | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [phase, setPhase] = useState<LivePhase>("lobby");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  /** A copy of the players for rendering (the live map is mutated by incoming messages). */
  const [view, setView] = useState<PlayerRecord[]>([]);
  const [results, setResults] = useState<Map<string, Result>>(() => new Map());
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [burst, setBurst] = useState(0);
  /** 076: where the set's sounds play - the teacher's screen (default) or every phone. */
  const [soundAt, setSoundAt] = useState<"screen" | "phones">("screen");
  const hasSounds = questions.some((item) => Boolean(item.snd) || Boolean(item.snds?.some(Boolean)));

  const players = useRef(new Map<string, PlayerRecord>());
  const pidByTag = useRef(new Map<string, string>());
  const refused = useRef(new Set<string>());
  const phaseRef = useRef<LivePhase>("lobby");
  const indexRef = useRef(0);
  const startedAt = useRef(0);
  const resultsRef = useRef(new Map<string, Result>());
  const roomChannel = useRef<RealtimeChannel | null>(null);
  const rosterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomRef = useRef<OpenedRoom | null>(null);
  const closedRef = useRef(false);
  const lastTick = useRef(-1);
  const scoringRef = useRef<ScoringMode>(scoring);

  // The choice can change only in the lobby; answers read it when they arrive.
  useEffect(() => {
    scoringRef.current = scoring;
  }, [scoring]);

  const rerender = useCallback(
    () => setView(Array.from(players.current.values(), (player) => ({ ...player, answers: player.answers.slice() }))),
    [],
  );

  const snapshot = useCallback((): HostSnapshot => {
    const list = Array.from(players.current.values());
    const base: HostSnapshot = {
      v: 1,
      phase: phaseRef.current,
      lang,
      theme: themeId,
      scoring,
      title: set.title,
      total: questions.length,
      max: roomRef.current?.maxPlayers ?? 0,
      roster: list.map((player) => [player.tag, player.name, player.avatar]),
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
        ...(question.img ? { img: question.img } : question.pic ? { pic: question.pic } : {}),
        ...(question.imgs?.some(Boolean) ? { imgs: question.imgs } : {}),
        // Phones hide the text of a listening question; they get the sounds only when chosen.
        ...(question.listen && question.snd ? { listen: true as const } : {}),
        ...(soundAt === "phones" && question.snd ? { snd: question.snd } : {}),
        ...(soundAt === "phones" && question.snds?.some(Boolean) ? { snds: question.snds } : {}),
      };
    }
    if ((phaseRef.current === "reveal" || phaseRef.current === "end") && question) {
      if (phaseRef.current === "reveal") {
        base.reveal = { i: index, answer: question.answer, counts: choiceCounts(list, index, question.choices.length) };
      }
      const scores: Record<string, ScoreLine> = {};
      for (const player of rankPlayers(list)) {
        const result = resultsRef.current.get(player.pid);
        scores[player.tag] = [player.score, player.rank, result?.points ?? 0, result?.correct ?? -1, player.streak, result?.change ?? 0];
      }
      base.scores = scores;
    }
    if (phaseRef.current === "end") {
      base.podium = rankPlayers(list).slice(0, 3).map((player) => [player.name, player.score, player.avatar]);
    }
    return base;
  }, [lang, questions, scoring, set.title, soundAt, themeId]);

  const broadcast = useCallback(() => {
    const channel = roomChannel.current;
    if (!channel) return;
    void channel.send({ type: "broadcast", event: "state", payload: snapshot() });
  }, [snapshot]);

  // Phones follow the teacher's language and theme, also when switched mid-game.
  useEffect(() => {
    broadcast();
  }, [broadcast]);

  // Music in the lobby and while a question is open; quiet for answers and results.
  useEffect(() => {
    if (!room || muted || (phase !== "lobby" && phase !== "question")) {
      stopMusic();
      return;
    }
    startMusic(theme.music);
    return () => stopMusic();
  }, [room, muted, phase, theme.music]);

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
    const list = Array.from(players.current.values());
    for (const player of list) {
      if (!player.answers[index] || player.answers[index]?.choice !== question.answer) player.streak = 0;
    }
    const next = new Map<string, Result>();
    for (const player of rankPlayers(list)) {
      const answer = player.answers[index];
      const record = players.current.get(player.pid);
      next.set(player.pid, {
        points: answer?.points ?? 0,
        correct: !answer ? -1 : answer.choice === question.answer ? 1 : 0,
        change: record && record.previousRank > 0 ? record.previousRank - player.rank : 0,
      });
      if (record) record.previousRank = player.rank;
    }
    resultsRef.current = next;
    setResults(next);
    phaseRef.current = "reveal";
    setPhase("reveal");
    rerender();
    broadcast();
    playSfx("reveal");
    if (Array.from(next.values()).some((result) => result.correct === 1)) setBurst((value) => value + 1);
  }, [broadcast, questions, rerender]);

  const startQuestion = useCallback((index: number) => {
    stopAllSounds();
    indexRef.current = index;
    startedAt.current = Date.now();
    lastTick.current = -1;
    for (const player of players.current.values()) {
      while (player.answers.length <= index) player.answers.push(null);
    }
    phaseRef.current = "question";
    setQuestionIndex(index);
    setRemainingMs(questions[index].seconds * 1000);
    setPhase("question");
    rerender();
    broadcast();
    playSfx("start");
  }, [broadcast, questions, rerender]);

  const finish = useCallback(() => {
    phaseRef.current = "end";
    setPhase("end");
    rerender();
    broadcast();
    playSfx("fanfare");
    setBurst((value) => value + 1);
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
            avatar: join.avatar,
            score: 0,
            correctCount: 0,
            streak: 0,
            previousRank: 0,
            answers: Array.from({ length: phaseRef.current === "lobby" ? 0 : indexRef.current + 1 }, () => null),
          });
          pidByTag.current.set(join.tag, join.pid);
          playSfx("join");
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
      const points = answerPoints(correct, elapsed, limit, scoringRef.current);
      player.answers[answer.i] = { choice: answer.c, points, ms: elapsed };
      player.score += points;
      if (correct) {
        player.correctCount += 1;
        player.streak += 1;
      } else {
        player.streak = 0;
      }
      playSfx("pop");
      rerender();
      const everyone = Array.from(players.current.values()).every((p) => p.answers[answer.i]);
      if (everyone) reveal();
    };

    (async () => {
      const opened = libraryCode ? await openLibraryLiveRoom(supabase, libraryCode) : await openLiveQuizRoom(supabase, set.id);
      if (cancelled) {
        if (opened.ok) void closeLiveQuizRoom(supabase, opened.value.roomId, 0);
        return;
      }
      if (!opened.ok) {
        setOpenFailed(opened.missing ? "missing" : "failed");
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
      stopMusic();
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

  // Countdown, last-seconds ticks and automatic reveal.
  useEffect(() => {
    if (phase !== "question") return;
    const question = questions[questionIndex];
    const tick = () => {
      const left = startedAt.current + question.seconds * 1000 - Date.now();
      setRemainingMs(Math.max(0, left));
      const seconds = Math.ceil(left / 1000);
      if (seconds <= 5 && seconds > 0 && seconds !== lastTick.current) {
        lastTick.current = seconds;
        playSfx("tick");
      }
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
    QRCode.toDataURL(joinUrl, { margin: 1, width: 260, color: { dark: "#1d1640", light: "#ffffff" } })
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
    if ((phase !== "question" && phase !== "reveal") || confirmExit) {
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
    const csv = resultsCsv(set.title, questions, Array.from(players.current.values()), lang);
    const safeTitle = set.title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) || "quiz";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${t.fileName} - ${safeTitle}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rootStyle = themeStyle(theme);
  const confettiColors = theme.answers.map((palette) => palette.color);

  if (openFailed || !room) {
    return (
      <section className="kru-live-stage kru-themed kru-live-stage--center" data-dark={theme.dark ? "true" : "false"} style={rootStyle}>
        <ThemeBackdrop theme={theme} />
        <div className="kru-layer kru-live-stage__note">
          <Mascot size={88} decorative />
          {openFailed ? (
            <>
              <p className="kru-live-error" role="alert">{openFailed === "missing" ? t.missing : t.openError}</p>
              <Button variant="secondary" icon={ArrowLeft} onClick={onExit}>{t.back}</Button>
            </>
          ) : (
            <p role="status" aria-busy="true">{t.opening}</p>
          )}
        </div>
      </section>
    );
  }

  const list = view;
  const ranked = rankPlayers(list);
  const question = questions[questionIndex];
  const answeredCount = list.filter((player) => player.answers[questionIndex]).length;
  const displayHost = typeof window === "undefined" ? "kruaorry.com" : window.location.host.replace(/^www\./, "");
  const counts = question ? choiceCounts(list, questionIndex, question.choices.length) : [];
  const most = Math.max(1, ...counts);
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const timeShare = question ? Math.min(1, remainingMs / (question.seconds * 1000)) : 0;
  const connectionLabel = connection === "ready" ? t.connected : connection === "error" ? t.connectFailed : t.connecting;

  return (
    <section className="kru-live-stage kru-themed" data-phase={phase} data-dark={theme.dark ? "true" : "false"} style={rootStyle}>
      <ThemeBackdrop theme={theme} />
      <Confetti burst={burst} colors={confettiColors} />
      <header className="kru-live-bar kru-layer">
        <div className="kru-live-bar__left">
          <button type="button" className="kru-live-bar__btn" onClick={requestExit} aria-label={t.leave}>
            <X size={20} aria-hidden="true" />
          </button>
          <Mascot size={36} decorative />
          {confirmExit
            ? <span className="kru-live-bar__title kru-live-bar__title--warn" role="alert">{t.leaveConfirm}</span>
            : <span className="kru-live-bar__title">{set.title}</span>}
        </div>
        <div className="kru-live-bar__right">
          {phase !== "lobby" && <span className="kru-live-chip">{t.codeChip(room.pin)}</span>}
          <span className="kru-live-chip"><Users size={16} aria-hidden="true" /> {list.length}/{room.maxPlayers}</span>
          <span className="kru-live-bar__dot" data-state={connection} role="img" aria-label={connectionLabel} title={connectionLabel} />
          <SoundToggle labelOn={t.soundMute} labelOff={t.soundUnmute} />
          <LiveLangToggle lang={lang} onChange={onLangChange} />
          <button type="button" className="kru-live-bar__btn" onClick={fullscreen} aria-label={t.fullScreen}>
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {phase === "lobby" && (
        <div className="kru-live-lobby kru-layer">
          <div className="kru-live-join">
            <p className="kru-live-join__step">{t.joinAt}</p>
            <p className="kru-live-join__url">{displayHost}/play</p>
            <p className="kru-live-join__label">{t.roomCode}</p>
            <p className="kru-live-join__pin" aria-label={`${t.roomCode} ${room.pin.split("").join(" ")}`}>{room.pin.slice(0, 3)} {room.pin.slice(3)}</p>
            {qrDataUrl && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="kru-live-join__qr" src={qrDataUrl} alt={t.qrAlt} width={200} height={200} />
                <p className="kru-live-hint">{t.orScan}</p>
              </>
            )}
            {connection === "error" && <p className="kru-live-error">{t.connectError}</p>}
          </div>
          <div className="kru-live-roster">
            <div className="kru-live-roster__head">
              <h2>{t.playersIn(list.length, room.maxPlayers)}</h2>
              <Button size="lg" icon={Play} onClick={() => startQuestion(0)} disabled={list.length === 0 || connection !== "ready"} className="kru-live-go">
                {t.start}
              </Button>
            </div>
            <div className="kru-live-scoring" role="radiogroup" aria-label={t.scoringLabel}>
              <span className="kru-live-scoring__label">{t.scoringLabel}</span>
              {SCORING_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={scoring === mode}
                  onClick={() => onScoringChange(mode)}
                >
                  {mode === "speed" ? t.scoringSpeed : t.scoringAccuracy}
                </button>
              ))}
              <span className="kru-live-scoring__hint">{scoring === "speed" ? t.scoringSpeedHint : t.scoringAccuracyHint}</span>
            </div>
            {hasSounds && (
              <div className="kru-live-soundat" role="radiogroup" aria-label={t.soundWhereTitle}>
                <span className="kru-live-scoring__label">{t.soundWhereTitle}</span>
                {(["screen", "phones"] as const).map((where) => (
                  <button key={where} type="button" role="radio" aria-checked={soundAt === where} onClick={() => setSoundAt(where)}>
                    <span aria-hidden="true">{where === "screen" ? "📺" : "📱"}</span>
                    <b>{where === "screen" ? t.soundAtScreen : t.soundAtPhones}</b>
                    <small>{where === "screen" ? t.soundAtScreenHint : t.soundAtPhonesHint}</small>
                  </button>
                ))}
              </div>
            )}
            {list.length === 0 ? (
              <div className="kru-live-roster__empty">
                <Mascot size={72} decorative />
                <p className="kru-live-bubble">{t.mascotLobby}</p>
              </div>
            ) : (
              <ul className="kru-live-roster__list">
                {list.map((player, index) => (
                  <li key={player.pid} style={answerVars(theme, index)}>
                    <span className="kru-live-roster__avatar" aria-hidden="true">{avatar(player.avatar)}</span>
                    <span>{player.name}</span>
                    <button type="button" onClick={() => removePlayer(player.pid)} aria-label={t.removePlayer(player.name)}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {list.length === 0 && <p className="kru-live-hint">{t.waitingPlayers}</p>}
            {room.maxPlayers <= 10 && (
              <p className="kru-live-upsell">
                {t.freeLimit(room.maxPlayers)} · <Link href={lang === "en" ? "/en/membership" : "/membership"}>{t.upsell}</Link>
              </p>
            )}
            {list.length >= room.maxPlayers && <p className="kru-live-hint">{t.roomFull}</p>}
            <p className="kru-live-hint">{t.removeHint}</p>
          </div>
        </div>
      )}

      {(phase === "question" || phase === "reveal") && question && (
        <div className="kru-live-question kru-layer" data-phase={phase}>
          <div className="kru-live-question__meta">
            <span className="kru-live-chip">{t.questionOf(questionIndex + 1, questions.length)}</span>
            <span className="kru-live-chip">{t.answered(answeredCount, list.length)}</span>
          </div>
          {phase === "question" && (
            <div className="kru-live-timer" role="timer" aria-label={t.secondsLeft(secondsLeft)} data-hurry={secondsLeft <= 5 ? "true" : "false"}>
              <div className="kru-live-timer__track">
                <div className="kru-live-timer__fill" style={{ width: `${timeShare * 100}%` }}>
                  <span className="kru-live-timer__runner" aria-hidden="true">{theme.runner}</span>
                </div>
              </div>
              <span className="kru-live-timer__number">{secondsLeft}</span>
            </div>
          )}
          <div className="kru-live-question__textwrap">
            <h1 className="kru-live-question__text" data-listen={question.listen && phase === "question" ? "true" : undefined}>
              <QuestionPicture question={question} className="kru-pic kru-live-question__pic" imageClassName="kru-live-question__photo" eager />
              {question.snd && (
                <SoundButton path={question.snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={questionIndex} className="kru-live-question__sound" />
              )}
              {/* A listening question keeps its text hidden until the answer is shown. */}
              {question.listen && question.snd && phase === "question" ? t.listenPrompt : question.text}
            </h1>
            {!(question.listen && phase === "question") && <SpeakButton text={question.text} label={t.speakLabel} stopLabel={t.stopSpeaking} />}
          </div>
          <ul className="kru-live-answers" data-phase={phase}>
            {question.choices.map((choice, index) => {
              const isCorrect = index === question.answer;
              return (
                <li key={index} data-correct={phase === "reveal" ? String(isCorrect) : undefined} style={answerVars(theme, index)}>
                  <span className="kru-live-answers__letter" aria-hidden="true">
                    {phase === "reveal" && isCorrect ? <Check size={30} strokeWidth={3.5} /> : choiceLetter(index, lang)}
                  </span>
                  {question.imgs?.[index] && <QuizImage path={question.imgs[index]} className="kru-live-answers__img" eager />}
                  <span className="kru-live-answers__text">{choice}</span>
                  {question.snds?.[index] && (
                    <SoundButton path={question.snds[index]} label={t.playSound} stopLabel={t.stopSound} variant="mini" autoStopKey={questionIndex} className="kru-live-answers__sound" />
                  )}
                  {phase === "reveal" && (
                    <>
                      <span className="kru-live-answers__count">{t.people(counts[index])}</span>
                      <span className="kru-live-answers__bar" style={{ width: `${(counts[index] / most) * 100}%` }} />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {phase === "reveal" && (
            <div className="kru-live-board">
              <h2><Star size={20} aria-hidden="true" /> {t.standings}</h2>
              <ol>
                {ranked.slice(0, 5).map((player) => {
                  const result = results.get(player.pid);
                  return (
                    <li key={player.pid}>
                      <span className="kru-live-board__rank">{player.rank}</span>
                      <span className="kru-live-board__avatar" aria-hidden="true">{avatar(player.avatar)}</span>
                      <span className="kru-live-board__name">
                        {player.name}
                        {player.streak >= 2 && <span className="kru-live-board__streak"> 🔥{player.streak}</span>}
                      </span>
                      {result && result.change > 0 && <span className="kru-live-board__up" aria-label={t.movedUp(result.change)}>▲{result.change}</span>}
                      <span className="kru-live-board__score">{formatNumber(player.score, lang)}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <div className="kru-live-question__foot">
            {phase === "question" ? (
              <Button variant="secondary" icon={SkipForward} onClick={reveal}>{t.revealNow}</Button>
            ) : (
              <Button size="lg" icon={questionIndex + 1 < questions.length ? Play : Star} onClick={next} className="kru-live-go">
                {questionIndex + 1 < questions.length ? t.next : t.results}
              </Button>
            )}
          </div>
        </div>
      )}

      {phase === "end" && (
        <div className="kru-live-end kru-layer">
          <div className="kru-live-end__head">
            <Mascot size={72} decorative />
            <div>
              <h1>⭐ {t.endTitle}</h1>
              <p>{t.endSubtitle}</p>
            </div>
          </div>
          <ol className="kru-live-awards">
            {ranked.slice(0, 3).map((player, index) => (
              <li key={player.pid} data-place={index + 1}>
                <span className="kru-live-awards__ribbon" aria-hidden="true">{["🥇", "🥈", "🥉"][index]}</span>
                <span className="kru-live-awards__avatar" aria-hidden="true">{avatar(player.avatar)}</span>
                <span className="kru-live-awards__place">{t.place(player.rank)}</span>
                <span className="kru-live-awards__name">{player.name}</span>
                <span className="kru-live-awards__score">{t.points(formatNumber(player.score, lang))}</span>
              </li>
            ))}
          </ol>
          <div className="kru-live-end__table">
            <table>
              <thead>
                <tr><th>{t.colRank}</th><th>{t.colName}</th><th>{t.colCorrect}</th><th>{t.colScore}</th></tr>
              </thead>
              <tbody>
                {ranked.map((player) => (
                  <tr key={player.pid}>
                    <td>{player.rank}</td>
                    <td><span aria-hidden="true">{avatar(player.avatar)} </span>{player.name}</td>
                    <td>{player.correctCount}/{questions.length}</td>
                    <td>{formatNumber(player.score, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="kru-live-end__actions">
            <Button icon={Download} variant="secondary" onClick={downloadResults} disabled={list.length === 0}>{t.download}</Button>
            <Button icon={RotateCcw} variant="secondary" onClick={onPlayAgain}>{t.playAgain}</Button>
            <Button icon={ArrowLeft} variant="ghost" onClick={onExit}>{t.backToSets}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
