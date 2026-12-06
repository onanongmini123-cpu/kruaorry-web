import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// ไทย | English changes the language where the page is (router.refresh only; no link to another page).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => "/en/games/abc",
  useSearchParams: () => new URLSearchParams(),
}));
import { gradeLabel, LIBRARY_GRADES, listLibrary, type LibraryCard } from "../liveQuizLibrary";
import { hasThai, libraryText, offersEnglish, setHasThai } from "../libraryText";
import { langPrefix, libraryHomePath, libraryPath, libraryShareText, libraryShareUrl, pathInLang, sharedSetPath } from "../libraryShare";
import { libraryHref } from "@/app/games/libraryParams";
import { LibraryCardView } from "@/app/games/LibraryCardView";
import { TeachPlay } from "@/app/teach/[slug]/TeachPlay";
import { PublicTopBar } from "@/components/PublicTopBar";
import { LangScope } from "@/components/SiteLang";

// "เกมจากเพื่อนครู" in Thai and English (ครูเลือก 5 ธ.ค.: ใช้ได้ทั่วโลก ไทย + อังกฤษ, ลิงก์ /en, Grade 1–12).

const THAI = /[฀-๿]/;

/** Every text of a wording table, with sample values for the ones that take a value. */
function texts(table: Record<string, unknown>): string[] {
  return Object.entries(table).flatMap(([key, value]) => {
    if (typeof value === "string") return [value];
    if (typeof value === "function") {
      const fn = value as (...args: unknown[]) => string;
      return [fn("Animals", "English", "Grade 1"), fn(1, "English", "Grade 1"), fn(12, 3)].map((text) => `${key}: ${String(text)}`);
    }
    if (value && typeof value === "object") return texts(value as Record<string, unknown>);
    return [];
  });
}

describe("library wording", () => {
  it("has an English line for every Thai line, with no Thai left in it", () => {
    const th = libraryText("th");
    const en = libraryText("en");
    expect(Object.keys(en).sort()).toEqual(Object.keys(th).sort());
    for (const text of texts(en as unknown as Record<string, unknown>)) expect(THAI.test(text), text).toBe(false);
  });

  it("keeps the Thai pages' wording", () => {
    const th = libraryText("th");
    expect(th.libraryName).toBe("เกมจากเพื่อนครู");
    expect(th.metaTitle).toBe("เกมจากเพื่อนครู — เลือกเกม แล้วกดเล่นได้เลย");
    expect(th.resultsFor("สัตว์")).toBe('ผลค้นหา "สัตว์"');
    expect(th.moreQuestions(7)).toBe("…และอีก 7 ข้อ");
    expect(th.reportReasons.wrong_answer).toBe("มีข้อที่เฉลยผิด");
  });

  it("counts in English", () => {
    const en = libraryText("en");
    expect(en.questionCount(1)).toBe("1 question");
    expect(en.questionCount(10)).toBe("10 questions");
    expect(en.played("1")).toBe("played 1 time");
    expect(en.played("1.2k")).toBe("played 1.2k times");
    expect(en.setCount(30)).toBe("30 sets");
  });

  it("tells sets written in Thai apart", () => {
    expect(hasThai("Animals")).toBe(false);
    expect(hasThai("สัตว์น่ารัก (Animals)")).toBe(true);
    const english = { title: "Animals", questions: [{ text: "What animal is this?", choices: ["dog", "cat"] }] };
    expect(setHasThai(english)).toBe(false);
    expect(setHasThai({ ...english, questions: [{ text: "ตัวนี้คืออะไร?", choices: ["dog", "cat"] }] })).toBe(true);
    expect(setHasThai({ ...english, questions: [{ text: "What is this?", choices: ["หมา", "cat"] }] })).toBe(true);
  });
});

describe("offer of the English page on a Thai page", () => {
  it("is for visitors from abroad only", () => {
    expect(offersEnglish(["en-US", "en"], "Europe/London")).toBe(true);
    expect(offersEnglish(["vi-VN"], "Asia/Ho_Chi_Minh")).toBe(true);
  });

  it("is not shown to Thai teachers whose browser runs in English", () => {
    expect(offersEnglish(["en-US", "en", "th"], "Asia/Bangkok")).toBe(false);
    expect(offersEnglish(["en-US", "en"], "Asia/Bangkok")).toBe(false);
    expect(offersEnglish(["en-GB", "th-TH"], "Europe/London")).toBe(false);
    expect(offersEnglish([], "Europe/London")).toBe(false);
  });
});

