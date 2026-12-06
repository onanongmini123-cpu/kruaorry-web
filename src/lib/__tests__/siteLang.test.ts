import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  browserPrimaryLang,
  hasLanguageTwin,
  hrefInLang,
  navigatorPrimaryLang,
  pathInLang,
  resolveSiteLang,
  routeLangOf,
  siteLangCookie,
} from "@/lib/siteLang";

// เว็บ 2 ภาษา แบบ Kahoot (สเปก 6 ธ.ค.): แปลหน้าเดิม, จำภาษาที่เลือก, อัตโนมัติตามภาษาเบราว์เซอร์เมื่อยังไม่เลือก.
describe("which language a visitor sees", () => {
  it("the browser's main language: Thai → Thai, English or any other language → English", () => {
    expect(browserPrimaryLang("th-TH,th;q=0.9,en;q=0.8")).toBe("th");
    expect(browserPrimaryLang("th")).toBe("th");
    expect(browserPrimaryLang("en-US,en;q=0.9")).toBe("en");
    expect(browserPrimaryLang("ja-JP,ja;q=0.9")).toBe("en");
    expect(browserPrimaryLang("fr,th;q=0.5")).toBe("en");
    // The highest weight wins, not the first written.
    expect(browserPrimaryLang("en;q=0.4,th;q=0.9")).toBe("th");
    expect(browserPrimaryLang("*")).toBeNull();
    expect(browserPrimaryLang("")).toBeNull();
    expect(browserPrimaryLang(null)).toBeNull();
    expect(navigatorPrimaryLang(["th-TH", "en"])).toBe("th");
    expect(navigatorPrimaryLang(["de"])).toBe("en");
    expect(navigatorPrimaryLang([])).toBeNull();
  });

  it("a choice the visitor made always wins; the browser decides only before that; the address last", () => {
    expect(resolveSiteLang({ cookie: "th", acceptLanguage: "en-US", pathname: "/en" })).toBe("th");
    expect(resolveSiteLang({ cookie: "en", acceptLanguage: "th-TH", pathname: "/" })).toBe("en");
    expect(resolveSiteLang({ cookie: null, acceptLanguage: "en-US", pathname: "/" })).toBe("en");
    expect(resolveSiteLang({ cookie: null, acceptLanguage: "th-TH", pathname: "/en" })).toBe("th");
    // Search engines send no language: each address keeps its own language, as before.
    expect(resolveSiteLang({ cookie: null, acceptLanguage: null, pathname: "/" })).toBe("th");
    expect(resolveSiteLang({ cookie: null, acceptLanguage: null, pathname: "/en/games" })).toBe("en");
    // A cookie that is not a language is ignored.
    expect(resolveSiteLang({ cookie: "fr", acceptLanguage: "th", pathname: "/" })).toBe("th");
    expect(routeLangOf("/english")).toBe("th");
  });

  it("knows each page's twin, and leaves alone pages that have none", () => {
    expect(pathInLang("/", "en")).toBe("/en");
    expect(pathInLang("/en", "th")).toBe("/");
    expect(pathInLang("/membership", "en")).toBe("/en/membership");
    expect(pathInLang("/en/app", "th")).toBe("/app");
    expect(pathInLang("/resources/guess-province", "en")).toBe("/en/resources/guess-province");
    for (const none of ["/app/live", "/admin", "/teach/abc", "/payment", "/app/live/host", "/en/unknown"]) {
      expect(hasLanguageTwin(none), none).toBe(false);
      expect(pathInLang(none, "en"), none).toBeNull();
    }
  });

  it("moves a link to the language on screen and keeps its query and #part", () => {
    expect(hrefInLang("/membership?plan=teacher&returnTo=%2Fapp", "en")).toBe("/en/membership?plan=teacher&returnTo=%2Fapp");
    expect(hrefInLang("/en/app?view=library#top", "th")).toBe("/app?view=library#top");
    expect(hrefInLang("/login?mode=signup&next=%2Fapp", "en")).toBe("/en/login?mode=signup&next=%2Fapp");
    expect(hrefInLang("/app/live", "en")).toBe("/app/live");
    expect(hrefInLang("https://line.me/R/ti/p/@x", "en")).toBe("https://line.me/R/ti/p/@x");
    expect(hrefInLang("//evil.example/membership", "en")).toBe("//evil.example/membership");
  });

  it("remembers the choice for a year, for the whole site, readable by the page only on this site", () => {
    expect(siteLangCookie("en", true)).toBe("kru_lang=en; Path=/; Max-Age=31536000; SameSite=Lax; Secure");
    expect(siteLangCookie("th", false)).toBe("kru_lang=th; Path=/; Max-Age=31536000; SameSite=Lax");
  });
});

describe("pressing ไทย | English", () => {
  const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
  const between = (source: string, start: string, end: string) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));

  it("only remembers the choice and re-draws the page: no request, no application, no payment, no database", () => {
    const store = read("src/components/SiteLang.tsx");
    const choose = between(store, "export function chooseSiteLang", "\n}\n");
    expect(choose).toContain("document.cookie = siteLangCookie(");
    expect(choose).toContain("rememberLiveLang(lang)");
    expect(choose).toContain("setOverride(lang)");
    for (const forbidden of ["fetch(", "supabase", "router.", "location.assign", "location.replace", "location.href", "createMembershipApplication", ".rpc(", ".insert(", ".update("]) {
      expect(choose, forbidden).not.toContain(forbidden);
    }
    const buttons = read("src/components/LangSwitch.tsx");
    for (const forbidden of ["fetch(", "supabase", "router.", "location.assign", "location.replace", "location.href", "href="]) {
      expect(buttons, forbidden).not.toContain(forbidden);
    }
    // Pages that switch in place do not even load again; server pages load the same address again.
    expect(buttons.match(/if \(inPlace\) return;\n\s*setPending\(true\);\n\s*loadAgainHere\(\);/g)?.length).toBe(3);
    expect(buttons).toContain("window.location.reload();");
  });

  it("the wizard, the member area and the sign-in page switch in place and keep their state", () => {
    expect(read("src/app/membership/page.tsx")).toContain("<LangSwitch label={t.language} shortOnPhones inPlace />");
    expect(read("src/app/app/MemberArea.tsx")).toContain("shortOnPhones inPlace />");
    expect(read("src/app/login/LoginForm.tsx")).toContain('<LangButton to="en" inPlace className="kru-login-langlink">');
    expect(read("src/app/login/LoginForm.tsx")).toContain('<LangButton to="th" inPlace className="kru-login-langlink">');
    // Each page reads the language on screen (the choice made here, else its layout's).
    for (const file of ["src/app/membership/page.tsx", "src/app/app/MemberArea.tsx", "src/app/login/LoginForm.tsx"]) {
      expect(read(file), file).toMatch(/const lang = useSiteLang\(/);
    }
  });

  it("<html lang> and the page's own lang follow the language on screen (screen readers)", () => {
    const store = read("src/components/SiteLang.tsx");
    expect(store).toContain("document.documentElement.lang = lang");
    expect(store).toContain('<div lang={shown} style={{ display: "contents" }}>');
    expect(read("src/app/layout.tsx")).toContain('<LangScope lang="th" depth={0}>');
    expect(read("src/app/en/layout.tsx")).toContain('<LangScope lang="en" depth={1}>');
  });
});
