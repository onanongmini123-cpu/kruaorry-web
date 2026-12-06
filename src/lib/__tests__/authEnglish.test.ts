import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";

let params = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  useSearchParams: () => params,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));

import { authMessage, authText, EN_GENERIC_AUTH_ERROR, TRANSLATED_AUTH_MESSAGES } from "../authText";
import {
  buildSignupConfirmationRedirect,
  DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES,
  GENERIC_AUTH_MESSAGES,
  resendSignupConfirmation,
  signupConfirmationFeedback,
  signupFailureTransition,
  thaiAuthErrorMessage,
  AUTH_RATE_LIMIT_MESSAGE,
  PASSWORD_RESET_REQUEST_MESSAGE,
  SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE,
} from "../signupEmailConfirmation";
import { CHECK_EMAIL_TIPS } from "../checkEmailGuide";
import { validateAuthEntryPassword } from "../passwordPolicy";
import { validateSignupPasswordConfirmation } from "../signupConfirmation";
import ThaiLoginPage from "@/app/login/page";
import EnglishLoginPage from "@/app/en/login/page";
import EnglishResetPage from "@/app/en/reset-password/page";
import ThaiResetPage from "@/app/reset-password/page";

const THAI = /[฀-๿]+/g;
const thaiIn = (text: string) => text.match(THAI) ?? [];
const render = (page: React.ComponentType, query = "") => {
  params = new URLSearchParams(query);
  return renderToStaticMarkup(React.createElement(page));
};

describe("English sign-in wording (ใช้ได้ทั่วโลก ขั้น 5)", () => {
  it("translates every Thai message the shared sign-up code can show", () => {
    const shown = [
      ...Object.values(GENERIC_AUTH_MESSAGES),
      ...Object.values(DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES),
      AUTH_RATE_LIMIT_MESSAGE,
      SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE,
      PASSWORD_RESET_REQUEST_MESSAGE,
      signupConfirmationFeedback({ outcome: "invalid" }).message,
      signupConfirmationFeedback({ outcome: "accepted" }).message,
      signupFailureTransition(null).message,
      thaiAuthErrorMessage("signin", { status: 429 }),
      validateAuthEntryPassword("signup", "short") ?? "",
      validateSignupPasswordConfirmation("a", "b") ?? "",
      ...Object.keys(DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES).map((code) => signupFailureTransition({ code }).message),
    ];
    for (const message of shown) {
      expect(TRANSLATED_AUTH_MESSAGES, message).toContain(message);
      const english = authMessage("en", message);
      expect(english).not.toBe(EN_GENERIC_AUTH_ERROR);
      expect(thaiIn(english), english).toEqual([]);
      expect(authMessage("th", message)).toBe(message);
    }
    expect(authMessage("en", "ข้อความที่ไม่รู้จัก")).toBe(EN_GENERIC_AUTH_ERROR);
  });

  it("has no Thai in the English wording, and the Thai check-email tips are the shared ones", () => {
    const english = JSON.stringify(authText("en"), (_key, value) => (typeof value === "function" ? value(60) : value));
    expect(thaiIn(english)).toEqual(["ภาษาไทย"]);
    expect(authText("th").checkEmail.tips).toBe(CHECK_EMAIL_TIPS);
    expect(authText("th").legal).toBeNull();
  });

  it("marks only the English sign-up link, so the Thai link is exactly as before", () => {
    expect(buildSignupConfirmationRedirect("https://kruaorry.com")).toBe("https://kruaorry.com/auth/callback?next=%2F");
    expect(buildSignupConfirmationRedirect("https://kruaorry.com", "en")).toBe("https://kruaorry.com/auth/callback?next=%2F&lang=en");
    expect(buildSignupConfirmationRedirect("https://kruaorry.com/en/login", "en")).toBeNull();
  });

  it("resends the English confirmation with the English link", async () => {
    const resend = vi.fn(async () => ({ error: null }));
    await resendSignupConfirmation(resend, "a@b.co", "https://kruaorry.com", "en");
    expect(resend).toHaveBeenCalledWith({ type: "signup", email: "a@b.co", options: { emailRedirectTo: "https://kruaorry.com/auth/callback?next=%2F&lang=en" } });
    await resendSignupConfirmation(resend, "a@b.co", "https://kruaorry.com");
    expect(resend).toHaveBeenLastCalledWith({ type: "signup", email: "a@b.co", options: { emailRedirectTo: "https://kruaorry.com/auth/callback?next=%2F" } });
  });
});

