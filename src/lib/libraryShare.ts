/** Links for sharing a "เกมจากเพื่อนครู" set (ครูเลือก 5 ธ.ค.: ปุ่มแชร์ + ภาพตอนวางลิงก์ + แถบชวนสมัคร). */

import type { LiveLang } from "@/lib/liveQuizText";

/** "" for the Thai pages, "/en" for their English copies (ครูเลือก 5 ธ.ค.: ลิงก์อังกฤษแยก /en). */
export function langPrefix(lang: LiveLang = "th"): string {
  return lang === "en" ? "/en" : "";
}

/** The library home: /games or /en/games. */
export function libraryHomePath(lang: LiveLang = "th"): string {
  return `${langPrefix(lang)}/games`;
}

export function libraryPath(code: string, lang: LiveLang = "th"): string {
  return `${libraryHomePath(lang)}/${encodeURIComponent(code)}`;
}

/** A set shared by private link: /s/<code> or /en/s/<code>. */
export function sharedSetPath(code: string, lang: LiveLang = "th"): string {
  return `${langPrefix(lang)}/s/${encodeURIComponent(code)}`;
}

/**
 * The same page in the other language, for the language switch: /games… ↔ /en/games…, /s… ↔ /en/s….
 * Any other path is returned as it is.
 */
export function pathInLang(path: string, lang: LiveLang): string {
  const english = path === "/en" || path.startsWith("/en/") || path.startsWith("/en?");
  const base = english ? path.slice(3) || "/" : path;
  if (!/^\/(games|s)(\/|\?|$)/.test(base)) return path;
  return lang === "en" ? `/en${base}` : base;
}

/** The set's address on whatever site the visitor is on (the real site, or a test preview). */
export function libraryShareUrl(origin: string, code: string, lang: LiveLang = "th"): string {
  return `${origin.replace(/\/+$/, "")}${libraryPath(code, lang)}`;
}

/** LINE's own share page: the visitor picks a chat or group in LINE. */
export function lineShareUrl(url: string): string {
  return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}`;
}

/** Facebook's share dialog (post, group or Messenger from there). */
export function facebookShareUrl(url: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

/** The line that goes with the link in the phone's own share menu. */
export function libraryShareText(title: string, lang: LiveLang = "th"): string {
  return lang === "en" ? `"${title.trim()}" — a free game to play on the board, no sign-up` : `เกม "${title.trim()}" เปิดเล่นบนจอได้เลย ไม่ต้องสมัคร`;
}

/** Free sign-up that comes back to the same set afterwards. The English page signs up on /en/login. */
export function librarySignupHref(code: string, lang: LiveLang = "th"): string {
  return `${langPrefix(lang)}/login?mode=signup&next=${encodeURIComponent(libraryPath(code, lang))}`;
}

/** Sign in, then come back to this set (the Thai or the English page). */
export function librarySigninHref(code: string, lang: LiveLang = "th"): string {
  return `${langPrefix(lang)}/login?next=${encodeURIComponent(libraryPath(code, lang))}`;
}

/** Cuts long text for the share picture at a whole character (never leaving a Thai mark alone) and adds "…". */
export function clipText(text: string, max: number): string {
  const trimmed = text.trim();
  const chars = Array.from(trimmed);
  if (chars.length <= max) return trimmed;
  let end = max;
  // A vowel or tone mark belongs to the consonant before it: cut before the whole group.
  while (end > 0 && /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(chars[end] ?? "")) end -= 1;
  // เ แ โ ใ ไ are written before their consonant: do not leave one hanging.
  while (end > 0 && /[\u0E40-\u0E44]/.test(chars[end - 1])) end -= 1;
  return `${chars.slice(0, end).join("").trimEnd()}…`;
}

/** Bigger letters for short set names in the share picture. */
export function shareTitleSize(title: string): number {
  const length = Array.from(title).length;
  if (length <= 14) return 66;
  if (length <= 24) return 56;
  if (length <= 36) return 48;
  return 42;
}
