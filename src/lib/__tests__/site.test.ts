import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SHARE_IMAGE, SITE_ORIGIN, absoluteUrl } from "../site";

const root = join(__dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("site address", () => {
  it("derives every absolute URL from the one canonical origin", () => {
    expect(SITE_ORIGIN).toBe("https://kruaorry.com");
    expect(absoluteUrl("/")).toBe("https://kruaorry.com/");
    expect(absoluteUrl("/resources/sentence-train")).toBe("https://kruaorry.com/resources/sentence-train");
  });
});

describe("default share image", () => {
  it("is a file that actually ships in /public", () => {
    expect(DEFAULT_SHARE_IMAGE.url.startsWith("/")).toBe(true);
    expect(existsSync(join(root, "public", DEFAULT_SHARE_IMAGE.url))).toBe(true);
  });

  it("is the fallback for the whole site and for resources without a cover", () => {
    expect(read("src/app/layout.tsx")).toContain("images: [DEFAULT_SHARE_IMAGE]");
    expect(read("src/app/resources/[key]/page.tsx")).toContain(": [DEFAULT_SHARE_IMAGE]");
  });

  it("is the 1200×630 og-image.png with its own description, and the file really is that size", () => {
    expect(DEFAULT_SHARE_IMAGE).toEqual({
      url: "/og-image.png",
      width: 1200,
      height: 630,
      alt: "KruAorry เกมติวและสื่อการสอนพร้อมใช้ สำหรับครูไทย",
    });
    const png = readFileSync(join(root, "public", "og-image.png"));
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("shows as a large card on X/LINE everywhere (no 'summary' cards left)", () => {
    for (const path of ["src/app/layout.tsx", "src/app/page.tsx", "src/app/en/layout.tsx", "src/app/teach/[slug]/page.tsx", "src/app/resources/[key]/page.tsx", "src/app/en/resources/[key]/page.tsx"]) {
      expect(read(path), path).toContain('card: "summary_large_image"');
      expect(read(path), path).not.toMatch(/card: [^,]*"summary"/);
    }
  });
});

describe("home page share card", () => {
  it("uses the new share title for og:title and twitter:title, and keeps the search <title>", async () => {
    const { metadata } = await import("@/app/page");
    const title = "KruAorry — เกมติวและสื่อการสอนพร้อมใช้ สำหรับครูไทย";
    expect(metadata.openGraph?.title).toBe(title);
    expect(metadata.twitter?.title).toBe(title);
    expect(metadata.openGraph?.images).toEqual([DEFAULT_SHARE_IMAGE]);
    expect(metadata.title).toBeUndefined();
    expect(read("src/app/layout.tsx")).toContain('const SEARCH_TITLE = "KruAorry ครูอรรี่ — สื่อการสอน เกมการศึกษา และเทมเพลตเอกสาร";');
  });

  it("keeps the layout's share description (repeated because openGraph replaces the layout's whole)", async () => {
    const { metadata } = await import("@/app/page");
    const layoutDescription = /const description =\s*"([^"]+)"/.exec(read("src/app/layout.tsx"))?.[1];
    expect(metadata.openGraph?.description).toBe(layoutDescription);
    expect(metadata.twitter?.description).toBe(layoutDescription);
  });
});
