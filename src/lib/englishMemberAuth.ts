import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { isPermanentAuthUser } from "@/lib/authIdentity";

/*
 * The English member pages (/en/app, /en/membership) ask the browser's Supabase client who is
 * signed in. "Not signed in" and "the check failed" are different answers: only the first may
 * send the visitor to /en/login. A failed check (network, an expired token that could not be
 * refreshed, a server error) is shown as an error with "Try again", because the proxy may still
 * see a valid session and send /en/login straight back to /en/app — a redirect loop.
 */
export type SignInCheck = "signedIn" | "signedOut" | "checkFailed";

interface GetUserResult {
  data: { user: { id: string; is_anonymous?: boolean } | null };
  error: unknown;
}

/** `result` is what supabase.auth.getUser() resolved to, or null when it threw. */
export function classifySignInCheck(result: GetUserResult | null | undefined): SignInCheck {
  if (!result) return "checkFailed";
  if (result.error) return isAuthSessionMissingError(result.error) ? "signedOut" : "checkFailed";
  // An anonymous session is a visitor here, exactly as in the proxy (isPermanentAuthUser).
  return isPermanentAuthUser(result.data.user) ? "signedIn" : "signedOut";
}

/** How long a second "go to /en/login" from /en/app is held back after the first one. */
export const LOGIN_REDIRECT_COOLDOWN_MS = 15_000;
export const LOGIN_REDIRECT_STORAGE_KEY = "kruaorry.enApp.loginRedirectAt";

/**
 * /en/app sends a signed-out visitor to /en/login once. If the visitor is back on /en/app within
 * the cooldown and still looks signed out, the server and the browser disagree about the session:
 * stop and show the error instead of sending them round again.
 */
export function loginRedirectAllowed(lastRedirectAt: number | null, now: number): boolean {
  return lastRedirectAt === null || !Number.isFinite(lastRedirectAt) || now - lastRedirectAt > LOGIN_REDIRECT_COOLDOWN_MS || now < lastRedirectAt;
}

export function readLoginRedirectAt(storage: Pick<Storage, "getItem"> | null): number | null {
  try {
    const raw = storage?.getItem(LOGIN_REDIRECT_STORAGE_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeLoginRedirectAt(storage: Pick<Storage, "setItem" | "removeItem"> | null, value: number | null): void {
  try {
    if (value === null) storage?.removeItem(LOGIN_REDIRECT_STORAGE_KEY);
    else storage?.setItem(LOGIN_REDIRECT_STORAGE_KEY, String(value));
  } catch {
    // Storage blocked (private mode): the cooldown is skipped, the error state still applies.
  }
}