describe("grades", () => {
  it("uses Grade 1–12 in English: ป.1 = Grade 1, ม.1 = Grade 7", () => {
    expect(gradeLabel("k", "en")).toBe("Kindergarten");
    expect(gradeLabel("p1", "en")).toBe("Grade 1");
    expect(gradeLabel("p6", "en")).toBe("Grade 6");
    expect(gradeLabel("m1", "en")).toBe("Grade 7");
    expect(gradeLabel("m6", "en")).toBe("Grade 12");
    expect(LIBRARY_GRADES.map((grade) => gradeLabel(grade, "en"))).toEqual(["Kindergarten", ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)]);
  });

  it("keeps ป. / ม. in Thai", () => {
    expect(LIBRARY_GRADES.map((grade) => gradeLabel(grade))).toEqual(["อนุบาล", "ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6", "ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"]);
  });
});

describe("English addresses under /en", () => {
  it("builds both languages' paths", () => {
    expect(langPrefix("th")).toBe("");
    expect(langPrefix("en")).toBe("/en");
    expect(libraryHomePath("th")).toBe("/games");
    expect(libraryHomePath("en")).toBe("/en/games");
    expect(libraryPath("abc123")).toBe("/games/abc123");
    expect(libraryPath("abc123", "en")).toBe("/en/games/abc123");
    expect(sharedSetPath("abc123")).toBe("/s/abc123");
    expect(sharedSetPath("abc123", "en")).toBe("/en/s/abc123");
    expect(libraryShareUrl("https://kruaorry.com/", "abc", "en")).toBe("https://kruaorry.com/en/games/abc");
  });

  it("keeps the filters when it builds a library link", () => {
    expect(libraryHref({ subject: "math", grade: "p3", page: 2 }, "en")).toBe("/en/games?subject=math&grade=p3&page=2");
    expect(libraryHref({ subject: "math" })).toBe("/games?subject=math");
    expect(libraryHref({}, "en")).toBe("/en/games");
  });

  it("switches the same page between the languages and leaves other pages alone", () => {
    expect(pathInLang("/games", "en")).toBe("/en/games");
    expect(pathInLang("/games?subject=math", "en")).toBe("/en/games?subject=math");
    expect(pathInLang("/en/games/abc", "th")).toBe("/games/abc");
    expect(pathInLang("/s/abc/print", "en")).toBe("/en/s/abc/print");
    expect(pathInLang("/en/games/abc", "en")).toBe("/en/games/abc");
    expect(pathInLang("/resources", "en")).toBe("/resources");
    expect(pathInLang("/gamesx", "en")).toBe("/gamesx");
  });

  it("writes the share line in the page's language", () => {
    expect(libraryShareText(" Animals ", "en")).toBe('"Animals" — a free game to play on the board, no sign-up');
    expect(THAI.test(libraryShareText("Animals", "en"))).toBe(false);
  });
});

const card: LibraryCard = {
  code: "abc123",
  title: "Cute Animals",
  subject: "english",
  grade: "p3",
  questionCount: 10,
  creatorName: "KruAorry",
  cover: "🐶",
  preview: { text: "What animal is this?", choices: ["dog", "cat", "bird", "fish"], pic: "🐶" },
  plays: 3,
  likes: 1,
  weekPlays: 1,
  publishedAt: "2026-12-01T00:00:00Z",
};

describe("library cards", () => {
  it("draw in English on the English page", () => {
    const html = renderToStaticMarkup(React.createElement(LibraryCardView, { card, lang: "en" }));
    expect(html).toContain('href="/en/games/abc123"');
    expect(html).toContain("Grade 3");
    expect(html).toContain("10 questions");
    expect(html).toContain("<b>A</b>");
    expect(html).not.toContain("In Thai");
    expect(THAI.test(html)).toBe(false);
  });

  it("say when a set is written in Thai", () => {
    const thai = { ...card, title: "สัตว์น่ารัก (Animals)" };
    expect(renderToStaticMarkup(React.createElement(LibraryCardView, { card: thai, lang: "en" }))).toContain("In Thai");
  });

  it("stay as before on the Thai page", () => {
    const html = renderToStaticMarkup(React.createElement(LibraryCardView, { card }));
    expect(html).toContain('href="/games/abc123"');
    expect(html).toContain("ป.3");
    expect(html).toContain("อังกฤษ");
    expect(html).toContain("<b>ก</b>");
    expect(html).not.toContain("In Thai");
  });
});

