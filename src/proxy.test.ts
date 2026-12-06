import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));

import { createServerClient } from "@supabase/ssr";
import { NextRequest } from "next/server";
import { config, needsSession, proxy } from "./proxy";

const mockedCreateServerClient = vi.mocked(createServerClient);

beforeEach(() => vi.resetAllMocks());

function mockSession(
  user: { id: string; is_anonymous?: boolean } | null,
  error: unknown = null,
) {
  mockedCreateServerClient.mockReturnValue({
    auth: {
      getUser: vi.fn(async () => ({ data: { user }, error })),
    },
  } as never);
}

function mockRejectedSession() {
  mockedCreateServerClient.mockReturnValue({
    auth: {
      getUser: vi.fn(async () => { throw new Error("auth unavailable"); }),
    },
  } as never);
}

describe("application proxy", () => {
  it("preserves an authenticated session when an admin opens member preview", async () => {
    mockSession({ id: "admin-1" });
    const response = await proxy(new NextRequest("https://example.com/app?memberPreview=1"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("preserves an authenticated session when returning to the admin route", async () => {
    mockSession({ id: "admin-1" });
    const response = await proxy(new NextRequest("https://example.com/admin"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("redirects signed-out application traffic to login with the full return path", async () => {
    mockSession(null);
    const response = await proxy(new NextRequest("https://example.com/app?memberPreview=1"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://example.com/login?next=%2Fapp%3FmemberPreview%3D1",
    );
  });

  it("keeps a Supabase anonymous identity in the guest flow", async () => {
    mockSession({ id: "anonymous-1", is_anonymous: true });

    const login = await proxy(new NextRequest(
      "https://example.com/login?mode=signup&next=%2Fapp",
    ));
    const application = await proxy(new NextRequest(
      "https://example.com/app?resource=worksheet-1",
    ));

    expect(login.status).toBe(200);
    expect(login.headers.get("location")).toBeNull();
    expect(application.headers.get("location")).toBe(
      "https://example.com/login?next=%2Fapp%3Fresource%3Dworksheet-1",
    );
  });

  it("does not guard public catalogue routes", async () => {
    mockSession(null);
    const response = await proxy(new NextRequest("https://example.com/resources"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("sends an authenticated visitor away from signup to the member app (or back to the membership page they chose)", async () => {
    mockSession({ id: "member-1", is_anonymous: false });
    const toApp = await proxy(new NextRequest("https://example.com/login?mode=signup&next=%2Fapp%3Fview%3Dlibrary"));
    expect(toApp.status).toBe(307);
    expect(toApp.headers.get("location")).toBe("https://example.com/");
    const other = await proxy(new NextRequest("https://example.com/login?mode=signup&next=https%3A%2F%2Fevil.example"));
    expect(other.headers.get("location")).toBe("https://example.com/");
    const membership = await proxy(new NextRequest("https://example.com/login?mode=signup&next=%2Fmembership%3Fplan%3Dteacher"));
    expect(membership.headers.get("location")).toBe("https://example.com/membership?plan=teacher");
    expect(config.matcher).toContain("/login");
  });

  it("an already signed-in visitor who opens /login?next=/admin is sent to /admin (not /app), and never to another site", async () => {
    mockSession({ id: "admin-1" });
    const admin = await proxy(new NextRequest("https://example.com/login?next=%2Fadmin"));
    expect(admin.status).toBe(307);
    expect(admin.headers.get("location")).toBe("https://example.com/admin");
    const view = await proxy(new NextRequest("https://example.com/login?next=%2Fadmin%3Fview%3Dmembers"));
    expect(view.headers.get("location")).toBe("https://example.com/admin?view=members");
    for (const next of ["https%3A%2F%2Fevil.example%2Fadmin", "%2F%2Fevil.example", "%2Fadmin%2Fusers", "%2Fadmin%3Fnext%3Dhttps%3A%2F%2Fevil.example"]) {
      const bad = await proxy(new NextRequest(`https://example.com/login?next=${next}`));
      expect(bad.headers.get("location"), next).toBe("https://example.com/");
    }
    // Signing up never carries the back office along.
    const signup = await proxy(new NextRequest("https://example.com/login?mode=signup&next=%2Fadmin"));
    expect(signup.headers.get("location")).toBe("https://example.com/");
  });

  it("lets authenticated sign-in resume only an allowlisted destination", async () => {
    mockSession({ id: "member-1" });
    const safe = await proxy(new NextRequest(
      "https://example.com/login?next=%2Fmembership%3Fplan%3Dteacher",
    ));
    const unsafe = await proxy(new NextRequest(
      "https://example.com/login?next=https%3A%2F%2Fevil.example%2Fsteal",
    ));

    expect(safe.headers.get("location")).toBe("https://example.com/membership?plan=teacher");
    expect(unsafe.headers.get("location")).toBe("https://example.com/");
  });

  it("keeps the login page available to a signed-out visitor", async () => {
    mockSession(null);
    const response = await proxy(new NextRequest(
      "https://example.com/login?mode=signup&next=%2Fapp",
    ));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("treats an expired or unreadable session as a guest", async () => {
    mockSession({ id: "stale-member" }, { message: "session expired" });
    const expired = await proxy(new NextRequest("https://example.com/login?next=%2Fapp"));
    expect(expired.status).toBe(200);
    expect(expired.headers.get("location")).toBeNull();

    mockRejectedSession();
    const unreadable = await proxy(new NextRequest("https://example.com/app"));
    expect(unreadable.headers.get("location")).toBe(
      "https://example.com/login?next=%2Fapp",
    );
  });

  it("runs on server-rendered /resources pages so refreshed sessions are saved", () => {
    expect(config.matcher).toContain("/resources");
    expect(config.matcher).toContain("/resources/:path*");
  });

  it("marks a response that carries refreshed auth cookies as non-cacheable", async () => {
    mockedCreateServerClient.mockImplementation(((_url: string, _key: string, options: {
      cookies: { setAll: (cookies: { name: string; value: string; options: object }[], headers: Record<string, string>) => void };
    }) => ({
      auth: {
        getUser: vi.fn(async () => {
          options.cookies.setAll(
            [{ name: "sb-session", value: "refreshed", options: {} }],
            { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", Pragma: "no-cache" },
          );
          return { data: { user: { id: "member-1" } }, error: null };
        }),
      },
    })) as never);

    const response = await proxy(new NextRequest("https://example.com/resources"));

    expect(response.status).toBe(200);
    expect(response.cookies.get("sb-session")?.value).toBe("refreshed");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("never lets a redirect that may carry refreshed cookies be cached", async () => {
    mockedCreateServerClient.mockImplementation(((_url: string, _key: string, options: {
      cookies: { setAll: (cookies: { name: string; value: string; options: object }[], headers: Record<string, string>) => void };
    }) => ({
      auth: {
        getUser: vi.fn(async () => {
          options.cookies.setAll(
            [{ name: "sb-session", value: "refreshed", options: {} }],
            { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", Expires: "0", Pragma: "no-cache" },
          );
          return { data: { user: { id: "member-1" } }, error: null };
        }),
      },
    })) as never);

    // A signed-in member opening /login is sent on to the app with the new cookies.
    const redirect = await proxy(new NextRequest("https://example.com/login"));
    expect(redirect.status).toBe(307);
    expect(redirect.cookies.get("sb-session")?.value).toBe("refreshed");
    expect(redirect.headers.get("cache-control")).toContain("no-store");
    expect(redirect.headers.get("pragma")).toBe("no-cache");
    expect(redirect.headers.get("expires")).toBe("0");
  });

  it("marks the sign-in redirect for a signed-out visitor as non-cacheable too", async () => {
    mockSession(null);
    const response = await proxy(new NextRequest("https://example.com/app"));

    expect(response.status).toBe(307);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  describe("English pages (/en/...)", () => {
    const fromPage = (url: string, referer: string | null) =>
      new NextRequest(url, referer ? { headers: { referer } } : undefined);

    it("a guest who opens Make your own from an English page signs in on /en/login", async () => {
      mockSession(null);
      const response = await proxy(fromPage("https://example.com/app/live?live=68709722488e", "https://example.com/en/games/68709722488e"));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("https://example.com/en/login?next=%2Fapp%2Flive%3Flive%3D68709722488e");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    it("from a Thai page, another site or no referer it is the Thai /login, as before", async () => {
      for (const referer of [null, "https://example.com/games/68709722488e", "https://evil.example/en/games", "https://example.com/english", "not a url"]) {
        mockSession(null);
        const response = await proxy(fromPage("https://example.com/app/live", referer));
        expect(response.headers.get("location")).toBe("https://example.com/login?next=%2Fapp%2Flive");
      }
    });

    it("sends a signed-in member away from /en/login to My account (/en/app), or to an allowlisted page", async () => {
      expect(config.matcher).toContain("/en/:path*");
      mockSession({ id: "member-1" });
      expect((await proxy(new NextRequest("https://example.com/en/login"))).headers.get("location")).toBe("https://example.com/en/app");
      mockSession({ id: "member-1" });
      expect((await proxy(new NextRequest("https://example.com/en/login?mode=signup&next=%2Fadmin"))).headers.get("location")).toBe("https://example.com/en/app");
      mockSession({ id: "member-1" });
      expect((await proxy(new NextRequest("https://example.com/en/login?next=%2Fen%2Fgames%2F68709722488e"))).headers.get("location")).toBe("https://example.com/en/games/68709722488e");
      mockSession({ id: "member-1" });
      expect((await proxy(new NextRequest("https://example.com/en/login?next=https%3A%2F%2Fevil.example"))).headers.get("location")).toBe("https://example.com/en/app");
    });

    it("sends a guest who opens My account in English (/en/app) to the English sign-in", async () => {
      expect(config.matcher).toContain("/en/:path*");
      mockSession(null);
      const response = await proxy(new NextRequest("https://example.com/en/app"));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("https://example.com/en/login?next=%2Fen%2Fapp");
      mockSession({ id: "member-1" });
      expect((await proxy(new NextRequest("https://example.com/en/app"))).headers.get("location")).toBeNull();
    });

    it("keeps /en/login open to a guest", async () => {
      mockSession(null);
      const response = await proxy(new NextRequest("https://example.com/en/login"));
      expect(response.status).toBe(200);
    });
  });

  describe("language at the same address (เว็บ 2 ภาษา, แปลหน้าเดิม)", () => {
    const rewriteOf = (response: Response) => response.headers.get("x-middleware-rewrite");
    const req = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers });

    it("follows the browser's main language when nothing was chosen", async () => {
      expect(rewriteOf(await proxy(req("https://example.com/", { "accept-language": "en-US,en;q=0.9" })))).toBe("https://example.com/en");
      expect(rewriteOf(await proxy(req("https://example.com/", { "accept-language": "ja-JP,ja;q=0.9" })))).toBe("https://example.com/en");
      expect(rewriteOf(await proxy(req("https://example.com/", { "accept-language": "th-TH,th;q=0.9,en;q=0.8" })))).toBeNull();
      expect(rewriteOf(await proxy(req("https://example.com/en/games", { "accept-language": "th" })))).toBe("https://example.com/games");
    });

    it("leaves a crawler that sends no language on the address's own language", async () => {
      expect(rewriteOf(await proxy(req("https://example.com/")))).toBeNull();
      expect(rewriteOf(await proxy(req("https://example.com/en")))).toBeNull();
    });

    it("keeps the visitor's own choice on every page, ahead of the browser language", async () => {
      expect(rewriteOf(await proxy(req("https://example.com/en/games/0123456789ab", { cookie: "kru_lang=th", "accept-language": "en" })))).toBe("https://example.com/games/0123456789ab");
      expect(rewriteOf(await proxy(req("https://example.com/s/abc123", { cookie: "kru_lang=en", "accept-language": "th" })))).toBe("https://example.com/en/s/abc123");
    });

    it("keeps the query string, and leaves pages without a twin alone", async () => {
      expect(rewriteOf(await proxy(req("https://example.com/terms?x=1", { cookie: "kru_lang=en" })))).toBe("https://example.com/en/terms?x=1");
      for (const path of ["/teach/word-types", "/payment", "/en/unknown"]) {
        expect(rewriteOf(await proxy(req(`https://example.com${path}`, { cookie: "kru_lang=en" })))).toBeNull();
      }
    });

    it("does not check the session on pages that do not need it", async () => {
      await proxy(req("https://example.com/", { cookie: "kru_lang=en" }));
      await proxy(req("https://example.com/games", { "accept-language": "en" }));
      expect(mockedCreateServerClient).not.toHaveBeenCalled();
    });

    it("keeps the session fresh on a game set and its worksheet (the plan is read there), without sending guests away", async () => {
      for (const path of ["/games/0123456789ab", "/games/0123456789ab/print", "/en/games/0123456789ab/print"]) {
        expect(needsSession(path), path).toBe(true);
        mockSession(null);
        const response = await proxy(req(`https://example.com${path}?answers=1`));
        expect(response.headers.get("location"), path).toBeNull();
      }
      expect(needsSession("/games")).toBe(false);
      expect(needsSession("/games/0123456789ab/print/extra")).toBe(false);
    });

    it("signs an English visitor in in English, keeping the requested address", async () => {
      mockSession(null);
      const guest = await proxy(req("https://example.com/app?view=library", { cookie: "kru_lang=en" }));
      expect(guest.headers.get("location")).toBe("https://example.com/en/login?next=%2Fapp%3Fview%3Dlibrary");
      mockSession({ id: "member-1" });
      const member = await proxy(req("https://example.com/login", { cookie: "kru_lang=en" }));
      expect(member.headers.get("location")).toBe("https://example.com/en/app");
      mockSession({ id: "member-1" });
      const thai = await proxy(req("https://example.com/en/login", { cookie: "kru_lang=th" }));
      expect(thai.headers.get("location")).toBe("https://example.com/");
    });

    it("shows a signed-in member the twin page in their language", async () => {
      mockSession({ id: "member-1" });
      expect(rewriteOf(await proxy(req("https://example.com/app", { cookie: "kru_lang=en" })))).toBe("https://example.com/en/app");
      mockSession({ id: "member-1" });
      expect(rewriteOf(await proxy(req("https://example.com/app/live", { cookie: "kru_lang=en" })))).toBeNull();
    });
  });
});
