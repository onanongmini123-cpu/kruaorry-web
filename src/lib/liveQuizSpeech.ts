/**
 * Read-aloud with the browser's own voices (Web Speech API): free, no audio files.
 * Mixed Thai/English text is read in parts, each with a voice for its language, so
 * "farmer เป็นคำชนิดใด?" says "farmer" in English and the rest in Thai.
 */

export type SpeechLang = "th-TH" | "en-US";
export interface SpeechPart { lang: SpeechLang; text: string }

const THAI_CHAR = /[฀-๿]/;
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;
const HAS_WORD = /[\p{L}\p{N}]/u;

/** Splits text into runs for a Thai voice and an English voice; emoji are skipped. */
export function speechParts(text: string): SpeechPart[] {
  const clean = text.replace(/\p{Extended_Pictographic}|️|‍|⃣/gu, " ").replace(/\s+/g, " ").trim();
  const parts: SpeechPart[] = [];
  let current: SpeechPart | null = null;
  for (const char of clean) {
    const lang: SpeechLang | null = THAI_CHAR.test(char) ? "th-TH" : LATIN_OR_DIGIT.test(char) ? "en-US" : null;
    if (lang === null || (current && current.lang === lang)) {
      // Spaces and punctuation stay with the run they are in.
      if (current) current.text += char;
      else if (lang) current = { lang, text: char };
      continue;
    }
    if (current) parts.push(current);
    current = { lang, text: char };
  }
  if (current) parts.push(current);
  const merged: SpeechPart[] = [];
  for (const part of parts) {
    const textPart = part.text.trim();
    if (!HAS_WORD.test(textPart)) continue;
    const last = merged[merged.length - 1];
    if (last && last.lang === part.lang) last.text = `${last.text} ${textPart}`;
    else merged.push({ lang: part.lang, text: textPart });
  }
  return merged;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

function voiceFor(lang: SpeechLang): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.slice(0, 2);
  return voices.find((voice) => voice.lang === lang)
    ?? voices.find((voice) => voice.lang.replace("_", "-").startsWith(prefix))
    ?? null;
}

/** Reads the text aloud. Returns false when this browser cannot speak. */
export function speak(text: string, onDone?: () => void): boolean {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const parts = speechParts(text);
  if (parts.length === 0) return false;
  parts.forEach((part, index) => {
    const utterance = new SpeechSynthesisUtterance(part.text);
    utterance.lang = part.lang;
    const voice = voiceFor(part.lang);
    if (voice) utterance.voice = voice;
    // A little slower for English so young learners hear each sound.
    utterance.rate = part.lang === "en-US" ? 0.85 : 1;
    if (index === parts.length - 1 && onDone) {
      utterance.onend = onDone;
      utterance.onerror = onDone;
    }
    synth.speak(utterance);
  });
  return true;
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
