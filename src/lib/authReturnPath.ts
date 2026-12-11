import { isResourceGrade } from "@/lib/resourceGrades";
import { isValidSlug } from "@/lib/resourceSlug";

// A login link may carry a destination, but never an arbitrary URL. Keeping
// this allowlist small prevents open redirects (only same-site paths of a few
// known shapes are ever returned). Sign-in may return to the back office
// ("/admin", optionally one "view"): that page checks the role itself and sends a
// non-admin to /app. Sign-UP never carries it (see authCompletionDestination).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u001f\u007f]/;
const BASE = "https://return-path.invalid";
const APP_VIEWS = new Set(["home", "library", "favorites", "plans", "requests"]);
const APP_FILTER_PARAMS = ["resource", "view", "q", "category", "grade"] as const;

// Where a signed-in member lands when nothing more specific was asked for: the
// same homepage everyone sees, with the member section (greeting, shortcuts,
// recently used). The member area (/app) stays one tap away.
export const MEMBER_HOME = "/";
export const SIGNUP_DESTINATION = MEMBER_HOME;
export const FREE_SIGNUP_HREF = "/login?mode=signup&next=%2Fapp";
export type AuthEntryMode = "signin" | "signup";

function hasOnlyParams(params: URLSearchParams, allowed: readonly string[]): boolean {
  const keys = [...params.keys()];
  return keys.every((key) => allowed.includes(key) && params.getAll(key).length === 1);
}

function internalUrl(raw: string | null | undefined): URL | null {
  if (!raw || raw.length > 700 || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || CONTROL.test(raw)) {
    return null;
  }

  try {
    const url = new URL(raw, BASE);
    return url.origin === BASE && !url.hash ? url : null;
  } catch {
    return null;
  }
}

function safeAppPath(url: URL): string | null {
  // The live quiz page takes nothing, one ready-to-teach set to add (/app/live?template=<slug>),
  if (url.pathname === "/app/live") {
    if (hasOnlyParams(url.searchParams, [])) return "/app/live";
    const template = url.searchParams.get("template");
    if (hasOnlyParams(url.searchParams, ["template"]) && template !== null && TEMPLATE_SLUG.test(template)) {
      return `/app/live?template=${template}`;
    }
    // ...or one shared set to copy (/app/live?copy=<12 hex>).
    const copy = url.searchParams.get("copy");
    return hasOnlyParams(url.searchParams, ["copy"]) && copy !== null && /^[0-9a-f]{12}$/.test(copy)
      ? `/app/live?copy=${copy}`
      : null;
  }
  if (url.pathname !== "/app" || !hasOnlyParams(url.searchParams, APP_FILTER_PARAMS)) return null;
  const resource = url.searchParams.get("resource");
  if (resource !== null && !UUID.test(resource)) return null;
  const view = url.searchParams.get("view");
  if (view !== null && !APP_VIEWS.has(view)) return null;
  const query = url.searchParams.get("q");
  if (query !== null && (!query.trim() || query.length > 100 || CONTROL.test(query))) return null;
  const category = url.searchParams.get("category");
  if (category !== null && (!category.trim() || category.length > 100 || CONTROL.test(category))) return null;
  const grade = url.searchParams.get("grade");
  if (grade !== null && !isResourceGrade(grade)) return null;
  return url.pathname + url.search;
}

const ADMIN_VIEW = /^[a-z][a-z0-9-]{0,39}$/;
const TEMPLATE_SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** "/admin" or "/admin?view=<name>". The admin page itself validates the view name. */
function safeAdminPath(url: URL): string | null {
  if (url.pathname !== "/admin" || !hasOnlyParams(url.searchParams, ["view"])) return null;
  const view = url.searchParams.get("view");
  if (view !== null && !ADMIN_VIEW.test(view)) return null;
  return url.pathname + url.search;
}

function safeResourceDetailPath(url: URL): string | null {
  // The English copy (/en/resources/…, เว็บ 2 ภาษา) is the same page in English.
  const match = /^(?:\/en)?\/resources\/([^/]+)$/.exec(url.pathname);
  // A detail page is addressed by UUID (every older link) or by slug.
  return match && (UUID.test(match[1]) || isValidSlug(match[1])) && hasOnlyParams(url.searchParams, [])
    ? url.pathname
    : null;
}

