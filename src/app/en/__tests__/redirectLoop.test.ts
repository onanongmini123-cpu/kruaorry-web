import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));

import { createServerClient } from "@supabase/ssr";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { loginRedirectAllowed, type SignInCheck } from "@/lib/englishMemberAuth";

/*
 * The /en/app redirect loop (ครูพบหน้าเด้งไปมา, 6 ธ.ค.): the proxy (server) sees a session and lets
 * /en/app through, but the browser's check says otherwise. Each step below is the real proxy for
 * /en/login and the real rule /en/app follows, so the walk shows whether the visitor goes round.
 */
const ORIGIN = "https://example.com";
function serverSession(signedIn: boolean) {
  vi.mocked(createServerClient).mockReturnValue({
    auth: { getUser: vi.fn(async () => ({ data: { user: signedIn ? { id: "member-1" } : null }, error: null })) },
  } as never);
}

/** Follows the visitor from /en/app; `browser` is what the page's own check returns there. */
async function walk(browser: SignInCheck, serverSignedIn: boolean) {
  let url = "/en/app";
  let lastRedirectAt: number | null = null;
  let now = 1_000_000;
  const visited: string[] = [];
  for (let step = 0; step < 8; step++) {
    visited.push(url);
    if (url.startsWith("/en/login")) {
      serverSession(serverSignedIn);
      const response = await proxy(new NextRequest(ORIGIN + url));
      const location = response.headers.get("location");
      if (!location) return { visited, end: "login page shown" };
      url = location.replace(ORIGIN, "");
      now += 800;
      continue;
    }
    // On /en/app (the proxy let it through): the page's rule.
    if (browser === "signedIn") return { visited, end: "account shown" };
    if (browser === "checkFailed") return { visited, end: "error shown" };
    if (!loginRedirectAllowed(lastRedirectAt, now)) return { visited, end: "loop stopped, error shown" };
    lastRedirectAt = now;
    url = "/en/login?next=%2Fen%2Fapp";
    now += 800;
  }
  return { visited, end: "still going" };
}

beforeEach(() => vi.resetAllMocks());

describe("/en/app never sends the visitor round in circles", () => {
  it("a failed sign-in check shows an error and stays put", async () => {
    expect(await walk("checkFailed", true)).toEqual({ visited: ["/en/app"], end: "error shown" });
  });

  it("server signed in, browser signed out: one trip to /en/login, then it stops", async () => {
    const result = await walk("signedOut", true);
    expect(result.end).toBe("loop stopped, error shown");
    expect(result.visited).toEqual(["/en/app", "/en/login?next=%2Fen%2Fapp", "/en/app"]);
  });

  it("really signed out: the sign-in page stays open", async () => {
    expect(await walk("signedOut", false)).toEqual({ visited: ["/en/app", "/en/login?next=%2Fen%2Fapp"], end: "login page shown" });
  });

  it("the member area (Thai and English, one page) uses these rules", () => {
    const page = readFileSync(join(__dirname, "../../app/MemberArea.tsx"), "utf8");
    expect(page).toContain("classifySignInCheck(authResult)");
    expect(page).toContain('check === "checkFailed" || !loginRedirectAllowed(readLoginRedirectAt(storage), now)');
    // One sign-in redirect only, and only after the check above.
    const redirect = 'router.replace(`${currentSiteLang() === "en" ? "/en/login" : "/login"}';
    expect(page.split(redirect).length - 1).toBe(1);
    expect(page.indexOf("loginRedirectAllowed(")).toBeLessThan(page.indexOf(redirect));
  });
});
