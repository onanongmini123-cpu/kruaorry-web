import { describe, expect, it, vi } from "vitest";
import type { PublicResource } from "./resources/catalog";

vi.mock("./resources/data", () => ({ loadPublicResources: vi.fn() }));
vi.mock("./games/data", () => ({ loadLibrarySitemap: vi.fn(async () => null) }));

import { loadPublicResources } from "./resources/data";
import { loadLibrarySitemap } from "./games/data";
import sitemap, * as sitemapModule from "./sitemap";

const UUID = "4cf231ef-9488-4239-b633-96393c251a72";

function resource(id: string, slug: string | null, accessMode: PublicResource["accessMode"] = "public"): PublicResource {
  return {
    id, slug, title: id, meta: "", description: "", category: "", gradeLevels: [], deliveryMode: "web_app",
    coverImageUrl: null, tags: [], accessMode, isFree: true, isNew: false,
  publishedAt: null, requiredPlanIds: [],
    requiredPlanNames: [], featuredRank: null, reviewAverage: null, reviewCount: 0, detail: null, youtubeVideoId: null, previewImages: [], trialAvailable: false,
  };
}

const STATIC_PAGES = [
  "https://kruaorry.com/",
  "https://kruaorry.com/en",
  "https://kruaorry.com/resources",
  "https://kruaorry.com/en/resources",
  "https://kruaorry.com/games",
  "https://kruaorry.com/en/games",
  "https://kruaorry.com/membership",
  "https://kruaorry.com/teach/word-types-p3",
  "https://kruaorry.com/teach/onet-p6",
  "https://kruaorry.com/whiteboard",
  "https://kruaorry.com/en/whiteboard",
  "https://kruaorry.com/school",
  "https://kruaorry.com/terms",
  "https://kruaorry.com/en/terms",
  "https://kruaorry.com/privacy",
  "https://kruaorry.com/en/privacy",
];

