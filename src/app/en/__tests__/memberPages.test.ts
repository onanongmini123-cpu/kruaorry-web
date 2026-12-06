import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemberAccountStatus } from "@/components/MemberAccountStatus";
import type { UpgradeRequest } from "@/lib/data";
import type { MemberSubscription } from "@/lib/memberAccount";
import { isProtectedAppPath } from "@/lib/routeAccess";
import { SITE_EN } from "@/lib/siteText";
import robots from "@/app/robots";
import type { EnglishMemberState } from "../useEnglishMemberAccount";

// เว็บ 2 ภาษา (6 ธ.ค. 2569): /en/membership and /en/app. ครูเลือก "บอกวิธีจ่าย ยังไม่โชว์ราคา".
const THAI = /[฀-๿]/;
let state: EnglishMemberState = { status: "loading" };
vi.mock("../useEnglishMemberAccount", () => ({
  useEnglishMemberAccount: () => ({ state, retryEntitlements: () => {}, supabase: { auth: {} } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }) }));

const { default: MembershipPage } = await import("../membership/page");
const { default: MemberHome } = await import("../app/page");

const subscription: MemberSubscription = { id: "s", planId: "teacher", planName: "Teacher", status: "active", source: "trial", billingInterval: "none", currentPeriodEnd: "2099-10-02T00:00:00.000Z", createdAt: "2099-09-25T00:00:00.000Z" };
const request: UpgradeRequest = { id: "a", referenceCode: "KA-00000001", planId: "teacher", status: "pending", quotedAmountThb: 699, paymentReportedAt: null, lineSlipReceivedAt: "2099-09-26T00:00:00.000Z", paymentPaidAt: null, paymentConfirmedAt: null, paymentConfirmedAmountThb: null, paymentReference: null, resolutionReasonCode: null, createdAt: "2099-09-25T00:00:00.000Z" };

function ready(overrides: Partial<Extract<EnglishMemberState, { status: "ready" }>["account"]> = {}): EnglishMemberState {
  return {
    status: "ready",
    account: {
      userId: "u", role: "member", name: "Ann", canUseMemberArea: true,
      plans: [{ id: "teacher", name: "Teacher" } as never],
      entitlementState: { status: "loaded", entitlements: { planId: "teacher" } as never },
      currentPlanId: "teacher", subscription, subscriptionError: false, applications: [request], applicationsError: false,
      favourites: [], ...overrides,
    },
  };
}

/** Visible words only: markup, the Thai brand alt text and resource titles (marked lang="th") are left out. */
function visibleText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<[^>]*lang="th"[^>]*>[\s\S]*?<\/[a-z]+>/g, "")
    .replace(/<[^>]+>/g, " ");
}

beforeEach(() => { state = { status: "loading" }; });

describe("English membership page (/en/membership)", () => {
  it("states how to pay, with no prices and no card payments", () => {
    const words = JSON.stringify(SITE_EN.membership);
    expect(words).toMatch(/Thai baht/);
    expect(words).toMatch(/not accepted yet/);
    expect(words).not.toMatch(/\d{2,}|฿|baht\/|USD|\$|credit card|PayPal/i);
    expect(words).not.toMatch(THAI);
    expect(JSON.stringify(SITE_EN.memberStatus)).not.toMatch(THAI);
    expect(JSON.stringify(SITE_EN.memberHome)).not.toMatch(THAI);
  });

  it("asks a guest to log in and comes back here", () => {
    state = { status: "guest" };
    const html = renderToStaticMarkup(React.createElement(MembershipPage));
    expect(html).toContain('href="/en/login?next=%2Fen%2Fmembership"');
    expect(html).toContain('href="/en/login?mode=signup"');
    expect(html).toMatch(/<a [^>]*href="\/membership"[^>]*>Go to the membership page \(in Thai\)/);
    expect(html).toMatch(/<a [^>]*hrefLang="th"[^>]*>Go to the membership page/);
    expect(html).not.toContain("account-membership-heading");
    expect(visibleText(html)).not.toMatch(THAI);
  });

  it("shows a signed-in member their own plan and request in English", () => {
    state = ready();
    const html = renderToStaticMarkup(React.createElement(MembershipPage));
    expect(html).toContain("Membership");
    expect(html).toContain("Teacher Pro");
    expect(html).toContain("Reference KA-00000001");
    expect(html).toContain("Slip received on LINE");
    expect(html).toContain('href="/en/app"');
    // The status box does not link to the page it is on.
    expect(html).not.toContain('class="kru-btn kru-btn--soft" href="/en/membership"');
    expect(visibleText(html)).not.toMatch(THAI);
  });

  it("is not indexed, like the Thai membership page", () => {
    const source = readFileSync(join(__dirname, "../membership/layout.tsx"), "utf8");
    expect(source).toContain("index: false");
  });
});

