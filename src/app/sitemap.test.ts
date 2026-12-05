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
  "https://kruaorry.com/resources",
  "https://kruaorry.com/games",
  "https://kruaorry.com/en/games",
  "https://kruaorry.com/teach/word-types-p3",
  "https://kruaorry.com/terms",
  "https://kruaorry.com/en/terms",
  "https://kruaorry.com/privacy",
  "https://kruaorry.com/en/privacy",
];

describe("sitemap", () => {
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
    const languages = { th: "https://kruaorry.com/games", en: "https://kruaorry.com/en/games" };
    expect(entries.find((entry) => entry.url === "https://kruaorry.com/games")?.alternates).toEqual({ languages });
    expect(entries.find((entry) => entry.url === "https://kruaorry.com/en/games")?.alternates).toEqual({ languages });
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
      const languages = { th: `https://kruaorry.com${path}`, en: `https://kruaorry.com/en${path}` };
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
