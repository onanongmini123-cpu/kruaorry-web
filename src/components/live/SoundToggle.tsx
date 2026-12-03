"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useSoundMuted } from "@/lib/liveQuizSound";

/** 🔊 / 🔇 for the music and sound effects on the teacher's screen. */
export function SoundToggle({ labelOn, labelOff }: { labelOn: string; labelOff: string }) {
  const [muted, setMuted] = useSoundMuted();
  return (
    <button
      type="button"
      className="kru-live-bar__btn"
      onClick={() => setMuted(!muted)}
      aria-pressed={muted}
      aria-label={muted ? labelOff : labelOn}
      title={muted ? labelOff : labelOn}
    >
      {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    </button>
  );
}
