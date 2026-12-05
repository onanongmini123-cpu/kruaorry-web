import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { resourceHref } from "@/lib/resourceUrl";
import { loadPublicResources } from "./resources/data";
import { TEACHING_SETS, teachingSetPath } from "@/lib/teachingSets";
import { librarySetPages } from "@/lib/librarySitemap";
import { loadLibrarySitemap } from "./games/data";

// Built on every request, on purpose. A route-level cache (`revalidate`) did not
// refresh this file on the host: the cached copy stayed in place for hours
// (age 5579 s, x-vercel-cache: HIT) after the catalogue changed, so new and
// renamed resources never reached search engines without a redeploy. Freshness
// now comes from the shared catalogue cache (5 minutes, see resources/data.ts),
// which does refresh, and a transient database error is never kept around.
export const dynamic = "force-dynamic";

/**
 * Public, indexable pages only: the landing page, the library, ready-to-teach sets, legal pages,
 * every resource that is open (or open to members) and every published "เกมจากเพื่อนครู" set
 * (ครูเลือก 5 ธ.ค.: ใส่ทั้งไทยและอังกฤษ). Member and account pages
 * (/app, /admin, /login, /membership, downloads) are deliberately absent.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/resources"), changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/games"), changeFrequency: "daily", priority: 0.8, alternates: { languages: { th: absoluteUrl("/games"), en: absoluteUrl("/en/games") } } },
    { url: absoluteUrl("/en/games"), changeFrequency: "daily", priority: 0.7, alternates: { languages: { th: absoluteUrl("/games"), en: absoluteUrl("/en/games") } } },
    ...TEACHING_SETS.map((set) => ({ url: absoluteUrl(teachingSetPath(set)), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...(["/terms", "/privacy"] as const).flatMap((path) => {
      const alternates = { languages: { th: absoluteUrl(path), en: absoluteUrl(`/en${path}`) } };
      return [
        { url: absoluteUrl(path), changeFrequency: "yearly" as const, priority: 0.2, alternates },
        { url: absoluteUrl(`/en${path}`), changeFrequency: "yearly" as const, priority: 0.1, alternates },
      ];
    }),
  ];

  const [catalog, library] = await Promise.all([loadPublicResources(), loadLibrarySitemap()]);
  const setPages = library ? librarySetPages(library) : [];

  if (catalog.status !== "ready") return [...pages, ...setPages];

  const resourcePages: MetadataRoute.Sitemap = catalog.resources
    .filter((resource) => resource.accessMode !== "locked")
    .map((resource) => ({
      url: absoluteUrl(resourceHref(resource)),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));
  return [...pages, ...resourcePages, ...setPages];
}
