"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Shuffle } from "lucide-react";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import { playSfx } from "@/lib/liveQuizSound";
import { liveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import { cardPairs, shuffle, textSize } from "@/lib/liveQuizModes";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { SpeakButton } from "@/components/live/SpeakButton";
import { ModeFrame } from "./ModeFrame";
import { QuestionPicture } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

export function CardsMode({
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
  const pairs = useMemo(() => cardPairs(set.questions), [set.questions]);
  const [order, setOrder] = useState<number[]>(() => pairs.map((_, index) => index));
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const count = order.length;
  const go = (delta: number) => {
    setFlipped(false);
    setPosition((current) => Math.min(count - 1, Math.max(0, current + delta)));
  };

  const mix = () => {
    setOrder(shuffle(pairs.map((_, index) => index)));
    setPosition(0);
    setFlipped(false);
  };

  // Keyboard for the teacher's laptop or a presenter clicker.
  useEffect(() => {
    const step = (delta: number) => {
      setFlipped(false);
      setPosition((current) => Math.min(count - 1, Math.max(0, current + delta)));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") step(1);
      else if (event.key === "ArrowLeft" || event.key === "PageUp") step(-1);
      else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        playSfx("flip");
        setFlipped((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  const card = pairs[order[position]];

  return (
    <ModeFrame
      fit
      title={set.title}
      modeName={`🃏 ${t.modeCards}`}
      lang={lang}
      theme={theme}
      onLangChange={onLangChange}
      onBack={onBack}
      status={<span className="kru-live-chip">{t.cardOf(position + 1, order.length)}</span>}
    >
      <div className="kru-cards">
        {card && (
          <button
            type="button"
            className="kru-cards__card"
            data-flipped={flipped ? "true" : "false"}
            onClick={() => { playSfx("flip"); setFlipped((value) => !value); }}
            aria-label={flipped ? `${t.backSide}: ${card.back}` : `${t.front}: ${card.listen ? t.listenPrompt : card.front}. ${t.tapToFlip}`}
          >
            <span className="kru-cards__inner">
              <span className="kru-cards__face kru-cards__face--front">
                <span className="kru-cards__label">{t.front}</span>
                <span className="kru-cards__main">
                  <QuestionPicture question={card} className="kru-pic kru-cards__pic" imageClassName="kru-cards__photo" eager />
                  <span className="kru-cards__text" data-size={card.listen ? "s" : textSize(card.front)}>{card.listen ? "🎧" : card.front}</span>
                </span>
                <span className="kru-cards__hint">{t.tapToFlip}</span>
              </span>
              <span className="kru-cards__face kru-cards__face--back">
                <span className="kru-cards__label">{t.backSide}</span>
                <span className="kru-cards__text" data-size={textSize(card.back)}>{card.back}</span>
              </span>
            </span>
          </button>
        )}
        <div className="kru-cards__progress" aria-hidden="true">
          <span style={{ width: `${((position + 1) / Math.max(1, order.length)) * 100}%` }} />
        </div>
        <div className="kru-cards__controls">
          {card?.snd && <SoundButton path={card.snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={card.id} />}
          {card && !(card.listen && !flipped) && <SpeakButton text={flipped ? card.back : card.front} label={t.speakLabel} stopLabel={t.stopSpeaking} />}
          <button type="button" className="kru-mode-btn" onClick={() => go(-1)} disabled={position === 0}>
            <ChevronLeft size={20} aria-hidden="true" /> {t.previous}
          </button>
          <button type="button" className="kru-mode-btn" onClick={mix}>
            <Shuffle size={18} aria-hidden="true" /> {t.shuffle}
          </button>
          <button type="button" className="kru-mode-btn kru-mode-btn--primary" onClick={() => go(1)} disabled={position >= order.length - 1}>
            {t.nextCard} <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </ModeFrame>
  );
}
