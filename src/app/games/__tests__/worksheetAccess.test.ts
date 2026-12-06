import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibrarySet } from "@/lib/liveQuizLibrary";
import { canOpenLibraryWorksheet, worksheetAccessFor, type WorksheetAccess } from "@/lib/libraryWorksheetAccess";

// ใบงานของ "เกมจากเพื่อนครู" เฉพาะ Teacher Pro, Founder, ผู้ทดลองที่ยังมีสิทธิ์ และผู้ดูแลเว็บ (ครูกำหนด 6 ธ.ค.).

const state = vi.hoisted(() => ({ access: "guest" as string }));

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => "/games/0123456789ab/print",
  useSearchParams: () => new URLSearchParams(),
}));

const SET: LibrarySet = {
  code: "0123456789ab",
  title: "สัตว์รอบตัว",
  subject: "english",
  grade: "p3",
  questionCount: 2,
  creatorName: "ครูเอ",
  cover: "🐘",
  plays: 1,
  likes: 0,
  weekPlays: 0,
  publishedAt: "2026-12-01T00:00:00Z",
  questions: [
    { text: "QUESTION_ONE_SECRET", choices: ["cat", "ANSWER_SECRET_DOG"], answer: 1, seconds: 20 },
    { text: "QUESTION_TWO_SECRET", choices: ["red", "blue"], answer: 0, seconds: 20 },
  ],
  liked: false,
  canCopy: false,
  isMine: false,
};

vi.mock("@/app/games/data", () => ({
  loadLibrarySet: async (code: string) => (code === SET.code ? { state: "ok", value: SET } : { state: "missing" }),
  loadWorksheetAccess: async () => state.access,
}));

const decode = (html: string) => html.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"");

async function page(lang: "th" | "en", answers: boolean) {
  const { LibraryPrint } = await import("@/app/games/[code]/print/LibraryPrint");
  return decode(renderToStaticMarkup(await LibraryPrint({ code: SET.code, lang, answers })));
}

describe("who may open a worksheet", () => {
  const who = (planId: string | null, role: "member" | "admin" | "owner" | null = "member", authenticated = true) => ({ authenticated, role, planId });

  it("Teacher Pro, Founder, a running trial and site staff; nobody else", () => {
    expect(canOpenLibraryWorksheet(who("teacher"))).toBe(true);
    expect(canOpenLibraryWorksheet(who("founder"))).toBe(true);
    // A running trial is a `teacher` subscription until its end date; after that the plan is `free`.
    expect(worksheetAccessFor(who("teacher"))).toBe("allowed");
    expect(worksheetAccessFor(who("free"))).toBe("member");
    // ครูเลือก: older plans do not get worksheets.
    for (const older of ["plus", "lifetime", "teacher_pro"]) expect(canOpenLibraryWorksheet(who(older)), older).toBe(false);
    expect(canOpenLibraryWorksheet(who("free", "admin"))).toBe(true);
    expect(canOpenLibraryWorksheet(who("free", "owner"))).toBe(true);
    expect(worksheetAccessFor(who(null, null, false))).toBe("guest");
    // Signed out never counts, whatever plan or role is claimed.
    expect(canOpenLibraryWorksheet(who("teacher", "owner", false))).toBe(false);
  });
});

