/*
 * The site language (เว็บ 2 ภาษา, ครูเลือก 6 ธ.ค.: "แปลหน้าเดิม" แบบ Kahoot + อัตโนมัติตามเบราว์เซอร์).
 *
 * - A visitor's own choice (the ไทย | English buttons) is kept in the `kru_lang` cookie and wins
 *   on every page, after a refresh and after signing in.
 * - With no choice yet, the browser's main language decides: Thai → Thai; English or any other
 *   language → English. Country or IP address is never used.
 * - With neither (search-engine crawlers send no language), the address decides: /en… is
 *   English, everything else Thai, exactly as before.
 * - Switching never moves the visitor: the proxy shows the other language's page at the same
 *   address (a rewrite, not a redirect). The /en… addresses keep working.
 * Nothing here reads or writes the database.
 */

export type SiteLang = "th" | "en";

export const SITE_LANG_COOKIE = "kru_lang";
export const SITE_LANG_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function isSiteLang(value: unknown): value is SiteLang {
  return value === "th" || value === "en";
}

/** The language a browser asks for first (Accept-Language), or null when it says nothing. */
export function browserPrimaryLang(acceptLanguage: string | null | undefined): SiteLang | null {
  if (!acceptLanguage?.trim()) return null;
  const ranked = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.tag && entry.tag !== "*" && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  if (ranked.length === 0) return null;
  return ranked[0].tag === "th" || ranked[0].tag.startsWith("th-") ? "th" : "en";
}

/** The same rule for a browser's own list (navigator.languages). */
export function navigatorPrimaryLang(languages: readonly string[] | null | undefined): SiteLang | null {
  const first = languages?.find((language) => language && language.trim());
  if (!first) return null;
  const tag = first.trim().toLowerCase();
  return tag === "th" || tag.startsWith("th-") ? "th" : "en";
}

/** The address's own language: /en and /en/… are English, the rest Thai. */
export function routeLangOf(pathname: string): SiteLang {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "th";
}

/** Choice first, then the browser's main language, then the address. */
export function resolveSiteLang(input: { cookie?: string | null; acceptLanguage?: string | null; pathname: string }): SiteLang {
  if (isSiteLang(input.cookie)) return input.cookie;
  return browserPrimaryLang(input.acceptLanguage) ?? routeLangOf(input.pathname);
}

/*
 * Pages that exist in both languages: the Thai address and its English twin under /en. The live
 * quiz (/app/live), the back office and the teaching sets (/teach) are not here: the first picks
 * its own language, the others are Thai only.
 */
const PAIRED = [
  /^\/$/,
  /^\/resources$/,
  /^\/resources\/[^/]+$/,
  /^\/download\/[^/]+$/,
  /^\/games$/,
  /^\/games\/[^/]+$/,
  /^\/s\/[^/]+$/,
  /^\/login$/,
  /^\/reset-password$/,
  /^\/terms$/,
  /^\/privacy$/,
  /^\/membership$/,
  /^\/app$/,
  /^\/whiteboard$/,
];

function thaiPathOf(pathname: string): string {
  if (pathname === "/en") return "/";
  return pathname.startsWith("/en/") ? pathname.slice(3) : pathname;
}

/** True when the page has a Thai and an English version (either address may be given). */
export function hasLanguageTwin(pathname: string): boolean {
  const thai = thaiPathOf(pathname);
  return PAIRED.some((pattern) => pattern.test(thai));
}

/** The address of the same page in `lang`, or null when it has no twin. */
export function pathInLang(pathname: string, lang: SiteLang): string | null {
  if (!hasLanguageTwin(pathname)) return null;
  const thai = thaiPathOf(pathname);
  if (lang === "th") return thai;
  return thai === "/" ? "/en" : `/en${thai}`;
}

/** The cookie line written when the visitor picks a language (not HttpOnly: the page sets it). */
export function siteLangCookie(lang: SiteLang, secure: boolean): string {
  return `${SITE_LANG_COOKIE}=${lang}; Path=/; Max-Age=${SITE_LANG_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * A link (path with optional ?query and #hash) moved to `lang`'s address when the page has a
 * twin; anything else (no twin, outside links) is returned as it was. Used by pages that switch
 * language in place, so their links lead to the same language without a stale cached page.
 */
export function hrefInLang(href: string, lang: SiteLang): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const moved = pathInLang(path, lang);
  return moved === null ? href : `${moved}${cut === -1 ? "" : href.slice(cut)}`;
}