describe("sitemap", () => {
  it("lists the school pack page in Thai only, monthly at priority 0.7", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({ status: "ready", resources: [] });
    const entry = (await sitemap()).find((item) => item.url === "https://kruaorry.com/school");
    expect(entry).toMatchObject({ changeFrequency: "monthly", priority: 0.7 });
    expect(entry?.alternates).toBeUndefined();
  });

  it("lists the readable address of a resource that has a slug and the UUID address of one that has none", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({
      status: "ready",
      resources: [resource("86afb9c3-20f2-4ab6-9ebc-9a454b36692b", "sentence-train"), resource(UUID, null)],
    });
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual([
      ...STATIC_PAGES,
      "https://kruaorry.com/resources/sentence-train",
      `https://kruaorry.com/resources/${UUID}`,
    ]);
  });

  it("leaves locked resources out", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({
      status: "ready",
      resources: [resource("a", "open-one"), resource("b", "coming-soon", "locked")],
    });
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain("https://kruaorry.com/resources/open-one");
    expect(urls).not.toContain("https://kruaorry.com/resources/coming-soon");
  });

  it("still lists the static pages when the catalogue cannot be read", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({ status: "unavailable", resources: [] });
    expect((await sitemap()).map((entry) => entry.url)).toEqual(STATIC_PAGES);
  });

  it("pairs the Thai and English library pages for search engines", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({ status: "unavailable", resources: [] });
    const entries = await sitemap();
    const languages = { th: "https://kruaorry.com/games", en: "https://kruaorry.com/en/games", "x-default": "https://kruaorry.com/games" };
    expect(entries.find((entry) => entry.url === "https://kruaorry.com/games")?.alternates).toEqual({ languages });
    expect(entries.find((entry) => entry.url === "https://kruaorry.com/en/games")?.alternates).toEqual({ languages });
  });

  it("pairs the home page and the library with their English twins (th, en, x-default)", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({ status: "ready", resources: [] });
    const entries = await sitemap();
    for (const [th, en] of [["https://kruaorry.com/", "https://kruaorry.com/en"], ["https://kruaorry.com/resources", "https://kruaorry.com/en/resources"]]) {
      const languages = { th, en, "x-default": th };
      expect(entries.find((entry) => entry.url === th)?.alternates).toEqual({ languages });
      expect(entries.find((entry) => entry.url === en)?.alternates).toEqual({ languages });
    }
  });

  it("dates a resource by its publish date and never writes an invalid date", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({
      status: "ready",
      resources: [
        { ...resource("a", "dated"), publishedAt: "2026-12-01T03:04:05+07:00" },
        { ...resource("b", "bad-date"), publishedAt: "not a date" },
        resource("c", "undated"),
      ],
    });
    const entries = await sitemap();
    const find = (slug: string) => entries.find((entry) => entry.url === `https://kruaorry.com/resources/${slug}`);
    expect(find("dated")?.lastModified).toBe("2026-11-30T20:04:05.000Z");
    expect(find("bad-date")?.lastModified).toBeUndefined();
    expect(find("undated")?.lastModified).toBeUndefined();
    // English copies of resources are noindex (Thai text), so they are neither listed nor paired.
    expect(find("dated")?.alternates).toBeUndefined();
    expect(entries.some((entry) => entry.url.startsWith("https://kruaorry.com/en/resources/"))).toBe(false);
  });

  it("is built on every request instead of being served from a route cache", () => {
    // The route-level cache stayed stale for hours on the host (see the comment in sitemap.ts).
    expect(sitemapModule.dynamic).toBe("force-dynamic");
    expect((sitemapModule as Record<string, unknown>).revalidate).toBeUndefined();
  });

  it("pairs the Thai and English terms and privacy pages", async () => {
    vi.mocked(loadPublicResources).mockResolvedValue({ status: "ready", resources: [] });
    const entries = await sitemap();
    for (const path of ["/terms", "/privacy"]) {
      const languages = { th: `https://kruaorry.com${path}`, en: `https://kruaorry.com/en${path}`, "x-default": `https://kruaorry.com${path}` };
      expect(entries.find((entry) => entry.url === languages.th)?.alternates).toEqual({ languages });
      expect(entries.find((entry) => entry.url === languages.en)?.alternates).toEqual({ languages });
    }
  });

  describe("เกมจากเพื่อนครู sets (ครูเลือก 5 ธ.ค.: ใส่ทั้งไทยและอังกฤษ)", () => {
    const library = {
      sets: [
        { code: "68709722488e", publishedAt: "2026-12-03T15:15:12.767Z" },
        { code: "0123456789ab", publishedAt: "2026-12-03T15:16:12.767Z" },
      ],
      english: new Set(["68709722488e"]),
    };

    it("lists every set's Thai page, and the English page of an English set, paired", async () => {
      vi.mocked(loadPublicResources).mockResolvedValue({ status: "ready", resources: [] });
      vi.mocked(loadLibrarySitemap).mockResolvedValueOnce(library);
      const entries = await sitemap();
      const urls = entries.map((entry) => entry.url);
      expect(urls.slice(STATIC_PAGES.length)).toEqual([
        "https://kruaorry.com/games/68709722488e",
        "https://kruaorry.com/en/games/68709722488e",
        "https://kruaorry.com/games/0123456789ab",
      ]);
      const languages = { th: "https://kruaorry.com/games/68709722488e", en: "https://kruaorry.com/en/games/68709722488e", "x-default": "https://kruaorry.com/games/68709722488e" };
      expect(entries.find((entry) => entry.url === languages.th)?.alternates).toEqual({ languages });
      expect(entries.find((entry) => entry.url === languages.en)?.alternates).toEqual({ languages });
      expect(entries.find((entry) => entry.url === "https://kruaorry.com/games/0123456789ab")?.alternates).toBeUndefined();
      expect(urls).not.toContain("https://kruaorry.com/en/games/0123456789ab");
      expect(entries.find((entry) => entry.url === languages.th)?.lastModified).toBe("2026-12-03T15:15:12.767Z");
    });

    it("keeps the sets even when the resource catalogue cannot be read", async () => {
      vi.mocked(loadPublicResources).mockResolvedValue({ status: "unavailable", resources: [] });
      vi.mocked(loadLibrarySitemap).mockResolvedValueOnce(library);
      const urls = (await sitemap()).map((entry) => entry.url);
      expect(urls).toContain("https://kruaorry.com/games/0123456789ab");
    });

    it("leaves the sets out when the list cannot be read", async () => {
      vi.mocked(loadPublicResources).mockResolvedValue({ status: "ready", resources: [] });
      vi.mocked(loadLibrarySitemap).mockResolvedValueOnce(null);
      const urls = (await sitemap()).map((entry) => entry.url);
      expect(urls).toEqual(STATIC_PAGES);
    });
  });
});
