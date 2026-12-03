import type { LiveLang } from "@/lib/liveQuizText";

/**
 * KruAorry's own visual themes for every way to play (ฉาก สี เสียง). All artwork is CSS,
 * SVG shapes and emoji; the music is generated in the browser from the scale below.
 */
export type LiveThemeId = "candy" | "space" | "ocean" | "jungle" | "classroom";

export interface AnswerPalette {
  /** Badge and accent colour (white text on it). */
  color: string;
  /** Card tint. */
  soft: string;
  /** Darker edge for the "chunky" bottom border. */
  edge: string;
}

export interface LiveTheme {
  id: LiveThemeId;
  emoji: string;
  name: Record<LiveLang, string>;
  dark: boolean;
  /** CSS custom properties set on the game root. */
  vars: Record<string, string>;
  answers: readonly [AnswerPalette, AnswerPalette, AnswerPalette, AnswerPalette];
  /** Emoji that runs along the timer bar. */
  runner: string;
  /** Emoji on the mystery boxes. */
  box: string;
  /** Floating decorations for the backdrop. */
  decor: readonly string[];
  backdrop: "candy" | "stars" | "bubbles" | "leaves" | "doodles";
  music: { tempo: number; notes: readonly number[]; bass: readonly number[]; wave: "sine" | "triangle" | "square" };
}

