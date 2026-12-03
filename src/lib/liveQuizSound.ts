"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Sound effects and background music for the game screens, synthesised in the browser with
 * the Web Audio API. Nothing is downloaded and no recorded music is used, so every sound is
 * KruAorry's own. Teachers can mute; the choice is remembered per browser.
 */
export type Sfx = "join" | "start" | "tick" | "correct" | "wrong" | "reveal" | "fanfare" | "spinTick" | "flip" | "match" | "pop";

export interface MusicPattern {
  tempo: number;
  /** Melody, semitones above A4. */
  notes: readonly number[];
  /** Bass, semitones above A3 (one per bar of four steps). */
  bass: readonly number[];
  wave: "sine" | "triangle" | "square";
}

const MUTED_KEY = "kruaorry.liveQuiz.muted";

let context: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let mutedMemory: boolean | null = null;
const listeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    const stored = window.localStorage.getItem(MUTED_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    // fall through
  }
  return mutedMemory ?? false;
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
    master = context.createGain();
    master.gain.value = 0.55;
    master.connect(context.destination);
    musicGain = context.createGain();
    musicGain.gain.value = 0.5;
    musicGain.connect(master);
  }
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  frequency: number,
  start: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  slideTo?: number,
) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(out);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

const C5 = 523.25;
const semitone = (base: number, steps: number) => base * 2 ** (steps / 12);

export function playSfx(name: Sfx) {
  if (readMuted()) return;
  const ctx = audio();
  if (!ctx || !master) return;
  const t = ctx.currentTime + 0.01;
  const out = master;
  switch (name) {
    case "join":
      tone(ctx, out, 660, t, 0.09, "sine", 0.22, 990);
      tone(ctx, out, 1320, t + 0.07, 0.1, "sine", 0.14);
      break;
    case "start":
      [0, 4, 7, 12, 16].forEach((step, i) => tone(ctx, out, semitone(C5, step), t + i * 0.07, 0.16, "triangle", 0.22));
      break;
    case "tick":
      tone(ctx, out, 1250, t, 0.035, "square", 0.05);
      break;
    case "correct":
      [0, 4, 7, 12].forEach((step, i) => tone(ctx, out, semitone(C5, step), t + i * 0.065, 0.18, "triangle", 0.24));
      break;
    case "wrong":
      tone(ctx, out, 233, t, 0.22, "sawtooth", 0.09, 196);
      tone(ctx, out, 175, t + 0.13, 0.3, "sawtooth", 0.08, 147);
      break;
    case "reveal":
      tone(ctx, out, 587, t, 0.12, "triangle", 0.2);
      tone(ctx, out, 880, t + 0.1, 0.22, "triangle", 0.2);
      break;
    case "fanfare":
      [0, 4, 7, 12].forEach((step, i) => tone(ctx, out, semitone(C5, step), t + i * 0.12, 0.22, "triangle", 0.24));
      [12, 16, 19].forEach((step) => tone(ctx, out, semitone(C5, step), t + 0.5, 0.9, "triangle", 0.16));
      break;
    case "spinTick":
      tone(ctx, out, 1500, t, 0.025, "square", 0.035);
      break;
    case "flip":
      tone(ctx, out, 520, t, 0.07, "triangle", 0.14, 780);
      break;
    case "match":
      tone(ctx, out, 988, t, 0.08, "sine", 0.2);
      tone(ctx, out, 1319, t + 0.06, 0.14, "sine", 0.18);
      break;
    case "pop":
      tone(ctx, out, 420, t, 0.08, "sine", 0.22, 900);
      break;
  }
}

/** Loop a short original tune until stopMusic() (lobby and question screens). */
export function startMusic(pattern: MusicPattern) {
  stopMusic();
  if (readMuted()) return;
  const ctx = audio();
  if (!ctx || !musicGain) return;
  const stepSeconds = 60 / pattern.tempo / 2;
  let step = 0;
  let nextTime = ctx.currentTime + 0.1;
  const out = musicGain;
  const schedule = () => {
    while (nextTime < ctx.currentTime + 0.35) {
      const note = pattern.notes[step % pattern.notes.length];
      tone(ctx, out, semitone(440, note), nextTime, stepSeconds * 0.9, pattern.wave, 0.05);
      if (step % 4 === 0) {
        const bass = pattern.bass[Math.floor(step / 4) % pattern.bass.length];
        tone(ctx, out, semitone(220, bass), nextTime, stepSeconds * 3.6, "sine", 0.07);
      }
      if (step % 2 === 1) tone(ctx, out, 2400, nextTime, 0.02, "square", 0.008);
      step += 1;
      nextTime += stepSeconds;
    }
  };
  schedule();
  musicTimer = setInterval(schedule, 100);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

export function setMuted(muted: boolean) {
  mutedMemory = muted;
  try {
    window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    // keep the in-memory choice
  }
  if (muted) stopMusic();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Muted state for the 🔊 / 🔇 button. */
export function useSoundMuted(): [boolean, (muted: boolean) => void] {
  const muted = useSyncExternalStore(subscribe, readMuted, () => false);
  const set = useCallback((next: boolean) => setMuted(next), []);
  return [muted, set];
}
