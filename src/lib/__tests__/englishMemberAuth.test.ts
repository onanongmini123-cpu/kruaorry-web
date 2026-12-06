import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { LOGIN_REDIRECT_COOLDOWN_MS, classifySignInCheck, loginRedirectAllowed, readLoginRedirectAt, writeLoginRedirectAt } from "../englishMemberAuth";
import { planDisplayName, planDisplayNameEn } from "../planDisplay";

const user = { id: "u1", is_anonymous: false };

describe("sign-in check on the English member pages", () => {
  it("tells signed out apart from a failed check", () => {
    expect(classifySignInCheck({ data: { user }, error: null })).toBe("signedIn");
    expect(classifySignInCheck({ data: { user: null }, error: null })).toBe("signedOut");
    expect(classifySignInCheck({ data: { user: null }, error: new AuthSessionMissingError() })).toBe("signedOut");
    expect(classifySignInCheck({ data: { user: { id: "a", is_anonymous: true } }, error: null })).toBe("signedOut");
    // Anything else is "we could not tell": never treated as signed out.
    expect(classifySignInCheck(null)).toBe("checkFailed");
    expect(classifySignInCheck({ data: { user: null }, error: new AuthRetryableFetchError("Failed to fetch", 0) })).toBe("checkFailed");
    expect(classifySignInCheck({ data: { user: null }, error: new AuthApiError("Invalid Refresh Token: Already Used", 400, "refresh_token_already_used") })).toBe("checkFailed");
    expect(classifySignInCheck({ data: { user: null }, error: new Error("boom") })).toBe("checkFailed");
  });

  it("allows one trip to /en/login, then holds the next one back", () => {
    const now = 1_000_000;
    expect(loginRedirectAllowed(null, now)).toBe(true);
    expect(loginRedirectAllowed(now - 1_000, now)).toBe(false);
    expect(loginRedirectAllowed(now - LOGIN_REDIRECT_COOLDOWN_MS - 1, now)).toBe(true);
    expect(loginRedirectAllowed(now + 60_000, now)).toBe(true); // clock moved back
  });

  it("keeps the redirect time in session storage, and survives blocked storage", () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
    expect(readLoginRedirectAt(storage)).toBeNull();
    writeLoginRedirectAt(storage, 42);
    expect(readLoginRedirectAt(storage)).toBe(42);
    writeLoginRedirectAt(storage, null);
    expect(readLoginRedirectAt(storage)).toBeNull();
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(readLoginRedirectAt(blocked)).toBeNull();
    expect(() => writeLoginRedirectAt(blocked, 1)).not.toThrow();
  });
});

describe("plan names on English pages", () => {
  it("never shows the stored Thai name, and Thai pages keep it", () => {
    expect(planDisplayNameEn("free", "ฟรี")).toBe("Free");
    expect(planDisplayName("free", "ฟรี")).toBe("ฟรี");
    expect(planDisplayNameEn("teacher", "Teacher")).toBe("Teacher Pro");
    expect(planDisplayNameEn("founder", "Founder 100")).toBe("Founder 100");
    expect(planDisplayNameEn("founder", "ผู้ก่อตั้ง")).toBe("Founder 100");
    expect(planDisplayNameEn("teacher_pro")).toBe("Teacher Pro (old plan)");
    expect(planDisplayNameEn("school", "แพ็กโรงเรียน")).toBe("school");
    expect(planDisplayNameEn("plus", null)).toBe("Plus");
  });
});
