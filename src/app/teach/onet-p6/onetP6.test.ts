import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { LibraryCard } from "@/lib/liveQuizLibrary";

vi.mock("./data", () => ({ loadOnetP6Sets: vi.fn() }));
vi.mock("@/lib/membershipIntro", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/membershipIntro")>()),
  loadTeacherProPricing: vi.fn(async () => ({ yearly: 699, monthly: 79 })),
}));
vi.mock("@/components/PublicTopBar", () => ({ PublicTopBar: () => null }));

import { loadOnetP6Sets } from "./data";
import OnetP6Page, { metadata } from "./page";
import { ONET_P6, ONET_P6_PLAN_SLUG, daysUntilOnetExam, groupOnetSets, isOnetP6Set, onetP6Copy, onetP6Faq, onetTopicName } from "@/lib/onetP6";

const root = join(__dirname, "..", "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function card(code: string, title: string, subject: LibraryCard["subject"], grade: LibraryCard["grade"] = "p6", questionCount = 10): LibraryCard {
  return { code, title, subject, grade, questionCount, creatorName: "KruAorry", cover: "", plays: 0, likes: 0, weekPlays: 0, publishedAt: "2026-12-06T07:14:16Z" };
}
const SETS = [
  card("d5dfc28ada0d", "ติว O-NET ป.6 คณิต: การอ่านกราฟเส้น", "math"),
  card("eb4724f6bdef", "ติว O-NET ป.6 คณิต: การอ่านแผนภูมิรูปวงกลม", "math"),
  card("0455b8289141", "ติว O-NET ป.6 ไทย: การอ่านจับใจความและสรุปความ", "thai"),
  card("0fbf252d5435", "ติว O-NET ป.6 วิทย์: ส่วนต่าง ๆ ของพืชดอกและหน้าที่", "science"),
  card("57e6fe7ec894", "ติว O-NET ป.6 อังกฤษ: การให้ข้อมูลเกี่ยวกับตนเอง", "english"),
  card("4eda6f3ed8e4", "Signs and Symbols (ป้ายและสัญลักษณ์) O-NET ป.6", "english", "p6", 20),
  card("aaaaaaaaaaaa", "ติว O-NET ป.6 สังคม: ภูมิศาสตร์", "social"),
  card("bbbbbbbbbbbb", "ติว O-NET ม.3 คณิต: สมการ", "math", "m3"),
  card("cccccccccccc", "ทบทวนเศษส่วน ป.6", "math"),
];

describe("O-NET ป.6 helpers", () => {
  it("keeps only grade ป.6 sets with O-NET in the title", () => {
    expect(SETS.filter(isOnetP6Set).map((set) => set.code)).not.toContain("bbbbbbbbbbbb");
    expect(SETS.filter(isOnetP6Set).map((set) => set.code)).not.toContain("cccccccccccc");
  });

  it("drops the 'ติว O-NET ป.6 วิชา:' prefix and keeps other titles whole", () => {
    expect(onetTopicName("ติว O-NET ป.6 คณิต: การอ่านกราฟเส้น")).toBe("การอ่านกราฟเส้น");
    expect(onetTopicName("ติว O-NET ป.6 วิทย์: วิทยาการคำนวณ: เหตุผลเชิงตรรกะ")).toBe("วิทยาการคำนวณ: เหตุผลเชิงตรรกะ");
    expect(onetTopicName("Signs and Symbols (ป้ายและสัญลักษณ์) O-NET ป.6")).toBe("Signs and Symbols (ป้ายและสัญลักษณ์) O-NET ป.6");
  });

  it("groups into the four exam subjects in exam order and leaves other subjects out", () => {
    const groups = groupOnetSets(SETS);
    expect(groups.map((group) => group.id)).toEqual(["math", "thai", "science", "english"]);
    expect(groups.map((group) => group.topics.length)).toEqual([2, 1, 1, 2]);
    expect(groups.flatMap((group) => group.topics.map((topic) => topic.code))).not.toContain("aaaaaaaaaaaa");
    expect(groups[3].topics.find((topic) => topic.code === "4eda6f3ed8e4")?.questionCount).toBe(20);
  });

  it("counts whole Thai days to the exam and hides on and after exam day", () => {
    expect(daysUntilOnetExam(new Date("2026-12-10T05:00:00Z"))).toBe(51);
    expect(daysUntilOnetExam(new Date("2027-01-28T17:30:00Z"))).toBe(1); // 29 ม.ค. 00:30 in Bangkok
    expect(daysUntilOnetExam(new Date("2027-01-29T17:00:00Z"))).toBeNull(); // exam day in Bangkok
    expect(daysUntilOnetExam(new Date("2027-03-01T00:00:00Z"))).toBeNull();
  });

  it("keeps every date in one config", () => {
    expect(ONET_P6.examDate).toBe("2027-01-30");
    expect(ONET_P6.schedule.map((row) => row.subject)).toEqual(["คณิตศาสตร์", "ภาษาไทย", "วิทยาศาสตร์", "ภาษาอังกฤษ"]);
    expect(ONET_P6.seatAnnouncementLabel).toBe("8 ม.ค. 2570");
    expect(ONET_P6.resultsLabel).toBe("11 มี.ค. 2570");
  });

  it("answers the FAQ with the same facts as the page; the plan question only when the plan is up", () => {
    const withPlan = onetP6Faq(true);
    expect(withPlan.map((entry) => entry.question)).toEqual(["สอบ O-NET ป.6 วันไหน", "ประกาศผล O-NET ป.6 วันไหน", "เกมติว O-NET ป.6 ใช้ฟรีไหม", "นักเรียนเล่นบนมือถือได้ไหม", "ตารางติว 30 วันโหลดยังไง"]);
    expect(withPlan[0].answer).toContain("เสาร์ 30 ม.ค. 2570");
    expect(withPlan[1].answer).toContain("11 มี.ค. 2570");
    expect(withPlan[2].answer).toContain("ฟรี ไม่ต้องสมัคร");
    expect(withPlan[2].answer).toContain("Teacher Pro");
    expect(withPlan[4].answer).toContain("แยกรายวิชา วิชาละ 1 หน้า ทุกช่องมีรหัสเกมติว + ตารางจดคะแนนห้อง");
    expect(onetP6Faq(false)).toHaveLength(4);
  });
});

