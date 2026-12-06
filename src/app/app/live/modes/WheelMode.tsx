"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import { playSfx } from "@/lib/liveQuizSound";
import { liveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import { pickIndex, wheelStopAngle, sliceColor } from "@/lib/liveQuizModes";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { ModeFrame, QuestionCard } from "./ModeFrame";

const SPIN_MS = 4200;

function slicePath(index: number, count: number): string {
  if (count === 1) return "M 0 -96 A 96 96 0 1 1 -0.01 -96 Z";
  const size = (Math.PI * 2) / count;
  const start = index * size;
  const end = start + size;
  const point = (angle: number) => `${(96 * Math.sin(angle)).toFixed(3)} ${(-96 * Math.cos(angle)).toFixed(3)}`;
  return `M 0 0 L ${point(start)} A 96 96 0 ${size > Math.PI ? 1 : 0} 1 ${point(end)} Z`;
}

export function WheelMode({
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
  const all = set.questions.map((_, index) => index);
  const [remaining, setRemaining] = useState<number[]>(all);
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [removePicked, setRemovePicked] = useState(true);
  const [burst, setBurst] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticker = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (ticker.current) clearTimeout(ticker.current);
  }, []);

  // Clicks that slow down with the wheel.
  const tickDown = (elapsed: number) => {
    if (elapsed >= SPIN_MS - 250) return;
    playSfx("spinTick");
    const gap = 45 + (elapsed / SPIN_MS) ** 2 * 420;
    ticker.current = setTimeout(() => tickDown(elapsed + gap), gap);
  };

  const spin = () => {
    if (spinning || remaining.length === 0) return;
    const slice = pickIndex(remaining.length);
    setAngle((current) => wheelStopAngle(slice, remaining.length, current));
    setSpinning(true);
    setRevealed(false);
    tickDown(0);
    timer.current = setTimeout(() => {
      setSpinning(false);
      setPicked(remaining[slice]);
      playSfx("pop");
    }, SPIN_MS);
  };

  const closeCard = () => {
    if (picked !== null && removePicked) setRemaining((current) => current.filter((index) => index !== picked));
    setPicked(null);
    setRevealed(false);
  };

  const startOver = () => {
    setRemaining(all);
    setPicked(null);
    setRevealed(false);
  };

  const count = remaining.length;
  const fontSize = count <= 8 ? 18 : count <= 16 ? 13 : count <= 24 ? 10 : 8;
  const question = picked !== null ? set.questions[picked] : null;

  return (
    <ModeFrame
      title={set.title}
      modeName={`🎡 ${t.modeWheel}`}
      lang={lang}
      theme={theme}
      burst={burst}
      onLangChange={onLangChange}
      onBack={onBack}
      fit
      status={<span className="kru-live-chip">{t.questionsLeft(count)}</span>}
    >
      <div className="kru-wheel">
        <div className="kru-wheel__stage">
          {count > 0 ? (
            <div className="kru-wheel__wrap">
              <span className="kru-wheel__pointer" aria-hidden="true" />
              <svg
                className="kru-wheel__svg"
                viewBox="-100 -100 200 200"
                role="img"
                aria-label={t.modeWheel}
                style={{ transform: `rotate(${angle}deg)`, transitionDuration: spinning ? `${SPIN_MS}ms` : "0ms" }}
              >
                <circle r="99" fill="#ffffff" stroke={theme.answers[0].edge} strokeWidth="3" />
                {remaining.map((questionIndex, slice) => {
                  const palette = theme.answers[sliceColor(slice, count, theme.answers.length)];
                  const middle = ((slice + 0.5) / count) * Math.PI * 2;
                  const radius = count === 1 ? 0 : 66;
                  return (
                    <g key={questionIndex}>
                      <path d={slicePath(slice, count)} fill={palette.color} stroke="#ffffff" strokeWidth="2" />
                      <text
                        x={radius * Math.sin(middle)}
                        y={-radius * Math.cos(middle)}
                        fontSize={fontSize}
                        fontWeight="700"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        transform={`rotate(${((slice + 0.5) / count) * 360} ${radius * Math.sin(middle)} ${-radius * Math.cos(middle)})`}
                      >
                        {questionIndex + 1}
                      </text>
                    </g>
                  );
                })}
                <circle r="18" fill="#ffffff" stroke={theme.answers[0].edge} strokeWidth="4" />
                <text x="0" y="1" fontSize="18" textAnchor="middle" dominantBaseline="central">{theme.emoji}</text>
              </svg>
            </div>
          ) : (
            <div className="kru-mode-done">
              <p className="kru-mode-done__emoji" aria-hidden="true">🎉</p>
              <h2>{t.allAsked}</h2>
            </div>
          )}
        </div>
        <div className="kru-wheel__side">
          <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={spin} disabled={spinning || count === 0}>
            {spinning ? t.spinning : `🎡 ${t.spin}`}
          </button>
          <label className="kru-mode-check">
            <input type="checkbox" checked={removePicked} onChange={(event) => setRemovePicked(event.target.checked)} />
            <span>{t.removePicked}</span>
          </label>
          <button type="button" className="kru-mode-btn" onClick={startOver} disabled={spinning}>
            <RotateCcw size={18} aria-hidden="true" /> {t.startOver}
          </button>
        </div>
      </div>

      {question && picked !== null && (
        <QuestionCard
          lang={lang}
          theme={theme}
          label={t.questionN(picked + 1)}
          text={question.text}
          pic={question.pic}
          img={question.img}
          imgs={question.imgs}
          snd={question.snd}
          snds={question.snds}
          listen={question.listen}
          choices={question.choices}
          answer={question.answer}
          revealed={revealed}
          onReveal={() => { setRevealed(true); playSfx("correct"); setBurst((value) => value + 1); }}
          onClose={closeCard}
        />
      )}
    </ModeFrame>
  );
}
