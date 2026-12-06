import type { Metadata } from "next";
import { resolvePublicResource } from "@/app/resources/data";
import { ResourceDetail } from "@/app/resources/ResourceDetail";
import { formatResourceGradesEn } from "@/lib/resourceGrades";
import { forEnglishPage } from "@/lib/resourceContentLanguage";
import { shortDescription } from "@/lib/resourceMeta";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { SITE_EN } from "@/lib/siteText";

// kruaorry.com/en/resources/<key>: a resource's page in English (เว็บ 2 ภาษา, 5 ธ.ค. 2569).
type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const lookup = await resolvePublicResource(key);
  if (lookup.status !== "found") return { title: SITE_EN.detail.notFoundTitle, robots: { index: false, follow: false } };

  const resource = forEnglishPage(lookup.resource);
  const path = `/en${lookup.canonicalPath}`;
  const grades = formatResourceGradesEn(resource.gradeLevels);
  const title = [resource.title, grades].filter(Boolean).join(" — ");
  const description = shortDescription(resource.meta || resource.description, 160) || SITE_EN.detail.metaFallback;
  const images = resource.coverImageUrl ? [{ url: resource.coverImageUrl, alt: SITE_EN.detail.coverAlt(resource.title) }] : [DEFAULT_SHARE_IMAGE];
  return {
    title,
    description,
    alternates: resource.inThai
      ? { canonical: path }
      : { canonical: path, languages: { th: lookup.canonicalPath, en: path, "x-default": lookup.canonicalPath } },
    // Not open yet, or no English text yet (the English page would only repeat the Thai one): not worth a search result.
    robots: resource.accessMode === "locked" || resource.inThai ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", locale: "en_US", title, description, url: path, images },
    twitter: { card: resource.coverImageUrl ? "summary_large_image" : "summary", title, description, images: images.map((image) => image.url) },
  };
}

export default async function EnglishResourceDetailPage({ params }: Props) {
  const { key } = await params;
  return <ResourceDetail resourceKey={key} lang="en" />;
}
