import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The member area lives in MemberArea.tsx (one page, Thai and English); its words in memberAreaText.ts.
const pageSource = readFileSync(new URL("./MemberArea.tsx", import.meta.url), "utf8")
  + readFileSync(new URL("../../lib/memberAreaText.ts", import.meta.url), "utf8");

describe("member account integration", () => {
  it("keeps anonymous and expired identities outside the member app", () => {
    expect(pageSource).toContain("supabase.auth.getUser().catch(() => null)");
    // Signed in only with a permanent account (classifySignInCheck checks the error and the identity).
    expect(pageSource).toContain("classifySignInCheck(authResult)");
    expect(pageSource).toContain('check === "signedIn" ? authResult?.data.user ?? null : null');
    expect(pageSource).toContain('router.replace(`${currentSiteLang() === "en" ? "/en/login" : "/login"}?next=${encodeURIComponent(requestedPath)}`)');
  });

  it("loads only the signed-in member lifecycle and application status", () => {
    expect(pageSource).toContain("fetchMemberSubscription(supabase, user.id)");
    expect(pageSource).toContain("fetchUpgradeRequestsResult(supabase, user.id)");
    expect(pageSource).toContain("subscription={subscription}");
    expect(pageSource).toContain("entitlementsStatus={entitlementState.status}");
    expect(pageSource).toContain("onRetryEntitlements={retryEntitlements}");
    expect(pageSource).toContain("applications={upgradeRequests}");
    expect(pageSource).toContain("applicationsError={upgradeRequestsError}");
    expect(pageSource).toContain("membershipSummary={(");
  });

  it("renders the member plan through the shared display-name policy", () => {
    expect(pageSource).toContain("const nameOf = en ? planDisplayNameEn : planDisplayName;");
    expect(pageSource).toContain("nameOf(");
    expect(pageSource).toContain("memberPlanIdForDisplay(entitlements, subscription)");
    expect(pageSource).toContain("<small>{t.planPrefix}{currentPlanDisplayName}</small>");
    expect(pageSource).toContain('planPrefix: "แพ็ก "');
    expect(pageSource).toContain("t.plans.currentIs(currentPlanDisplayName)");
    expect(pageSource).toContain("currentIs: (name: string) => `แพ็กปัจจุบันของคุณคือ ${name}`");
    expect(pageSource).not.toContain("<small>แพ็ก {entitlements.planId}</small>");
    expect(pageSource).not.toContain("แพ็กปัจจุบันของคุณคือ {entitlements.planId}");
  });

  it("uses a large labelled home link in the responsive member hero", () => {
    expect(pageSource).toContain('<BrandLogo href={en ? "/en" : "/"} mascotSize="clamp(96px, 24vw, 144px)"');
    expect(pageSource).toContain(".kru-member-hero__mascot { min-height: 180px;");
    expect(pageSource).toContain(".kru-member-hero__mascot { min-height: 230px; margin-top: 0; }");
  });

  it("preserves the explicit premium upgrade journey", () => {
    expect(pageSource).toContain("membershipUpgradeHref");
    expect(pageSource).toContain("router.push(hrefInLang(membershipUpgradeHref(r, `/app?resource=${r.id}`), lang))");
  });

  it("shows pending upgrade status only for a matching required plan", () => {
    expect(pageSource).toContain('application.status === "pending" && resource.requiredPlanIds.includes(application.planId)');
    // The pending state lives in the detail panel; the card badge only shows the tier.
    expect(pageSource).toContain("hasPendingUpgradeFor(detail)");
    expect(pageSource).toContain("คำขออัปเกรดอยู่ระหว่างดำเนินการ");
    expect(pageSource).toContain("ติดตามคำขออัปเกรด");
  });

  it("exposes the current member destination in both desktop and mobile navigation", () => {
    expect(pageSource).toContain("ariaLabel={t.nav.menu}");
    expect(pageSource).toContain('menu: "เมนูสมาชิก"');
    expect(pageSource).toContain("aria-label={t.nav.mobileMenu}");
    expect(pageSource).toContain('mobileMenu: "เมนูสมาชิกบนมือถือ"');
    expect(pageSource).toContain('aria-current={active ? "page" : undefined}');
  });

  it("the member menu's home tab opens the shared homepage instead of a second home view", () => {
    expect(pageSource).toContain('if (key === "home") {\n      router.push(en ? "/en" : MEMBER_HOME);');
    expect(pageSource).toContain('onChange={(k) => selectNav(k as View | "live")}');
    // The desktop-only "เกมแข่งสด" item opens its own page.
    expect(pageSource).toMatch(/if \(key === "live"\) \{\n(?:\s*\/\/[^\n]*\n)?\s*if \(en\) rememberLiveLang\("en"\);\n\s*router\.push\("\/app\/live"\);/);
    expect(pageSource).toContain("onClick={() => selectNav(tab.key as View)}");
  });
});
