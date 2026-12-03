"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Speech, Square } from "lucide-react";
import { canSpeak, speak, stopSpeaking } from "@/lib/liveQuizSpeech";
import "./themes.css";

const noop = () => () => undefined;

/** Read-aloud button (a speaking-head icon, unlike the sound-effects toggle) that reads the text with the browser's voice. Hidden where speech is not supported. */
export function SpeakButton({
  text,
  label,
  stopLabel,
  className,
  size = 22,
}: {
  text: string;
  label: string;
  stopLabel: string;
  className?: string;
  size?: number;
}) {
  const supported = useSyncExternalStore(noop, canSpeak, () => false);
  const [speaking, setSpeaking] = useState(false);

  // Stop when the question changes or the button goes away.
  useEffect(() => () => stopSpeaking(), [text]);

  if (!supported) return null;
  const toggle = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    if (speak(text, () => setSpeaking(false))) setSpeaking(true);
  };
  return (
    <button
      type="button"
      className={`kru-speak${className ? ` ${className}` : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        toggle();
      }}
      aria-label={speaking ? stopLabel : label}
      title={speaking ? stopLabel : label}
      data-speaking={speaking ? "true" : "false"}
    >
      {speaking ? <Square size={size - 4} fill="currentColor" aria-hidden="true" /> : <Speech size={size} aria-hidden="true" />}
    </button>
  );
}
