"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import { playSfx } from "@/lib/liveQuizSound";
import { answerVars, liveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import { isMatch, matchRounds, shuffle, type CardPair, textSize } from "@/lib/liveQuizModes";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { ModeFrame } from "./ModeFrame";
import { QuestionPicture } from "@/components/live/QuizImage";

interface AnswerTile { key: string; text: string }

/** Wall-clock time for the game timer (only read in event handlers and timers). */
const clock = () => Date.now();

function roundTiles(round: readonly CardPair[]) {
  return {
    left: shuffle(round),
    right: shuffle(round.map((pair) => ({ key: `a${pair.id}`, text: pair.back }))),
  };
}

export function MatchMode({
  set,
  lang,
  themeId,
  onLangChange,
  onBack,
}: {
  set: LiveQuizSet;
  lang: LiveLang;
  themeId: LiveThemeId;
  onLangChange: (lang: LiveLang) => void;
  onBack: () => void;
}) {
  const t = liveText(lang);
  const theme = liveTheme(themeId);
  const [rounds, setRounds] = useState<CardPair[][]>(() => matchRounds(set.questions));
  const [roundIndex, setRoundIndex] = useState(0);
  const [tiles, setTiles] = useState(() => roundTiles(rounds[0] ?? []));
  const [solvedLeft, setSolvedLeft] = useState<Set<number>>(() => new Set());
  const [usedRight, setUsedRight] = useState<Set<string>>(() => new Set());
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrong, setWrong] = useState<{ left: number; right: string } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [startedAt, setStartedAt] = useState(clock);
  const [now, setNow] = useState(clock);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);
  const wrongTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const round = rounds[roundIndex] ?? [];
  const roundDone = round.length > 0 && solvedLeft.size === round.length;
  const lastRound = roundIndex >= rounds.length - 1;

  useEffect(() => {
    if (finishedAt) return;
    const timer = setInterval(() => setNow(clock()), 500);
    return () => clearInterval(timer);
  }, [finishedAt]);

  useEffect(() => () => { if (wrongTimer.current) clearTimeout(wrongTimer.current); }, []);

  const tryPair = (left: number, right: string) => {
    const pair = round.find((item) => item.id === left);
    const tile = tiles.right.find((item) => item.key === right);
    setSelectedLeft(null);
    setSelectedRight(null);
    if (!pair || !tile) return;
    if (isMatch(pair, tile.text)) {
      const solved = new Set(solvedLeft).add(left);
      setSolvedLeft(solved);
      setUsedRight(new Set(usedRight).add(right));
      if (solved.size === round.length) {
        playSfx(lastRound ? "fanfare" : "correct");
        setBurst((value) => value + 1);
        if (lastRound) setFinishedAt(clock());
      } else {
        playSfx("match");
      }
    } else {
      setMistakes((value) => value + 1);
      playSfx("wrong");
      setWrong({ left, right });
      if (wrongTimer.current) clearTimeout(wrongTimer.current);
      wrongTimer.current = setTimeout(() => setWrong(null), 650);
    }
  };

  const tapLeft = (id: number) => {
    if (solvedLeft.has(id)) return;
    if (selectedRight) tryPair(id, selectedRight);
    else setSelectedLeft(selectedLeft === id ? null : id);
  };

  const tapRight = (key: string) => {
    if (usedRight.has(key)) return;
    if (selectedLeft !== null) tryPair(selectedLeft, key);
    else setSelectedRight(selectedRight === key ? null : key);
  };

  const startRound = (index: number, list: CardPair[][]) => {
    setRoundIndex(index);
    setTiles(roundTiles(list[index] ?? []));
    setSolvedLeft(new Set());
    setUsedRight(new Set());
    setSelectedLeft(null);
    setSelectedRight(null);
  };

  const playAgain = () => {
    const fresh = matchRounds(set.questions);
    setRounds(fresh);
    setMistakes(0);
    setStartedAt(clock());
    setNow(clock());
    setFinishedAt(null);
    startRound(0, fresh);
  };

  const seconds = Math.max(0, Math.round(((finishedAt ?? now) - startedAt) / 1000));

  return (
    <ModeFrame
      title={set.title}
      modeName={`🔗 ${t.modeMatch}`}
      lang={lang}
      theme={theme}
      burst={burst}
      onLangChange={onLangChange}
      onBack={onBack}
      status={(
        <>
          <span className="kru-live-chip">{t.roundOf(Math.min(roundIndex + 1, rounds.length), rounds.length)}</span>
          <span className="kru-live-chip">⏱ {t.elapsed(seconds)}</span>
          <span className="kru-live-chip">{t.mistakes(mistakes)}</span>
        </>
      )}
    >
      <div className="kru-match">
        {!roundDone && <p className="kru-live-hint kru-match__hint">{t.matchHint}</p>}
        {roundDone ? (
          <div className="kru-mode-done">
            <p className="kru-mode-done__emoji" aria-hidden="true">{lastRound ? "🏆" : "🎉"}</p>
            <h2>{t.roundDone}</h2>
            {lastRound && <p>{t.matchFinished(seconds, mistakes)}</p>}
            <div className="kru-mode-done__actions">
              {lastRound ? (
                <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={playAgain}>
                  <RotateCcw size={20} aria-hidden="true" /> {t.playAgainMode}
                </button>
              ) : (
                <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={() => startRound(roundIndex + 1, rounds)}>
                  {t.nextRound}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="kru-match__board">
            <ul className="kru-match__col">
              {tiles.left.map((pair, index) => {
                const state = solvedLeft.has(pair.id) ? "solved" : wrong?.left === pair.id ? "wrong" : selectedLeft === pair.id ? "selected" : "idle";
                return (
                  <li key={pair.id}>
                    <button
                      type="button"
                      className="kru-match__tile kru-match__tile--question"
                      data-state={state}
                      data-size={textSize(pair.front)}
                      style={answerVars(theme, index)}
                      onClick={() => tapLeft(pair.id)}
                      disabled={state === "solved"}
                      aria-pressed={state === "selected"}
                    >
                      <QuestionPicture question={pair} className="kru-pic kru-match__pic" imageClassName="kru-match__photo" />
                      {pair.front}
                    </button>
                  </li>
                );
              })}
            </ul>
            <ul className="kru-match__col">
              {tiles.right.map((tile: AnswerTile) => {
                const state = usedRight.has(tile.key) ? "solved" : wrong?.right === tile.key ? "wrong" : selectedRight === tile.key ? "selected" : "idle";
                return (
                  <li key={tile.key}>
                    <button
                      type="button"
                      className="kru-match__tile kru-match__tile--answer"
                      data-state={state}
                      data-size={textSize(tile.text)}
                      onClick={() => tapRight(tile.key)}
                      disabled={state === "solved"}
                      aria-pressed={state === "selected"}
                    >
                      {tile.text}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </ModeFrame>
  );
}