describe("the worksheet page decides on the server", () => {
  beforeEach(() => { state.access = "guest"; });

  it("gives the worksheet (and the answer key with ?answers=1) to members with the plan", async () => {
    state.access = "allowed";
    for (const lang of ["th", "en"] as const) {
      const html = await page(lang, true);
      expect(html).toContain("QUESTION_ONE_SECRET");
      expect(html).toContain("ANSWER_SECRET_DOG");
      expect(html).not.toContain("kru-fg-lock");
    }
  });

  it("shows only the Teacher Pro notice to everyone else: no questions, no answers, direct link or ?answers=1", async () => {
    const cases: Record<Exclude<WorksheetAccess, "allowed">, { th: string[]; en: string[]; notTh: string[] }> = {
      guest: { th: ["เข้าสู่ระบบ", "ดูแพ็ก Teacher Pro"], en: ["Log in", "See Teacher Pro"], notTh: ["ลองอีกครั้ง"] },
      member: { th: ["ดูแพ็ก Teacher Pro"], en: ["See Teacher Pro"], notTh: ["เข้าสู่ระบบ</a>", "ลองอีกครั้ง"] },
      unknown: { th: ["ลองอีกครั้ง", "ยังตรวจสอบสิทธิ์ของบัญชีไม่ได้"], en: ["Try again"], notTh: ["ดูแพ็ก Teacher Pro"] },
    };
    for (const [access, want] of Object.entries(cases)) {
      state.access = access;
      for (const answers of [false, true]) {
        const th = await page("th", answers);
        const en = await page("en", answers);
        for (const html of [th, en]) {
          expect(html, access).not.toContain("QUESTION_ONE_SECRET");
          expect(html, access).not.toContain("QUESTION_TWO_SECRET");
          expect(html, access).not.toContain("ANSWER_SECRET_DOG");
          expect(html, access).not.toContain("window.print");
          expect(html, access).toContain("สัตว์รอบตัว");
        }
        expect(th).toContain("ใบงานสำหรับ Teacher Pro");
        expect(th).toContain("เล่นเกมนี้บนจอได้ฟรีเหมือนเดิม");
        expect(en).toContain("Worksheets are for Teacher Pro");
        for (const text of want.th) expect(th, `${access} ${text}`).toContain(text);
        for (const text of want.en) expect(en, `${access} ${text}`).toContain(text);
        for (const text of want.notTh) expect(th, `${access} not ${text}`).not.toContain(text);
        // Only links: the plan page with Teacher Pro picked and the way back; never a payment step.
        if (access !== "unknown") {
          expect(th).toContain('href="/membership?plan=teacher&returnTo=%2Fgames%2F0123456789ab"');
          expect(en).toContain('href="/en/membership?plan=teacher&returnTo=%2Fen%2Fgames%2F0123456789ab"');
        }
        expect(th).not.toMatch(/payment|checkout|promptpay/i);
        expect(th).toContain('href="/games/0123456789ab"');
        expect(en).toContain('href="/en/games/0123456789ab"');
      }
    }
    state.access = "guest";
    expect(await page("th", false)).toContain('href="/login?next=%2Fgames%2F0123456789ab"');
    expect(await page("en", false)).toContain('href="/en/login?next=%2Fen%2Fgames%2F0123456789ab"');
  });

  it("an unknown set is still 'not found' for everyone", async () => {
    const { LibraryPrint } = await import("@/app/games/[code]/print/LibraryPrint");
    await expect(LibraryPrint({ code: "ffffffffffff", lang: "th", answers: false })).rejects.toThrow("notFound");
  });

  it("both worksheet addresses go through this check, and the set page's button follows it", () => {
    const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
    for (const file of ["src/app/games/[code]/print/page.tsx", "src/app/en/games/[code]/print/page.tsx"]) {
      const source = read(file);
      expect(source, file).toMatch(/<LibraryPrint code=\{code\} lang="(th|en)" answers=\{query\.answers === "1"\} \/>/);
      expect(source, file).toContain('export const dynamic = "force-dynamic"');
    }
    const print = read("src/app/games/[code]/print/LibraryPrint.tsx");
    expect(print.indexOf('if (access !== "allowed")')).toBeLessThan(print.indexOf("<QuizPrintView"));
    const set = read("src/app/games/[code]/LibrarySet.tsx");
    expect(set).toContain("loadWorksheetAccess()");
    expect(set).toContain("worksheet={worksheet}");
  });
});

describe("the print button on a set page", () => {
  it("opens the worksheet with the plan; otherwise stays a button that shows the notice", async () => {
    const { LibraryActions } = await import("@/app/games/[code]/LibraryActions");
    const render = (worksheet: WorksheetAccess, lang: "th" | "en" = "th") => decode(renderToStaticMarkup(React.createElement(LibraryActions, {
      code: SET.code, title: SET.title, cover: SET.cover, liked: false, likes: 0, authenticated: worksheet !== "guest", copy: null, worksheet, lang,
    })));
    expect(render("allowed")).toContain('href="/games/0123456789ab/print"');
    expect(render("allowed", "en")).toContain('href="/en/games/0123456789ab/print"');
    for (const worksheet of ["guest", "member", "unknown"] as const) {
      const html = render(worksheet);
      expect(html, worksheet).not.toContain("/print\"");
      expect(html, worksheet).toMatch(/<button type="button" class="kru-btn kru-btn--secondary" aria-expanded="false" aria-controls="kru-fg-print-note"><svg[^>]*>[\s\S]*?<\/svg> พิมพ์ใบงาน<\/button>/);
    }
  });
});