/** A "เกมจากเพื่อนครู" set page: /games/<12 hex> or its English copy /en/games/<12 hex>, nothing else. */
function safeLibrarySetPath(url: URL): string | null {
  return /^(?:\/en)?\/games\/[0-9a-f]{12}$/.test(url.pathname) && hasOnlyParams(url.searchParams, []) ? url.pathname : null;
}

/**
 * A membership CTA may remember only a member-app state or a public resource
 * detail. Keeping this narrower than the login allowlist prevents a crafted
 * `returnTo` from becoming an open redirect (or a loop back into membership).
 */
export function safeUpgradeReturnPath(raw: string | null | undefined): string {
  const url = internalUrl(raw);
  if (!url) return "/app";
  return safeAppPath(url) ?? safeResourceDetailPath(url) ?? safeLibrarySetPath(url) ?? "/app";
}

/**
 * The one paid-offer destination that may follow account creation: the
 * membership page itself, with only a plan and a safe `returnTo`. Anything else
 * (another path, extra parameters, an external URL) returns null.
 */
export function safeMembershipReturn(raw: string | null | undefined): string | null {
  const url = internalUrl(raw);
  if (!url || url.pathname !== "/membership") return null;
  if (!hasOnlyParams(url.searchParams, ["plan", "returnTo"])) return null;
  const plan = url.searchParams.get("plan");
  if (plan !== null && plan !== "founder" && plan !== "teacher") return null;
  const returnTo = url.searchParams.get("returnTo");
  if (returnTo !== null && safeUpgradeReturnPath(returnTo) !== returnTo) return null;
  return url.pathname + url.search;
}

/**
 * The teachers' whiteboard (/whiteboard or its English copy /en/whiteboard), with no parameters.
 * Its guest page sends both "สมัครฟรี" and "เข้าสู่ระบบ" here, so a new account opens the board.
 */
export function safeWhiteboardReturn(raw: string | null | undefined): string | null {
  const url = internalUrl(raw);
  return url && (url.pathname === "/whiteboard" || url.pathname === "/en/whiteboard") && hasOnlyParams(url.searchParams, [])
    ? url.pathname
    : null;
}

/** Where the choice of plan is remembered between the sign-up form and the confirmed account. */
export const MEMBERSHIP_NEXT_METADATA_KEY = "membership_next";

export function safeAuthNext(raw: string | null | undefined): string {
  const url = internalUrl(raw);
  if (!url) return MEMBER_HOME;
  if (url.pathname === "/" && hasOnlyParams(url.searchParams, [])) return MEMBER_HOME;

  const appPath = safeAppPath(url);
  if (appPath) return appPath;

  const adminPath = safeAdminPath(url);
  if (adminPath) return adminPath;

  const resourcePath = safeResourceDetailPath(url);
  if (resourcePath) return resourcePath;

  const libraryPath = safeLibrarySetPath(url);
  if (libraryPath) return libraryPath;

  const whiteboardPath = safeWhiteboardReturn(raw);
  if (whiteboardPath) return whiteboardPath;

  // The English member pages (เว็บ 2 ภาษา): "My account" and the membership page, without parameters.
  if ((url.pathname === "/en/app" || url.pathname === "/en/membership") && hasOnlyParams(url.searchParams, [])) {
    return url.pathname;
  }

  try {
    const membershipPath = safeMembershipReturn(raw);
    if (membershipPath) return membershipPath;
    if (url.pathname === "/membership") return MEMBER_HOME;

    // The English download page (/en/download/<id>) comes back to itself, so the visitor stays in English.
    const match = /^(?:\/en)?\/download\/([^/]+)$/.exec(url.pathname);
    if (!match || !UUID.test(match[1]) || !hasOnlyParams(url.searchParams, ["name", "autoclose"])) {
      return MEMBER_HOME;
    }
    const name = url.searchParams.get("name");
    if (name !== null && (!name || name.length > 180 || CONTROL.test(name) || /[\\/]/.test(name))) return MEMBER_HOME;
    const autoClose = url.searchParams.get("autoclose");
    if (autoClose !== null && autoClose !== "1") return MEMBER_HOME;
    return url.pathname + url.search;
  } catch {
    return MEMBER_HOME;
  }
}

/**
 * Signup is a single-purpose account-creation flow: it never carries a
 * download, a resource deep link or any other offer through confirmation. The
 * one exception is the membership page (plan and safe returnTo only), so a
 * visitor who chose a plan comes back to it after creating the account. Sign-in
 * may retain the wider allowlist above because it resumes an action for an
 * existing account.
 */