describe("/teach/onet-p6 page", () => {
  it("uses the wording asked for now that the plan slug is set", () => {
    expect(ONET_P6_PLAN_SLUG).toBe("onet-p6-30-day-plan");
    expect(metadata.title).toEqual({ absolute: "ติว O-NET ป.6 ฟรี เกมติว 4 วิชา + ตารางติว 30 วัน | KruAorry" });
    expect(metadata.description).toBe("ติว O-NET ป.6 ปีการศึกษา 2569 (สอบ 30 ม.ค. 2570) เกมติวฟรีคณิต ไทย วิทย์ อังกฤษ เล่นบนจอหรือมือถือนักเรียน พร้อมตารางติว 30 วันก่อนสอบแบบพิมพ์ได้");
    expect(metadata.alternates?.canonical).toBe("/teach/onet-p6");
    expect(onetP6Copy(true).h1).toBe("ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + ตารางติว 30 วันก่อนสอบ");
  });

  it("keeps the temporary wording (no 30-day plan) for when the slug is empty", () => {
    expect(onetP6Copy(false)).toEqual({
      title: "ติว O-NET ป.6 ฟรี เกมติว 4 วิชา + วันสอบ 2570 | KruAorry",
      description: "ติว O-NET ป.6 ปีการศึกษา 2569 (สอบ 30 ม.ค. 2570) เกมติวฟรีคณิต ไทย วิทย์ อังกฤษ เล่นบนจอหรือมือถือนักเรียน พร้อมตารางเวลาสอบและวันประกาศผล",
      h1: "ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + วันสอบ O-NET ป.6",
    });
    for (const text of Object.values(onetP6Copy(false))) expect(text).not.toContain("ตารางติว 30 วัน");
  });

  it("draws one H1, the game list, valid JSON-LD and no Pro game links on the server", async () => {
    vi.mocked(loadOnetP6Sets).mockResolvedValue(SETS.filter(isOnetP6Set));
    const html = renderToStaticMarkup(await OnetP6Page());
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("<h1>ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + ตารางติว 30 วันก่อนสอบ</h1>");
    for (const code of ["d5dfc28ada0d", "0455b8289141", "0fbf252d5435", "57e6fe7ec894", "4eda6f3ed8e4"]) expect(html).toContain(`href="/games/${code}"`);
    expect(html).toContain("การอ่านกราฟเส้น");
    expect(html).not.toContain("ติว O-NET ป.6 คณิต:");
    const types = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1])["@type"]);
    expect(types).toEqual(["LearningResource", "BreadcrumbList", "FAQPage"]);
    // Only free sets and resource pages are linked, never a Pro game itself.
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    for (const href of links) expect(href, href).toMatch(/^(\/games\/[0-9a-f]{12}|\/games\?grade=p6|\/resources\/[a-z0-9-]+|\/membership|\/|#[a-z-]+|https:\/\/www\.niets\.or\.th)$/);
    expect(html).toContain('href="/resources/onet-tiw-r7k2"');
    expect(html).toContain('href="/resources/word-city-onet-p6-3cdg"');
    expect(html).toContain("699 บาท/ปี หรือ 79 บาท/เดือน");
    expect(html).toContain("ไม่ตัดเงินอัตโนมัติ");
  });

  it("shows the 30-day plan section with the file's contents and a link to its resource page", async () => {
    vi.mocked(loadOnetP6Sets).mockResolvedValue([]);
    const html = renderToStaticMarkup(await OnetP6Page());
    expect(html).toContain('id="plan"');
    expect(html).toContain("แยกรายวิชา วิชาละ 1 หน้า ทุกช่องมีรหัสเกมติว + ตารางจดคะแนนห้อง");
    expect(html).toContain('href="/resources/onet-p6-30-day-plan"');
    expect(html).toContain("ตารางติว 30 วันโหลดยังไง");
    expect(html).not.toContain("วันละ 1 หัวข้อ");
  });

  it("says so instead of showing an empty list when the library cannot be read", async () => {
    vi.mocked(loadOnetP6Sets).mockResolvedValue(null);
    expect(renderToStaticMarkup(await OnetP6Page())).toContain("ยังโหลดรายการเกมไม่ได้");
  });

  it("is linked from O-NET ป.6 sets, the two O-NET resource pages and the /games ป.6 filter", () => {
    expect(read("src/app/games/[code]/LibrarySet.tsx")).toContain("← ดูเกมติว O-NET ป.6 ทั้งหมด");
    expect(read("src/app/games/[code]/LibrarySet.tsx")).toContain('lang === "th" && isOnetP6Set(set)');
    expect(read("src/app/resources/ResourceDetail.tsx")).toContain("ONET_P6_MORE_RESOURCES.some((resource) => resource.slug === item.slug)");
    expect(read("src/app/games/LibraryHome.tsx")).toContain('params.grade === "p6"');
  });
});
