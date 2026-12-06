import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginLanguageHref } from "@/lib/authReturnPath";

// ปุ่มภาษาในหน้าไทย (ครูเลือก 6 ธ.ค.): /login ↔ /en/login keeps sign-up mode and where the visitor was going.
let query = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  useSearchParams: () => new URLSearchParams(query),
}));
const { LoginForm } = await import("../LoginForm");
const decode = (html: string) => html.replace(/&amp;/g, "&");
beforeEach(() => { query = ""; });

describe("the sign-in page's language link", () => {
  it("carries a safe destination to the same page in the other language", () => {
    expect(loginLanguageHref("en", "signin", null)).toBe("/en/login");
    expect(loginLanguageHref("th", "signin", "/")).toBe("/login");
    expect(loginLanguageHref("en", "signin", "/app")).toBe("/en/login?next=%2Fen%2Fapp");
    expect(loginLanguageHref("th", "signin", "/en/app")).toBe("/login?next=%2Fapp");
    expect(loginLanguageHref("en", "signin", "/resources/guess-province")).toBe("/en/login?next=%2Fen%2Fresources%2Fguess-province");
    expect(loginLanguageHref("th", "signin", "/en/resources/guess-province")).toBe("/login?next=%2Fresources%2Fguess-province");
    expect(loginLanguageHref("en", "signin", "/games/0123456789ab")).toBe("/en/login?next=%2Fen%2Fgames%2F0123456789ab");
    expect(loginLanguageHref("en", "signin", "/membership?plan=teacher")).toBe("/en/login?next=%2Fen%2Fmembership");
    expect(loginLanguageHref("th", "signin", "/en/membership")).toBe("/login?next=%2Fmembership");
    // The live quiz and the back office are the same address in both languages.
    expect(loginLanguageHref("en", "signin", "/app/live")).toBe("/en/login?next=%2Fapp%2Flive");
    expect(loginLanguageHref("th", "signin", "/admin")).toBe("/login?next=%2Fadmin");
    // Sign-up mode is kept.
    expect(loginLanguageHref("en", "signup", "/app")).toBe("/en/login?mode=signup&next=%2Fen%2Fapp");
    expect(loginLanguageHref("th", "signup", null)).toBe("/login?mode=signup");
  });

  it("never carries an address the sign-in page would not accept", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil", "/app?x=1", "/en/app?x=1", "javascript:alert(1)", "/unknown", "/en/membership?plan=teacher"]) {
      for (const lang of ["th", "en"] as const) {
        const href = loginLanguageHref(lang, "signin", bad);
        expect(href).toBe(lang === "en" ? "/en/login" : "/login");
      }
    }
  });

  it("is on both sign-in pages as a button that changes the language where it is (แบบ Kahoot, 6 ธ.ค.)", () => {
    for (const [lang, label, to] of [["en", "ภาษาไทย", "th"], ["th", "English", "en"]] as const) {
      for (const q of ["next=%2Fen%2Fapp", "mode=signup&next=%2Fresources%2Fguess-province", ""]) {
        query = q;
        const html = decode(renderToStaticMarkup(React.createElement(LoginForm, { lang })));
        // A button (no other page opens, so what was typed, sign-up mode and `next` all stay)...
        expect(html, `${lang} ${q}`).toMatch(new RegExp(`<button type="button" lang="${to}" class="kru-login-langlink"[^>]*>${label}</button>`));
        // ...and no link to the other language's sign-in page.
        expect(html, `${lang} ${q}`).not.toMatch(/href="(\/en)?\/login/);
      }
    }
  });
});

describe("member pages switch language in place", () => {
  it("/membership and the member area have ไทย | English that stays on the page", () => {
    const membership = readFileSync(join(__dirname, "../../membership/page.tsx"), "utf8");
    const app = readFileSync(join(__dirname, "../../app/MemberArea.tsx"), "utf8");
    expect(membership).toContain("<LangSwitch label={t.language} shortOnPhones inPlace />");
    expect(app).toContain('<LangSwitch label={en ? "Language" : "ภาษา"} shortOnPhones inPlace />');
    // The English addresses show the very same pages.
    expect(readFileSync(join(__dirname, "../../en/membership/page.tsx"), "utf8")).toContain('export { default } from "../../membership/page";');
    expect(readFileSync(join(__dirname, "../../en/app/page.tsx"), "utf8")).toContain('<MemberArea lang="en" />');
  });
});
