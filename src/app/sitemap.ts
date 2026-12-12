import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { resourceHref } from "@/lib/resourceUrl";
import { loadPublicResources } from "./resources/data";
import { TEACHING_SETS, teachingSetPath } from "@/lib/teachingSets";
import { ONET_P6_PATH } from "@/lib/onetP6";
import { SCHOOL_PATH } from "@/lib/schoolPack";
import { librarySetPages } from "@/lib/librarySitemap";
import { loadLibrarySitemap } from "./games/data";

// Built on every request, on purpose. A route-level cache (`revalidate`) did not
// refresh this file on the host: the cached copy stayed in place for hours
// (age 5579 s, x-vercel-cache: HIT) after the catalogue changed, so new and
// renamed resources never reached search engines without a redeploy. Freshness
// now comes from the shared catalogue cache (1 hour, see resources/data.ts),
// which does refresh, and a transient database error is never kept around.
export const dynamic = "force-dynamic";

type Entry = MetadataRoute.Sitemap[number];

/** A Thai page and its English twin, each pointing at both (th, en, x-default = Thai) like the pages' own hreflang tags. */
function pair(thPath: string, enPath: string, base: Pick<Entry, "changeFrequency" | "priority">, enPriority: number): MetadataRoute.Sitemap {
  const alternates = { languages: { th: absoluteUrl(thPath), en: absoluteUrl(enPath), "x-default": absoluteUrl(thPath) } };
  return [
    { url: absoluteUrl(thPath), ...base, alternates },
    { url: absoluteUrl(enPath), ...base, priority: enPriority, alternates },
  ];
}

/** A valid ISO date, or undefined (never an invalid lastmod). */
function lastModified(value: string | null | undefined): string | undefined {
  if (!value || !Number.isFinite(Date.parse(value))) return undefined;
  return new Date(value).toISOString();
}

/**
 * Public, indexable pages only: the landing page, the library, ready-to-teach sets, legal pages,
 * every resource that is open (or open to members) and every published "เกมจากเพื่อนครู" set
 * (ครูเลือก 5 ธ.ค.: ใส่ทั้งไทยและอังกฤษ). Member and account pages
 * (/app, /admin, /login, downloads) are deliberately absent. /membership is listed since 10 Dec 2026
 * (ครูสั่ง: เปิดให้ Google เก็บหน้าสมัครสมาชิก); its English copy stays noindex and unlisted.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    ...pair("/", "/en", { changeFrequency: "weekly", priority: 1 }, 0.8),
    ...pair("/resources", "/en/resources", { changeFrequency: "daily", priority: 0.9 }, 0.7),
    ...pair("/games", "/en/games", { changeFrequency: "daily", priority: 0.8 }, 0.7),
    { url: absoluteUrl("/membership"), changeFrequency: "weekly", priority: 0.8 },
    ...TEACHING_SETS.map((set) => ({ url: absoluteUrl(teachingSetPath(set)), changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: absoluteUrl(ONET_P6_PATH), changeFrequency: "weekly", priority: 0.8 },
    // ไวท์บอร์ดครู: the guest page (what it is, sign up free) in Thai and English; the board itself is for members.
    ...pair("/whiteboard", "/en/whiteboard", { changeFrequency: "monthly", priority: 0.7 }, 0.6),
    // แพ็กโรงเรียน: Thai only (no /en/school yet).
    { url: absoluteUrl(SCHOOL_PATH), changeFrequency: "monthly", priority: 0.7 },
    ...(["/terms", "/privacy"] as const).flatMap((path) => pair(path, `/en${path}`, { changeFrequency: "yearly", priority: 0.2 }, 0.1)),
  ];

  const [catalog, library] = await Promise.all([loadPublicResources(), loadLibrarySitemap()]);
  const setPages = library ? librarySetPages(library) : [];

  if (catalog.status !== "ready") return [...pages, ...setPages];

  const resourcePages: MetadataRoute.Sitemap = catalog.resources
    .filter((resource) => resource.accessMode !== "locked")
    .map((resource) => ({
      url: absoluteUrl(resourceHref(resource)),
      // resources has no updated_at column; the publish date is the newest date the catalogue knows.
      ...(lastModified(resource.publishedAt) ? { lastModified: lastModified(resource.publishedAt) } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));
  // A resource's English copy (/en/resources/...) is noindex while its text is Thai only, so it is
  // neither listed here nor paired by hreflang (an alternate must be indexable).
  return [...pages, ...resourcePages, ...setPages];
}
