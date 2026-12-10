import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// /membership open to search (ครูสั่ง 10 ธ.ค. 2569). The layout's price read is replaced so no database is used.
vi.mock("@/lib/membershipIntro", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/membershipIntro")>();
  return { ...actual, loadTeacherProPricing: vi.fn(async () => ({ yearly: 699, monthly: 79 })) };
});

import { loadTeacherProPricing, membershipDescription, parseTeacherProPricing } from "@/lib/membershipIntro";
import { MembershipIntro } from "./MembershipIntro";
import { generateMetadata } from "./layout";

const root = join(__dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("/membership as a search result", () => {
  it("is indexable, canonical and has its own title, description and share card", async () => {
    const metadata = await generateMetadata();
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe("/membership");
    expect(metadata.title).toEqual({ absolute: "สมัครสมาชิก Teacher Pro ทดลองฟรี 7 วัน | KruAorry" });
    const description = "สื่อการสอน เกมติว NT/O-NET ใบงาน และเครื่องมือครู ใช้ได้ไม่จำกัด 699 บาท/ปี หรือ 79 บาท/เดือน ทดลองฟรี 7 วัน หมดแล้วไม่ตัดเงินอัตโนมัติ";
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph?.title).toBe("สมัครสมาชิก Teacher Pro ทดลองฟรี 7 วัน | KruAorry");
    expect(metadata.openGraph?.description).toBe(description);
    expect(metadata.twitter?.description).toBe(description);
  });

  it("takes the price from the plans table and leaves it out rather than guess when it cannot be read", async () => {
    vi.mocked(loadTeacherProPricing).mockResolvedValueOnce({ yearly: 749, monthly: 89 });
    expect((await generateMetadata()).description).toContain("749 บาท/ปี หรือ 89 บาท/เดือน");
    expect(membershipDescription(null)).toBe("สื่อการสอน เกมติว NT/O-NET ใบงาน และเครื่องมือครู ใช้ได้ไม่จำกัด ทดลองฟรี 7 วัน หมดแล้วไม่ตัดเงินอัตโนมัติ");
    expect(parseTeacherProPricing({ price_amount_thb: 699, monthly_price_amount_thb: 79 })).toEqual({ yearly: 699, monthly: 79 });
    for (const bad of [null, {}, { price_amount_thb: 699 }, { price_amount_thb: "699", monthly_price_amount_thb: 79 }, { price_amount_thb: 0, monthly_price_amount_thb: 79 }]) {
      expect(parseTeacherProPricing(bad)).toBeNull();
    }
    expect(read("src/lib/membershipIntro.ts")).toContain('.select("price_amount_thb, monthly_price_amount_thb").eq("id", "teacher")');
  });

  it("only the Thai page opens: the English copy stays noindex", () => {
    expect(read("src/app/en/membership/layout.tsx")).toContain("robots: { index: false, follow: true }");
    expect(read("src/app/membership/layout.tsx")).not.toMatch(/index:\s*false/);
  });

  it("keeps the account, sign-in and back-office pages noindex", () => {
    for (const path of ["src/app/app/layout.tsx", "src/app/admin/layout.tsx", "src/app/login/layout.tsx", "src/app/en/app/layout.tsx", "src/app/en/login/layout.tsx"]) {
      expect(read(path), path).toMatch(/index:\s*false/);
    }
  });
});

describe("/membership intro (H1 + short intro, drawn on the server)", () => {
  const html = renderToStaticMarkup(React.createElement(MembershipIntro, { pricing: { yearly: 699, monthly: 79 } }));

  it("has one H1, the lead sentence, three things members get, price and trial terms", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("สมัครสมาชิก Teacher Pro — ทดลองฟรี 7 วัน");
    expect(html).toContain("Teacher Pro คือสมาชิกที่ใช้สื่อการสอน เกม ใบงาน และเครื่องมือครูของ KruAorry ได้ไม่จำกัด");
    expect(html.match(/<li>/g)).toHaveLength(3);
    expect(html).toContain("699 บาท/ปี หรือ 79 บาท/เดือน");
    expect(html).toContain("ทดลองฟรี 7 วัน ครั้งเดียวต่อบัญชี หมดแล้วไม่ตัดเงินอัตโนมัติ");
  });

  it("has no links (no Pro game links) and never mentions Founder", () => {
    expect(html).not.toContain("<a ");
    expect(html).not.toMatch(/Founder|299/);
  });

  it("drops the price line, not the intro, when the price cannot be read", () => {
    const noPrice = renderToStaticMarkup(React.createElement(MembershipIntro, { pricing: null }));
    expect(noPrice).toContain("<h1");
    expect(noPrice).not.toContain("บาท");
  });

  it("is drawn in the server-rendered loading state and above the wizard, Thai only", () => {
    const page = read("src/app/membership/page.tsx");
    expect(page).toContain('<div className="kru-membership-page" aria-busy="true">{intro && <MembershipIntro pricing={intro.pricing} />}</div>');
    expect(page).toContain("{intro && !en && <MembershipIntro pricing={intro.pricing} />}");
    // The page has no other H1 of its own.
    expect(page.match(/<h1/g)).toBeNull();
  });
});
