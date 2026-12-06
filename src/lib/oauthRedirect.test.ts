import { describe, expect, it } from "vitest";
import { buildOAuthRedirect, oauthCompletionDestination } from "@/lib/authReturnPath";

describe("Google sign-in redirect (ครูเลือก 5 ธ.ค.)", () => {
  const origin = "https://kruaorry.com";

  it("returns to our own callback with an allowlisted next", () => {
    const url = new URL(buildOAuthRedirect(origin, "th", "/membership?plan=teacher"));
    expect(url.origin).toBe(origin);
    expect(url.pathname).toBe("/auth/callback");
    expect(url.searchParams.get("oauth")).toBe("1");
    expect(url.searchParams.get("next")).toBe("/membership?plan=teacher");
    expect(url.searchParams.has("lang")).toBe(false);
  });

  it("drops an external or unknown next", () => {
    expect(new URL(buildOAuthRedirect(origin, "th", "https://evil.example/x")).searchParams.get("next")).toBe("/");
    expect(new URL(buildOAuthRedirect(origin, "th", "//evil.example")).searchParams.get("next")).toBe("/");
  });

  it("English sign-in starts in My account (/en/app) and keeps lang", () => {
    const url = new URL(buildOAuthRedirect(origin, "en", null));
    expect(url.searchParams.get("next")).toBe("/en/app");
    expect(url.searchParams.get("lang")).toBe("en");
  });

  it("re-checks the destination on the callback", () => {
    expect(oauthCompletionDestination("https://evil.example", false)).toBe("/");
    expect(oauthCompletionDestination("/membership?plan=founder", false)).toBe("/membership?plan=founder");
    expect(oauthCompletionDestination(null, true)).toBe("/en/app");
  });
});
