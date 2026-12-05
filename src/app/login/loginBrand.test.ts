import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// /login and /en/login both render LoginForm (Thai and English wording in src/lib/authText.ts).
const loginSource = readFileSync(new URL("./LoginForm.tsx", import.meta.url), "utf8");

describe("login and signup branding", () => {
  it("links both signed-out logos to the public home page", () => {
    expect(loginSource.match(/<BrandLogo href=\{t\.homeHref\}/g)).toHaveLength(2);
    expect(loginSource).toContain("mascotSize={104}");
    expect(loginSource).toContain("mascotSize={64}");
  });

  it("keeps a visible mobile logo and swaps to the larger brand panel on desktop", () => {
    expect(loginSource).toContain(".kru-login-form-brand { margin: 0 auto var(--sp-7); }");
    expect(loginSource).toContain(".kru-login-form-brand { display: none; }");
    expect(loginSource).toContain(".kru-login-brand { display: flex !important; }");
  });

  it("uses separate canonical signup and allowlisted sign-in destinations", () => {
    expect(loginSource).toContain("lang === \"en\" ? englishAuthDestination(mode, rawNext) : authCompletionDestination(mode, rawNext)");
    expect(loginSource).toContain("destinationFor(lang, requestedMode, rawNext)");
    expect(loginSource).toContain('destinationFor(lang, "signin", rawNext)');
    expect(loginSource).toContain("buildSignupConfirmationRedirect(window.location.origin, lang)");
    expect(loginSource).toContain('navigateAfterAuthChange(destinationFor(lang, "signup", rawNext))');
    // The remembered plan travels in the account's metadata, never in the confirmation link.
    expect(loginSource).toContain("[MEMBERSHIP_NEXT_METADATA_KEY]: safeMembershipReturn(rawNext)");
    expect(loginSource).toContain("navigateAfterAuthChange(signInDestination)");
  });

  it("redirects only a verified permanent user away from login", () => {
    expect(loginSource).toContain("!authError && isPermanentAuthUser(user)");
    expect(loginSource).not.toContain("if (user) router.replace(authenticatedDestination)");
  });
});
