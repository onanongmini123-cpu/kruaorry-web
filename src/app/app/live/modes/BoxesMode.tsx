"use client";

import { useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { CHOICE_COLORS, type LiveQuizSet } from "@/lib/liveQuiz";
import { clampTeams, shuffle } from "@/lib/liveQuizModes";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { ModeFrame, QuestionCard } from "./ModeFrame";

export function BoxesMode({
  set,
  lang,
  onLangChange,
  onBack,
}: {
  set: LiveQuizSet;
  lang: LiveLang;
  onLangChange: (lang: LiveLang) => void;
  onBack: () => void;
}) {
  const t = liveText(lang);
  // Box n hides a random question, so the teacher cannot steer which one comes up.
  const [order, setOrder] = useState<number[]>(() => shuffle(set.questions.map((_, index) => index)));
  const [opened, setOpened] = useState<Set<number>>(() => new Set());
  const [current, setCurrent] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [scores, setScores] = useState<number[]>([0, 0]);

  const openBox = (box: number) => {
    if (opened.has(box)) return;
    setOpened(new Set(opened).add(box));
    setCurrent(box);
    setRevealed(false);
  };

  const startOver = () => {
    setOrder(shuffle(set.questions.map((_, index) => index)));
    setOpened(new Set());
    setCurrent(null);
    setRevealed(false);
    setScores((list) => list.map(() => 0));
  };

  const setTeams = (count: number) => {
    const next = clampTeams(count);
    setScores((list) => Array.from({ length: next }, (_, index) => list[index] ?? 0));
  };

  const addPoints = (team: number, delta: number) =>
    setScores((list) => list.map((score, index) => (index === team ? Math.max(0, score + delta) : score)));

  const question = current !== null ? set.questions[order[current]] : null;

  return (
    <ModeFrame
      title={set.title}
      modeName={`🎁 ${t.modeBoxes}`}
      lang={lang}
      onLangChange={onLangChange}
      onBack={onBack}
      status={<span className="kru-live-chip">{t.openedCount(opened.size, order.length)}</span>}
    >
      <div className="kru-boxes">
        <div className="kru-boxes__main">
          <p className="kru-live-hint">{t.boxesHint}</p>
          <ul className="kru-boxes__grid" data-count={order.length > 20 ? "many" : "few"}>
            {order.map((_, box) => {
              const palette = CHOICE_COLORS[box % CHOICE_COLORS.length];
              const isOpen = opened.has(box);
              return (
                <li key={box}>
                  <button
                    type="button"
                    className="kru-boxes__box"
                    data-open={isOpen ? "true" : "false"}
                    style={{ ["--choice" as string]: palette.color, ["--choice-soft" as string]: palette.soft }}
                    onClick={() => openBox(box)}
                    disabled={isOpen}
                    aria-label={t.boxN(box + 1)}
                  >
                    <span className="kru-boxes__lid" aria-hidden="true">{isOpen ? "✓" : "🎁"}</span>
                    <span className="kru-boxes__number">{box + 1}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="kru-mode-btn" onClick={startOver}>
            <RotateCcw size={18} aria-hidden="true" /> {t.startOver}
          </button>
        </div>

        <aside className="kru-boxes__teams" aria-label={t.teams}>
          <h2>{t.teams}</h2>
          <ul>
            {scores.map((score, team) => {
              const palette = CHOICE_COLORS[team % CHOICE_COLORS.length];
              const name = t.teamN(team + 1);
              return (
                <li key={team} style={{ ["--choice" as string]: palette.color, ["--choice-soft" as string]: palette.soft }}>
                  <span className="kru-boxes__team">{name}</span>
                  <button type="button" className="kru-boxes__pt" onClick={() => addPoints(team, -1)} aria-label={t.minusPoint(name)}><Minus size={16} /></button>
                  <span className="kru-boxes__score">{score}</span>
                  <button type="button" className="kru-boxes__pt kru-boxes__pt--plus" onClick={() => addPoints(team, 1)} aria-label={t.addPoint(name)}><Plus size={16} /></button>
                </li>
              );
            })}
          </ul>
          <div className="kru-boxes__teamctl">
            <button type="button" className="kru-mode-btn" onClick={() => setTeams(scores.length - 1)} disabled={scores.length <= 2}>{t.removeTeam}</button>
            <button type="button" className="kru-mode-btn" onClick={() => setTeams(scores.length + 1)} disabled={scores.length >= 6}>{t.addTeam}</button>
          </div>
        </aside>
      </div>

      {question && current !== null && (
        <QuestionCard
          lang={lang}
          label={t.boxN(current + 1)}
          text={question.text}
          choices={question.choices}
          answer={question.answer}
          revealed={revealed}
          onReveal={() => setRevealed(true)}
          onClose={() => { setCurrent(null); setRevealed(false); }}
        />
      )}
    </ModeFrame>
  );
}