describe("When the sign-in check fails", () => {
  it("My account shows an error, not the sign-in page", () => {
    state = { status: "authError" };
    const html = renderToStaticMarkup(React.createElement(MemberHome));
    expect(html).toContain("We couldn&#x27;t check your sign-in");
    expect(html).toContain("Try again");
    expect(visibleText(html)).not.toMatch(THAI);
  });

  it("the membership page shows the error instead of the log-in box", () => {
    state = { status: "authError" };
    const html = renderToStaticMarkup(React.createElement(MembershipPage));
    expect(html).toContain("We couldn&#x27;t check your sign-in");
    expect(html).not.toContain("See your plan");
  });
});

describe("English member home (/en/app)", () => {
  it("greets the member and keeps every tool link in English or marked (in Thai)", () => {
    state = ready({ favourites: [{ id: "00000000-0000-4000-8000-000000000001", slug: "count-to-ten", title: "เกมนับเลข", coverImageUrl: null, affordance: "web_app" } as never] });
    const html = renderToStaticMarkup(React.createElement(MemberHome));
    expect(html).toContain("Hello, Ann");
    expect(html).toContain('href="/en/resources/count-to-ten"');
    expect(html).toContain("Content in Thai");
    expect(html).toContain('href="/en/membership"');
    expect(html).toContain('href="/en/games"');
    expect(html).toContain('href="/app/live"');
    expect(html).toMatch(/<a [^>]*href="\/app\?view=account"[^>]*hrefLang="th"|<a [^>]*hrefLang="th"[^>]*href="\/app\?view=account"/);
    expect(visibleText(html)).not.toMatch(THAI);
  });

  it("explains where favourites come from when there are none", () => {
    state = ready();
    const html = renderToStaticMarkup(React.createElement(MemberHome));
    expect(html).toContain("No favourites yet");
    expect(html).toContain('href="/en/resources"');
  });

  it("is a member page: signed-in only and kept out of search", () => {
    expect(isProtectedAppPath("/en/app")).toBe(true);
    expect(isProtectedAppPath("/en/apple")).toBe(false);
    expect(isProtectedAppPath("/en/membership")).toBe(false);
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules[0] : rules).disallow;
    expect(disallow).toContain("/en/app");
  });
});

describe("Membership box in English", () => {
  const base = { currentPlanId: "free", entitlementsStatus: "loaded" as const, onRetryEntitlements: () => {}, plans: [], subscription: null, subscriptionError: false, applications: [], applicationsError: false, lang: "en" as const };

  it("has no Thai in any state and links to the English membership page", () => {
    const now = Date.parse("2099-09-25T00:00:00.000Z");
    const cases = [
      base,
      { ...base, entitlementsStatus: "loading" as const },
      { ...base, entitlementsStatus: "error" as const, currentPlanId: null },
      { ...base, currentPlanId: "teacher", subscription, applications: [request], now },
      { ...base, currentPlanId: "teacher", subscription: { ...subscription, status: "past_due" as const }, now },
      { ...base, subscriptionError: true, applicationsError: true },
      { ...base, applications: [{ ...request, status: "declined" as const }] },
    ];
    for (const props of cases) {
      const html = renderToStaticMarkup(React.createElement(MemberAccountStatus, props));
      expect(visibleText(html)).not.toMatch(THAI);
    }
    expect(renderToStaticMarkup(React.createElement(MemberAccountStatus, base))).toContain('href="/en/membership"');
    expect(renderToStaticMarkup(React.createElement(MemberAccountStatus, { ...base, showMembershipLink: false }))).not.toContain('href="/en/membership"');
    expect(renderToStaticMarkup(React.createElement(MemberAccountStatus, { ...base, currentPlanId: "teacher", subscription, now }))).toContain("2 October 2099");
    // The plans table keeps the Thai name of the free plan; English shows "Free", Thai keeps "ฟรี".
    const free = { ...base, plans: [{ id: "free", name: "ฟรี" }] };
    expect(renderToStaticMarkup(React.createElement(MemberAccountStatus, free))).toContain("<dd>Free</dd>");
    expect(renderToStaticMarkup(React.createElement(MemberAccountStatus, { ...free, lang: "th" as const }))).toContain("<dd>ฟรี</dd>");
    // A request that could not be read says so; it is never shown as "No requests yet".
    const failed = renderToStaticMarkup(React.createElement(MemberAccountStatus, { ...free, applicationsError: true }));
    expect(failed).toContain("Can&#x27;t check right now");
    expect(failed).not.toContain("No requests yet");
  });
});