describe("English pages render in English", () => {
  it("/en/login has no Thai except the link to the Thai page, and links the English terms and privacy", () => {
    for (const query of ["", "mode=signup", "error=confirmation"]) {
      const html = render(EnglishLoginPage, query);
      expect(thaiIn(html), query).toEqual(["ภาษาไทย"]);
      expect(html).toContain('href="/en/terms"');
      expect(html).toContain('href="/en/privacy"');
      // ภาษาไทย changes this form's language where it is (แบบ Kahoot, 6 ธ.ค.): a button, not a link away.
      expect(html).toMatch(/<button type="button" lang="th" class="kru-login-langlink"[^>]*>ภาษาไทย<\/button>/);
      expect(html).not.toMatch(/href="\/login/);
      // The logo goes to the English home page (เว็บ 2 ภาษา).
      expect(html).toContain('href="/en"');
    }
    expect(render(EnglishLoginPage, "mode=signup")).toContain("Create a free teacher account");
  });

  it("/login stays Thai, with no English-only links", () => {
    const html = render(ThaiLoginPage, "mode=signup");
    expect(html).toContain("สมัครสมาชิกครู");
    expect(html).not.toContain("/en/terms");
    expect(html).toContain('href="/"');
  });

  it("/en/reset-password has no Thai; /reset-password stays Thai", () => {
    for (const query of ["", "token_hash=abc&type=recovery"]) {
      expect(thaiIn(render(EnglishResetPage, query)), query).toEqual([]);
      expect(render(ThaiResetPage, query)).toContain("ตั้งรหัสผ่านใหม่");
    }
  });
});

describe("English terms and privacy", () => {
  it("are translations that point to the Thai page, with no Thai except its name", async () => {
    const { default: Terms } = await import("@/app/en/terms/page");
    const { default: Privacy } = await import("@/app/en/privacy/page");
    const terms = renderToStaticMarkup(React.createElement(Terms));
    const privacy = renderToStaticMarkup(React.createElement(Privacy));
    expect(thaiIn(terms)).toEqual(["เงื่อนไขการใช้งาน"]);
    expect(thaiIn(privacy)).toEqual(["นโยบายความเป็นส่วนตัว"]);
    // The Thai title shows the Thai page here, at the same address (a button, แบบ Kahoot 6 ธ.ค.).
    expect(terms).toMatch(/<button type="button" lang="th" class="kru-langlink"[^>]*>เงื่อนไขการใช้งาน<\/button>/);
    expect(privacy).toMatch(/<button type="button" lang="th" class="kru-langlink"[^>]*>นโยบายความเป็นส่วนตัว<\/button>/);
    expect(terms).not.toMatch(/href="\/(terms|privacy|membership)"/);
    expect(terms).toContain('href="/en/membership"');
    expect(terms).toContain("the Thai version applies");
    // The same prices as the Thai page.
    for (const price of ["299 baht", "599 baht/year", "699 baht/year", "79 baht/month"]) expect(terms).toContain(price);
    expect(privacy).toContain("kru_vid");
  });
});

describe("the English terms and privacy follow the Thai pages", () => {
  // If this fails, /terms or /privacy changed (a price, a date, a number of days): update the English
  // translation in src/app/en/terms or src/app/en/privacy to match, then send it to ครูอรรี่ to check.
  it("every number on the Thai page is on the English page (Thai years as A.D.)", async () => {
    const pairs = [
      [(await import("@/app/terms/page")).default, (await import("@/app/en/terms/page")).default],
      [(await import("@/app/privacy/page")).default, (await import("@/app/en/privacy/page")).default],
    ] as const;
    for (const [thai, english] of pairs) {
      const thaiText = renderToStaticMarkup(React.createElement(thai)).replace(/<[^>]+>/g, " ");
      const englishText = renderToStaticMarkup(React.createElement(english)).replace(/<[^>]+>/g, " ");
      for (const number of new Set(thaiText.match(/\d+/g) ?? [])) {
        const value = Number(number);
        const expected = String(value >= 2500 ? value - 543 : value);
        expect(englishText, `Thai page has ${number}`).toMatch(new RegExp(`\\b${expected}\\b`));
      }
    }
  });
});

describe("English pages lead to the English sign-in", () => {
  it("the English top bar's logo goes to the English home page, with no Thai label", async () => {
    const { PublicTopBar } = await import("@/components/PublicTopBar");
    const html = renderToStaticMarkup(React.createElement(PublicTopBar, {
      actionHref: "/app/live", actionLabel: "Make your own",
      lang: { current: "en", thHref: "/games", enHref: "/en/games", label: "Language" },
    }));
    expect(html).toContain('class="kru-topbar__brand" href="/en"');
    expect(thaiIn(html)).toEqual(["ไทย"]);
    const thai = renderToStaticMarkup(React.createElement(PublicTopBar, { actionHref: "/login", actionLabel: "เข้าสู่ระบบ" }));
    expect(thai).toContain('class="kru-topbar__brand" href="/"');
    expect(thai).toContain("มาสคอตครูอรรี่");
  });

  it("the English sign-up bar and sign-in links go to /en/login and come back to the English set", async () => {
    const { SignupBanner } = await import("@/app/games/[code]/SignupBanner");
    const { librarySigninHref, librarySignupHref } = await import("../libraryShare");
    const english = renderToStaticMarkup(React.createElement(SignupBanner, { code: "68709722488e", lang: "en" }));
    expect(english).toContain('href="/en/login?mode=signup&amp;next=%2Fen%2Fgames%2F68709722488e"');
    expect(thaiIn(english)).toEqual([]);
    const thai = renderToStaticMarkup(React.createElement(SignupBanner, { code: "68709722488e" }));
    expect(thai).toContain('href="/login?mode=signup&amp;next=%2Fgames%2F68709722488e"');
    expect(thai).toContain("สมัครฟรี");
    expect(librarySigninHref("68709722488e", "en")).toBe("/en/login?next=%2Fen%2Fgames%2F68709722488e");
    expect(librarySigninHref("68709722488e")).toBe("/login?next=%2Fgames%2F68709722488e");
    expect(librarySignupHref("68709722488e")).toBe("/login?mode=signup&next=%2Fgames%2F68709722488e");
  });
});
