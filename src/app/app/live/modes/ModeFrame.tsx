"use client";

import type { ReactNode } from "react";
import { ArrowLeft, Maximize2 } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { Confetti } from "@/components/live/Confetti";
import { SpeakButton } from "@/components/live/SpeakButton";
import { SoundToggle } from "@/components/live/SoundToggle";
import { ThemeBackdrop } from "@/components/live/ThemeBackdrop";
import { choiceLetter, liveText, type LiveLang } from "@/lib/liveQuizText";
import { LIVE_THEME_IDS, answerVars, themeStyle, type LiveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import "./modes.css";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

/** Shared top bar for the on-screen modes (no phones, nothing stored). */
export function ModeFrame({
  title,
  modeName,
  lang,
  theme,
  burst = 0,
  onLangChange,
  onThemeChange,
  onBack,
  status,
  fit = false,
  children,
}: {
  title: string;
  modeName: string;
  lang: LiveLang;
  theme: LiveTheme;
  /** Increase to fire confetti. */
  burst?: number;
  onLangChange: (lang: LiveLang) => void;
  /** When given, a button in the bar cycles through the themes. */
  onThemeChange?: (theme: LiveThemeId) => void;
  onBack: () => void;
  status?: ReactNode;
  /** Keep the whole mode inside one screen (no page scroll), e.g. the wheel. */
  fit?: boolean;
  children: ReactNode;
}) {
  const t = liveText(lang);
  const fullscreen = () => {
    const element = document.documentElement;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (element.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
  };
  return (
    <section className={`kru-live-stage kru-themed kru-mode${fit ? " kru-mode--fit" : ""}`} data-dark={theme.dark ? "true" : "false"} style={themeStyle(theme)}>
      <ThemeBackdrop theme={theme} />
      <Confetti burst={burst} colors={theme.answers.map((palette) => palette.color)} />
      <header className="kru-live-bar kru-layer">
        <div className="kru-live-bar__left">
          <button type="button" className="kru-live-bar__btn" onClick={onBack} aria-label={t.backToModes}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <Mascot size={36} decorative />
          <span className="kru-live-bar__title">{title}</span>
          <span className="kru-live-chip">{modeName}</span>
        </div>
        <div className="kru-live-bar__right">
          {status}
          {onThemeChange && (
            <button
              type="button"
              className="kru-live-bar__btn kru-live-bar__btn--emoji"
              onClick={() => onThemeChange(LIVE_THEME_IDS[(LIVE_THEME_IDS.indexOf(theme.id) + 1) % LIVE_THEME_IDS.length])}
              aria-label={`${t.themeNext}: ${theme.name[lang]}`}
              title={t.themeNext}
            >
              <span aria-hidden="true">{theme.emoji}</span>
            </button>
          )}
          <SoundToggle labelOn={t.soundMute} labelOff={t.soundUnmute} />
          <LiveLangToggle lang={lang} onChange={onLangChange} />
          <button type="button" className="kru-live-bar__btn" onClick={fullscreen} aria-label={t.fullScreen}>
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="kru-mode__body kru-layer">{children}</div>
    </section>
  );
}

/** A question shown big, with lettered choices; the correct one lights up once revealed. */
export function QuestionCard({
  lang,
  theme,
  label,
  text,
  pic,
  img,
  imgs,
  snd,
  snds,
  listen,
  choices,
  answer,
  revealed,
  onReveal,
  onClose,
}: {
  lang: LiveLang;
  theme: LiveTheme;
  label: string;
  text: string;
  pic?: string;
  img?: string;
  imgs?: readonly (string | null)[];
  snd?: string;
  snds?: readonly (string | null)[];
  listen?: true;
  choices: readonly string[];
  answer: number;
  revealed: boolean;
  onReveal: () => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  return (
    <div className="kru-mode-overlay" role="dialog" aria-modal="true" aria-label={label}>
      <div className="kru-mode-qcard">
        <span className="kru-live-chip">{label}</span>
        <QuestionPicture question={{ pic, img }} className="kru-pic kru-mode-qcard__pic" imageClassName="kru-mode-qcard__photo" eager />
        <div className="kru-mode-qcard__textrow">
          {snd && <SoundButton path={snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={label} />}
          {/* A listening question keeps its text hidden until the answer is shown. */}
          <h2 className="kru-mode-qcard__text">{listen && snd && !revealed ? t.listenPrompt : text}</h2>
          {!(listen && !revealed) && <SpeakButton text={text} label={t.speakLabel} stopLabel={t.stopSpeaking} />}
        </div>
        <ul className="kru-mode-qcard__choices">
          {choices.map((choice, index) => (
            <li key={index} data-correct={revealed ? String(index === answer) : undefined} style={answerVars(theme, index)}>
              <span className="kru-mode-qcard__letter">{revealed && index === answer ? "✓" : choiceLetter(index, lang)}</span>
              {imgs?.[index] && <QuizImage path={imgs[index]} className="kru-mode-qcard__img" eager />}
              <span>{choice}</span>
              {snds?.[index] && <SoundButton path={snds[index]} label={t.playSound} stopLabel={t.stopSound} variant="mini" autoStopKey={label} className="kru-mode-qcard__sound" />}
            </li>
          ))}
        </ul>
        <div className="kru-mode-qcard__actions">
          {!revealed && <button type="button" className="kru-mode-btn kru-mode-btn--primary" onClick={onReveal}>{t.showAnswer}</button>}
          <button type="button" className="kru-mode-btn" onClick={onClose} autoFocus={revealed}>{t.close}</button>
        </div>
      </div>
    </div>
  );
}
