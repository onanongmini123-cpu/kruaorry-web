import type { MetadataRoute } from "next";
import { libraryPath } from "@/lib/libraryShare";
import { absoluteUrl } from "@/lib/site";

/**
 * Each set's Thai page. A set written in English also has its English page, and the two are paired
 * like the pages' own hreflang tags (LibrarySet.tsx). The English copy of a Thai set is left out:
 * that page is noindex.
 */
export function librarySetPages(library: { sets: { code: string; publishedAt: string }[]; english: Set<string> }): MetadataRoute.Sitemap {
  return library.sets.flatMap(({ code, publishedAt }) => {
    const lastModified = publishedAt;
    const thai = { url: absoluteUrl(libraryPath(code, "th")), lastModified, changeFrequency: "weekly" as const, priority: 0.6 };
    if (!library.english.has(code)) return [thai];
    const alternates = { languages: { th: absoluteUrl(libraryPath(code, "th")), en: absoluteUrl(libraryPath(code, "en")), "x-default": absoluteUrl(libraryPath(code, "th")) } };
    return [
      { ...thai, alternates },
      { url: absoluteUrl(libraryPath(code, "en")), lastModified, changeFrequency: "weekly" as const, priority: 0.5, alternates },
    ];
  });
}