// Note numbers are semitones above A3 (220 Hz) so the scales stay readable.
export const LIVE_THEMES: Readonly<Record<LiveThemeId, LiveTheme>> = Object.freeze({
  candy: {
    id: "candy",
    emoji: "🍭",
    name: { th: "แดนขนมหวาน", en: "Candy Land" },
    dark: false,
    vars: {
      "--t-bg": "radial-gradient(circle at 15% 10%, #fff0f8 0, transparent 35%), radial-gradient(circle at 85% 85%, #e5f8ff 0, transparent 40%), linear-gradient(180deg, #ffd8ec 0%, #ffeccc 55%, #d9f4ff 100%)",
      "--t-surface": "#ffffff",
      "--t-border": "#ffc2de",
      "--t-text": "#4b1d42",
      "--t-muted": "#8a5a7f",
      "--t-accent": "#ff4f9a",
      "--t-accent-text": "#ffffff",
      "--t-accent-edge": "#d6327a",
      "--t-chip": "rgba(255, 255, 255, 0.85)",
      "--t-bar": "linear-gradient(90deg, #ff7eb6, #ffb547, #6ad6c4)",
    },
    answers: [
      { color: "#ff4f9a", soft: "#ffe3f0", edge: "#d6327a" },
      { color: "#16a39a", soft: "#dcf7f3", edge: "#0f7f78" },
      { color: "#7a5cf0", soft: "#ece6ff", edge: "#5a3fce" },
      { color: "#f08c00", soft: "#fff0d6", edge: "#c66f00" },
    ],
    runner: "🍬",
    box: "🧁",
    decor: ["🍭", "🍬", "🧁", "🍩", "☁️", "🍓", "🍪", "🍰"],
    backdrop: "candy",
    music: { tempo: 112, notes: [3, 7, 10, 15, 10, 7, 12, 7], bass: [-9, -9, -4, -4], wave: "triangle" },
  },
  space: {
    id: "space",
    emoji: "🚀",
    name: { th: "ภารกิจอวกาศ", en: "Space Mission" },
    dark: true,
    vars: {
      "--t-bg": "radial-gradient(circle at 20% 15%, rgba(124, 92, 255, 0.45) 0, transparent 40%), radial-gradient(circle at 85% 80%, rgba(45, 212, 191, 0.25) 0, transparent 40%), linear-gradient(180deg, #0b0c2a 0%, #171447 60%, #24185a 100%)",
      "--t-surface": "rgba(32, 27, 88, 0.88)",
      "--t-border": "rgba(167, 151, 255, 0.5)",
      "--t-text": "#f4f1ff",
      "--t-muted": "#b9b2e6",
      "--t-accent": "#2ee6d6",
      "--t-accent-text": "#08132b",
      "--t-accent-edge": "#18a99d",
      "--t-chip": "rgba(255, 255, 255, 0.12)",
      "--t-bar": "linear-gradient(90deg, #2ee6d6, #8b7bff, #ff6ad5)",
    },
    answers: [
      { color: "#2ee6d6", soft: "rgba(46, 230, 214, 0.14)", edge: "#13998e" },
      { color: "#ff6ad5", soft: "rgba(255, 106, 213, 0.14)", edge: "#c33fa3" },
      { color: "#a3e635", soft: "rgba(163, 230, 53, 0.14)", edge: "#74a81f" },
      { color: "#ffb547", soft: "rgba(255, 181, 71, 0.14)", edge: "#c98316" },
    ],
    runner: "🚀",
    box: "🛸",
    decor: ["🪐", "🌙", "☄️", "🛰️", "⭐", "🌟", "👽", "🌍"],
    backdrop: "stars",
    music: { tempo: 100, notes: [0, 7, 12, 14, 12, 7, 3, 7], bass: [-12, -12, -9, -7], wave: "sine" },
  },
  ocean: {
    id: "ocean",
    emoji: "🌊",
    name: { th: "ใต้ทะเล", en: "Under the Sea" },
    dark: false,
    vars: {
      "--t-bg": "radial-gradient(circle at 80% 5%, rgba(255, 255, 255, 0.6) 0, transparent 30%), linear-gradient(180deg, #c7f2ff 0%, #74d0f2 45%, #2a8fd0 100%)",
      "--t-surface": "rgba(255, 255, 255, 0.94)",
      "--t-border": "#a9e3f7",
      "--t-text": "#0b3557",
      "--t-muted": "#3f6b8a",
      "--t-accent": "#ff7a4d",
      "--t-accent-text": "#ffffff",
      "--t-accent-edge": "#d65a2f",
      "--t-chip": "rgba(255, 255, 255, 0.85)",
      "--t-bar": "linear-gradient(90deg, #ffd166, #ff7a4d, #ff4f9a)",
    },
    answers: [
      { color: "#ff6b4a", soft: "#ffe8e1", edge: "#cf4c2e" },
      { color: "#0f9d8f", soft: "#d8f5f1", edge: "#0b7a6f" },
      { color: "#2a6fd6", soft: "#e1ecff", edge: "#1d52a6" },
      { color: "#d99100", soft: "#fff3d1", edge: "#a96f00" },
    ],
    runner: "🐠",
    box: "🐚",
    decor: ["🐠", "🐟", "🐡", "🐙", "🐢", "🦀", "🐳", "🪸"],
    backdrop: "bubbles",
    music: { tempo: 92, notes: [5, 9, 12, 16, 12, 9, 7, 4], bass: [-7, -7, -12, -10], wave: "sine" },
  },
  jungle: {
    id: "jungle",
    emoji: "🌳",
    name: { th: "ป่ามหัศจรรย์", en: "Jungle Quest" },
    dark: false,
    vars: {
      "--t-bg": "radial-gradient(circle at 50% -10%, #fff8c9 0, transparent 40%), linear-gradient(180deg, #e3f8cf 0%, #a6dc7c 55%, #4f9b3f 100%)",
      "--t-surface": "#fffdf4",
      "--t-border": "#c9e7a8",
      "--t-text": "#203a17",
      "--t-muted": "#4f6b3f",
      "--t-accent": "#f59f00",
      "--t-accent-text": "#2a1a00",
      "--t-accent-edge": "#c47f00",
      "--t-chip": "rgba(255, 253, 244, 0.9)",
      "--t-bar": "linear-gradient(90deg, #8bd35a, #f5c400, #ff8a3d)",
    },
    answers: [
      { color: "#2f9e44", soft: "#e2f6e4", edge: "#227a33" },
      { color: "#e8590c", soft: "#ffe8d9", edge: "#b8440a" },
      { color: "#1c7ed6", soft: "#e0efff", edge: "#1562a8" },
      { color: "#ae3ec9", soft: "#f6e3fa", edge: "#8a2ea0" },
    ],
    runner: "🐒",
    box: "🥥",
    decor: ["🌿", "🍃", "🦋", "🌺", "🐒", "🦜", "🍌", "🐸"],
    backdrop: "leaves",
    music: { tempo: 120, notes: [0, 4, 7, 9, 7, 4, 2, 4], bass: [-12, -12, -5, -7], wave: "triangle" },
  },
  classroom: {
    id: "classroom",
    emoji: "✏️",
    name: { th: "ห้องเรียนครูอรรี่", en: "KruAorry Classroom" },
    dark: false,
    vars: {
      "--t-bg": "linear-gradient(rgba(125, 92, 238, 0.07) 1px, transparent 1px) 0 0 / 32px 32px, linear-gradient(90deg, rgba(125, 92, 238, 0.07) 1px, transparent 1px) 0 0 / 32px 32px, linear-gradient(180deg, #f6f3ff 0%, #fff3f8 100%)",
      "--t-surface": "#ffffff",
      "--t-border": "#dcd1ff",
      "--t-text": "#2e2160",
      "--t-muted": "#665b7e",
      "--t-accent": "#7d5cee",
      "--t-accent-text": "#ffffff",
      "--t-accent-edge": "#5c41b2",
      "--t-chip": "rgba(255, 255, 255, 0.9)",
      "--t-bar": "linear-gradient(90deg, #a88ef8, #fb85b3)",
    },
    answers: [
      { color: "#6f50d9", soft: "#f1ecff", edge: "#4e35a8" },
      { color: "#d64e80", soft: "#ffeef5", edge: "#a8385f" },
      { color: "#2f70d2", soft: "#eaf2ff", edge: "#2456a4" },
      { color: "#c77d12", soft: "#fff5e3", edge: "#9c6516" },
    ],
    runner: "✏️",
    box: "🎁",
    decor: ["✏️", "📚", "⭐", "📐", "🖍️", "📎", "🎒", "💡"],
    backdrop: "doodles",
    music: { tempo: 104, notes: [0, 4, 7, 12, 7, 4, 5, 9], bass: [-12, -12, -7, -5], wave: "triangle" },
  },
});

