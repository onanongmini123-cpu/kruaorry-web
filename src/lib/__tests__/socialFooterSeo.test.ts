import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SocialLinks } from "@/components/SocialLinks";
import { YouTubeClickToPlay } from "@/components/YouTubeClickToPlay";
import { SOCIAL_LINKS } from "@/lib/socialLinks";
import { RESOURCE_SEO_OVERRIDES, resourceSeoOverride } from "@/lib/resourceSeoOverrides";

vi.mock("@/app/resources/data", () => ({ resolvePublicResource: vi.fn() }));
import { resolvePublicResource } from "@/app/resources/data";
import { generateMetadata } from "@/app/resources/[key]/page";

const root = join(__dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
/** Characters a search result actually draws (Thai vowel and tone marks take no width). */
const width = (text: string) => Array.from(text).filter((c) => !/\p{Mn}/u.test(c)).length;

const OFFICIAL = [
  "https://www.facebook.com/profile.php?id=100089318252854",
  "https://www.youtube.com/@kruaorry",
  "https://www.tiktok.com/@kruornly0312",
  "https://line.me/R/ti/p/@202btsbl",
];

describe("social links in the footer", () => {
  it("are exactly the four official accounts, with no tracking parameters", () => {
    expect(SOCIAL_LINKS.map((link) => link.url)).toEqual(OFFICIAL);
    for (const link of SOCIAL_LINKS) expect(link.url).not.toMatch(/utm_|fbclid|[?&]si=/);
  });

  it("open in a new tab with rel=noopener, a readable label and an icon + name, in Thai and English", () => {
    const th = renderToStaticMarkup(React.createElement(SocialLinks, { lang: "th" }));
    const en = renderToStaticMarkup(React.createElement(SocialLinks, { lang: "en" }));
    expect(th.match(/<a /g)).toHaveLength(4);
    expect(th.match(/target="_blank"/g)).toHaveLength(4);
    expect(th.match(/rel="noopener"/g)).toHaveLength(4);
    for (const url of OFFICIAL) expect(th).toContain(`href="${url}"`);
    for (const label of ["Facebook ครูอรรี่", "YouTube ครูอรรี่", "TikTok ครูอรรี่", "LINE OA ครูอรรี่"]) expect(th).toContain(`aria-label="${label}"`);
    expect(en).toContain('aria-label="KruAorry on Facebook"');
    expect(th.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(4);
    expect(th).toContain("min-height: 44px");
  });

  it("are in the home page footer (Thai and English) and the membership footer", () => {
    expect(read("src/app/landing/LandingExperience.tsx")).toMatch(/<SocialLinks lang=\{lang\} \/>\s*<\/footer>/);
    expect(read("src/app/membership/page.tsx")).toMatch(/<SocialLinks lang=\{lang\} \/>\s*<\/footer>/);
  });
});

describe("home page video thumbnails", () => {
  it("describe the video instead of an empty alt", () => {
    const th = renderToStaticMarkup(React.createElement(YouTubeClickToPlay, { videoId: "dQw4w9WgXcQ", title: "วิธีใช้เกมติว" }));
    const en = renderToStaticMarkup(React.createElement(YouTubeClickToPlay, { videoId: "dQw4w9WgXcQ", title: "How to play", lang: "en" }));
    expect(th).toContain('alt="ภาพตัวอย่างวิดีโอ วิธีใช้เกมติว"');
    expect(en).toContain('alt="Video thumbnail: How to play"');
    expect(th).not.toContain('alt=""');
  });
});

describe("search wording for pages that rank but are rarely clicked", () => {
  const entries = Object.entries(RESOURCE_SEO_OVERRIDES);

  it("covers the four pages, keyed by resource id", () => {
    expect(entries).toHaveLength(4);
    for (const [id] of entries) expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("starts with the searched words and fits a search result (title ≤ 60 with the site name, description 120–155)", () => {
    const starts: Record<string, string> = {
      "สมุดบันทึกคะแนน": "สมุดบันทึกคะแนน",
      "sentence builders": "Sentence Builders",
      "สมุดออมทรัพย์นักเรียน": "สมุดออมทรัพย์นักเรียน",
      "กำหนดการ/คำกล่าว/พิธีกร กีฬาสี": "กำหนดการกีฬาสี",
    };
    for (const [, seo] of entries) {
      expect(seo.title.startsWith(starts[seo.query]), seo.query).toBe(true);
      expect(seo.description.startsWith(starts[seo.query]), seo.query).toBe(true);
      expect(width(`${seo.title} | KruAorry`), seo.title).toBeLessThanOrEqual(60);
      expect(width(seo.description), seo.description).toBeGreaterThanOrEqual(120);
      expect(width(seo.description), seo.description).toBeLessThanOrEqual(155);
    }
    expect(RESOURCE_SEO_OVERRIDES["3539c31d-decf-4746-b23c-988470278504"].description).toMatch(/S\+V\+O.*ประธาน กริยา กรรม/);
  });

  it("says free only where the page is free, and Teacher Pro where it is a plan resource", () => {
    const free = ["2ae7d422-33d3-4232-a8e1-95814ad1950b", "0848e6bc-627d-4d52-9bc4-aab42208b243", "b0cd5ff1-147f-4eb5-adc9-a33b80cde268"];
    for (const id of free) expect(RESOURCE_SEO_OVERRIDES[id].description).toContain("ใช้ฟรีเพียงสมัครสมาชิก");
    const pro = RESOURCE_SEO_OVERRIDES["3539c31d-decf-4746-b23c-988470278504"];
    expect(pro.description).toContain("สำหรับสมาชิก Teacher Pro");
    expect(`${pro.title} ${pro.description}`).not.toMatch(/ใช้ฟรี|ฟรีทันที|Founder|299/);
  });

  it("changes only the title and description: canonical and URL stay the page's own", async () => {
    const resource = {
      id: "0848e6bc-627d-4d52-9bc4-aab42208b243", slug: "student-savings", title: "สมุดออมทรัพย์นักเรียน (Google Sheets) — บันทึกฝาก-ถอน พิมพ์สมุดบัญชีรายคน",
      meta: "", description: "เดิม", category: "ธุรการชั้นเรียน", gradeLevels: ["all"], deliveryMode: "google_template", coverImageUrl: null, accessMode: "authenticated",
    };
    vi.mocked(resolvePublicResource).mockResolvedValue({ status: "found", resource, canonicalPath: "/resources/student-savings" } as never);
    const metadata = await generateMetadata({ params: Promise.resolve({ key: "student-savings" }) });
    const seo = resourceSeoOverride(resource.id)!;
    expect(metadata.title).toBe(seo.title);
    expect(metadata.description).toBe(seo.description);
    expect(metadata.alternates?.canonical).toBe("/resources/student-savings");
    expect(metadata.openGraph?.title).toBe(seo.title);
    expect(metadata.openGraph?.url).toBe("/resources/student-savings");

    vi.mocked(resolvePublicResource).mockResolvedValue({ status: "found", resource: { ...resource, id: "00000000-0000-4000-8000-000000000001" }, canonicalPath: "/resources/other" } as never);
    const other = await generateMetadata({ params: Promise.resolve({ key: "other" }) });
    expect(other.description).toBe("เดิม");
  });
});