describe("ไทย | English switch", () => {
  it("offers both languages as buttons on the same page and marks the current one", () => {
    const bar = React.createElement(PublicTopBar, {
      actionHref: "/app/live",
      actionLabel: "Make your own",
      lang: { current: "en", thHref: "/games/abc", enHref: "/en/games/abc", label: "Language" },
    });
    const html = renderToStaticMarkup(React.createElement(LangScope as React.ComponentType<{ lang: "en"; depth: number }>, { lang: "en", depth: 1 }, bar));
    // Buttons, not links to the other language's page (แปลหน้าเดิม แบบ Kahoot, 6 ธ.ค.).
    expect(html).not.toContain('href="/games/abc"');
    expect(html).toMatch(/<button type="button" lang="th" aria-pressed="false"[^>]*><span class="kru-langswitch__full">ไทย</);
    expect(html).toMatch(/<button type="button" lang="en" aria-pressed="true" class="is-on"[^>]*><span class="kru-langswitch__full">English<\/span><span class="kru-langswitch__short"[^>]*>EN</);
    expect(html).toContain('aria-label="Language"');
  });

  it("is not shown on pages that do not ask for it", () => {
    const html = renderToStaticMarkup(React.createElement(PublicTopBar, { actionHref: "/login", actionLabel: "เข้าสู่ระบบ" }));
    expect(html).not.toContain("kru-langswitch");
  });
});

describe("play on the board", () => {
  const questionSets = [{ id: "library", label: "Cute Animals", saveTitle: "Cute Animals", questions: [{ text: "What animal is this?", choices: ["dog", "cat"], answer: 0, seconds: 20 }], bestFor: ["boxes" as const] }];

  it("names the games in English on the English page", () => {
    const html = renderToStaticMarkup(React.createElement(TeachPlay, { slug: "library-abc", authenticated: false, questionSets, save: null, live: { href: "/app/live?live=abc" }, lang: "en" }));
    for (const name of ["Live quiz", "Mystery boxes", "Spin the wheel", "Flashcards", "Matching", "Good fit", "Question 1: "]) expect(html).toContain(name);
    expect(THAI.test(html)).toBe(false);
  });

  it("keeps the Thai names by default", () => {
    const html = renderToStaticMarkup(React.createElement(TeachPlay, { slug: "library-abc", authenticated: false, questionSets, save: null, live: { href: "/app/live?live=abc" } }));
    for (const name of ["แข่งสด", "กล่องปริศนา", "วงล้อสุ่มคำถาม", "บัตรคำพลิก", "จับคู่", "เหมาะกับชุดนี้", "ตัวอย่างข้อ 1: "]) expect(html).toContain(name);
  });
});

describe("library list language (084)", () => {
  async function argsOf(query: Parameters<typeof listLibrary>[1]) {
    let sent: Record<string, unknown> | undefined;
    const fake = { rpc: async (_name: string, args: Record<string, unknown>) => { sent = args; return { data: [], error: null }; } };
    await listLibrary(fake as unknown as Parameters<typeof listLibrary>[0], query);
    return sent ?? {};
  }

  it("asks for English sets on the English page", async () => {
    expect((await argsOf({ sort: "new", lang: "en" })).p_lang).toBe("en");
  });

  it("makes the Thai page's call exactly as before 084 (no p_lang at all)", async () => {
    expect("p_lang" in (await argsOf({ sort: "new" }))).toBe(false);
    expect("p_lang" in (await argsOf({ sort: "week", lang: null }))).toBe(false);
  });
});

describe("library list before 084 is in the database", () => {
  it("falls back to every set when the database has no p_lang yet", async () => {
    const calls: Record<string, unknown>[] = [];
    const fake = {
      rpc: async (_name: string, args: Record<string, unknown>) => {
        calls.push(args);
        if ("p_lang" in args) return { data: null, error: { code: "PGRST202", message: "not found" } };
        return { data: [], error: null };
      },
    };
    const result = await listLibrary(fake as unknown as Parameters<typeof listLibrary>[0], { sort: "new", lang: "en" });
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect("p_lang" in calls[1]).toBe(false);
  });

  it("does not retry other errors", async () => {
    let n = 0;
    const fake = { rpc: async () => { n += 1; return { data: null, error: { code: "42501", message: "denied" } }; } };
    const result = await listLibrary(fake as unknown as Parameters<typeof listLibrary>[0], { sort: "new", lang: "en" });
    expect(result.ok).toBe(false);
    expect(n).toBe(1);
  });
});

describe("strict language list (the sitemap)", () => {
  it("does not fall back to every set when the database has no p_lang", async () => {
    let n = 0;
    const fake = { rpc: async () => { n += 1; return { data: null, error: { code: "PGRST202", message: "not found" } }; } };
    const result = await listLibrary(fake as unknown as Parameters<typeof listLibrary>[0], { sort: "new", lang: "en", strictLang: true });
    expect(result.ok).toBe(false);
    expect(n).toBe(1);
  });
});