export const LIVE_THEME_IDS: readonly LiveThemeId[] = Object.freeze(["candy", "space", "ocean", "jungle", "classroom"]);
export const DEFAULT_THEME: LiveThemeId = "candy";
export const LIVE_THEME_STORAGE_KEY = "kruaorry.liveQuiz.theme";

export function isLiveThemeId(value: unknown): value is LiveThemeId {
  return typeof value === "string" && (LIVE_THEME_IDS as readonly string[]).includes(value);
}

export function liveTheme(id: LiveThemeId | undefined | null): LiveTheme {
  return LIVE_THEMES[isLiveThemeId(id) ? id : DEFAULT_THEME];
}

/** CSS variables for the theme plus the four answer palettes (--a0 … --a3). */
export function themeStyle(theme: LiveTheme): Record<string, string> {
  const style: Record<string, string> = { ...theme.vars };
  theme.answers.forEach((palette, index) => {
    style[`--a${index}`] = palette.color;
    style[`--a${index}-soft`] = palette.soft;
    style[`--a${index}-edge`] = palette.edge;
  });
  return style;
}

/** Inline style that points --choice* at answer palette `index`. */
export function answerVars(theme: LiveTheme, index: number): Record<string, string> {
  const palette = theme.answers[index % theme.answers.length];
  return { "--choice": palette.color, "--choice-soft": palette.soft, "--choice-edge": palette.edge };
}

/** Animal avatars students pick when they join (emoji, so every phone can show them). */
export const AVATARS: readonly string[] = Object.freeze([
  "🐱", "🐶", "🐼", "🦊", "🐸", "🐵", "🐰", "🐯",
  "🦁", "🐨", "🐧", "🦄", "🐙", "🐢", "🦖", "🐝",
]);

export function isAvatarIndex(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < AVATARS.length;
}

export function avatar(index: unknown): string {
  return AVATARS[isAvatarIndex(index) ? index : 0];
}

/**
 * Decoration placement that looks random but is the same on every render (no Math.random in
 * React render). Returns left/top in percent, size scale, animation delay and duration.
 */
export function decorSpot(index: number, total: number): { left: number; top: number; scale: number; delay: number; duration: number } {
  const golden = 0.618033988749895;
  const x = (index * golden + 0.13) % 1;
  const y = ((index * 7 + 3) % Math.max(total, 1)) / Math.max(total, 1);
  return {
    left: Math.round(4 + x * 88),
    top: Math.round(6 + y * 82),
    scale: 0.8 + ((index * 37) % 10) / 12,
    delay: -((index * 1.7) % 9),
    duration: 9 + ((index * 3) % 7),
  };
}
