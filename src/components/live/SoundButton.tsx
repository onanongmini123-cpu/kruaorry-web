"use client";

import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { soundUrl } from "@/lib/liveQuizMediaPath";
import "./sound.css";

/** Only one uploaded sound plays at a time across the page. */
let stopCurrent: (() => void) | null = null;

/** Stops whatever uploaded sound is playing (e.g. when the question changes). */
export function stopAllSounds(): void {
  stopCurrent?.();
  stopCurrent = null;
}

export function formatSoundSeconds(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Plays a teacher's uploaded sound (076): `path` is one of our .mp3 names, or `src` a local
 * preview (blob URL). Renders nothing for anything else. The click never reaches a parent
 * button (a choice tile), so tapping the speaker listens without answering.
 *
 * variant: "big" round speaker (question), "mini" small white circle (answer tile corner),
 * "chip" labelled pill (editor), "tile" large play button (my files).
 */
export function SoundButton({
  path,
  src,
  label,
  stopLabel,
  variant = "big",
  text,
  className,
  autoStopKey,
}: {
  path?: string | null;
  src?: string | null;
  label: string;
  stopLabel: string;
  variant?: "big" | "mini" | "chip" | "tile";
  /** Extra words on the chip variant (e.g. "เสียงคำถาม 0:04"). */
  text?: string;
  className?: string;
  /** Stop playing when this changes (e.g. the question number). */
  autoStopKey?: unknown;
}) {
  const url = src ?? soundUrl(path);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => () => {
    audioRef.current?.pause();
    audioRef.current = null;
  }, [url, autoStopKey]);

  if (!url || broken === url) return null;

  const stop = () => {
    audioRef.current?.pause();
    setPlaying(false);
  };

  const play = () => {
    stopAllSounds();
    // A fresh element each time: starts from the beginning, the browser cache keeps it cheap.
    const audio = new Audio(url);
    audio.onended = () => setPlaying(false);
    audio.onerror = () => {
      setPlaying(false);
      setBroken(url);
    };
    audioRef.current = audio;
    stopCurrent = stop;
    setPlaying(true);
    void audio.play().catch(() => setPlaying(false));
  };

  const size = variant === "big" ? 28 : variant === "tile" ? 26 : variant === "chip" ? 16 : 18;
  return (
    <button
      type="button"
      className={`kru-sound kru-sound--${variant}${className ? ` ${className}` : ""}`}
      data-playing={playing ? "true" : "false"}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        if (playing) stop();
        else play();
      }}
      onPointerDown={(event) => event.stopPropagation()}
      aria-label={playing ? stopLabel : label}
      title={playing ? stopLabel : label}
    >
      {playing ? <Square size={size - 6} fill="currentColor" aria-hidden="true" /> : <Volume2 size={size} aria-hidden="true" />}
      {variant === "chip" && text && <span>{text}</span>}
    </button>
  );
}