export function authCompletionDestination(
  mode: AuthEntryMode,
  rawNext: string | null | undefined,
): string {
  // The whiteboard is the other exception: a free tool for members, nothing to pay for.
  return mode === "signup"
    ? safeMembershipReturn(rawNext) ?? safeWhiteboardReturn(rawNext) ?? SIGNUP_DESTINATION
    : safeAuthNext(rawNext);
}

/**
 * Where the English sign-in page (/en/login) sends a member: "My account" in English (/en/app),
 * with their plan, favourites and tools, instead of the Thai home page. Sign-in still resumes any
 * allowlisted destination; sign-up always lands here.
 */
export const ENGLISH_MEMBER_HOME = "/en/app";

export function englishAuthDestination(mode: AuthEntryMode, rawNext: string | null | undefined): string {
  // Sign-up from the membership wizard comes back to it, the same as on the Thai page.
  if (mode === "signup") return safeMembershipReturn(rawNext) ?? safeWhiteboardReturn(rawNext) ?? ENGLISH_MEMBER_HOME;
  const next = safeAuthNext(rawNext);
  return next === MEMBER_HOME ? ENGLISH_MEMBER_HOME : next;
}

/**
 * Where Google sends the visitor back after "Continue with Google" (ครูเลือก 5 ธ.ค.).
 * The callback exchanges the code on our origin, then goes to `next` only after the same
 * sign-in allowlist (safeAuthNext / englishAuthDestination) checks it again there.
 */
export const OAUTH_CALLBACK_FLAG = "oauth";

export function buildOAuthRedirect(origin: string, lang: "th" | "en", rawNext: string | null | undefined): string {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set(OAUTH_CALLBACK_FLAG, "1");
  const next = lang === "en" ? englishAuthDestination("signin", rawNext) : safeAuthNext(rawNext);
  url.searchParams.set("next", next);
  if (lang === "en") url.searchParams.set("lang", "en");
  return url.toString();
}

/** The destination after a Google sign-in, re-checked on the callback (never trusts the URL). */
export function oauthCompletionDestination(rawNext: string | null | undefined, english: boolean): string {
  return english ? englishAuthDestination("signin", rawNext) : safeAuthNext(rawNext);
}

/**
 * The same page in the other language, for a `next` that already passed the sign-in allowlist:
 * resource, download and "เกมจากเพื่อนครู" pages, "My account" (/app ↔ /en/app) and the
 * membership page (/membership ↔ /en/membership; its plan and returnTo are Thai-page only).
 * Anything else (the live quiz, the back office) is the same address in both languages.
 */
function nextInLanguage(next: string, lang: "th" | "en"): string {
  const url = internalUrl(next);
  if (!url) return next;
  const path = url.pathname;
  if (lang === "en") {
    if (path === "/app" && !url.search) return "/en/app";
    if (path === "/membership") return "/en/membership";
    if (path === "/whiteboard") return "/en/whiteboard";
    if (/^\/(resources|download|games)\//.test(path)) return `/en${path}${url.search}`;
    return next;
  }
  if (path === "/en/app") return "/app";
  if (path === "/en/membership") return "/membership";
  if (path === "/en/whiteboard") return "/whiteboard";
  if (/^\/en\/(resources|download|games)\//.test(path)) return `${path.slice(3)}${url.search}`;
  return next;
}

/**
 * The language link on the sign-in page (/login ↔ /en/login, ครูเลือก 6 ธ.ค.): the same form in the
 * other language, keeping sign-up mode and where the visitor was going. `next` is checked against
 * the sign-in allowlist before it is carried over and again on the other page, so the link can
 * never carry an address the sign-in page would not accept.
 */
export function loginLanguageHref(target: "th" | "en", mode: AuthEntryMode, rawNext: string | null | undefined): string {
  const params = new URLSearchParams();
  if (mode === "signup") params.set("mode", "signup");
  const safe = safeAuthNext(rawNext);
  if (safe !== MEMBER_HOME) {
    const moved = safeAuthNext(nextInLanguage(safe, target));
    if (moved !== MEMBER_HOME) params.set("next", moved);
  }
  const query = params.toString();
  return `${target === "en" ? "/en/login" : "/login"}${query ? `?${query}` : ""}`;
}
