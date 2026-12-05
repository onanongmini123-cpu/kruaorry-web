import type { Metadata } from "next";
import { resolvePublicResource } from "../data";
import { resourceSeoDescription, resourceSeoTitle } from "@/lib/resourceSeo";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { ResourceDetail } from "../ResourceDetail";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const lookup = await resolvePublicResource(key);
  if (lookup.status !== "found") return { title: "ไม่พบสื่อ", robots: { index: false, follow: false } };

  const { resource, canonicalPath } = lookup;
  const title = resourceSeoTitle(resource);
  const description = resourceSeoDescription(resource);
  const images = resource.coverImageUrl ? [{ url: resource.coverImageUrl, alt: `ภาพปก ${resource.title}` }] : [DEFAULT_SHARE_IMAGE];
  return {
    title,
    description,
    // The English copy is only offered to search engines once the resource has English text (085).
    alternates: resource.english
      ? { canonical: canonicalPath, languages: { th: canonicalPath, en: `/en${canonicalPath}`, "x-default": canonicalPath } }
      : { canonical: canonicalPath },
    // A resource that is not open yet is not worth a search result.
    robots: resource.accessMode === "locked" ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", locale: "th_TH", title, description, url: canonicalPath, images },
    twitter: { card: resource.coverImageUrl ? "summary_large_image" : "summary", title, description, images: images.map((image) => image.url) },
  };
}

export default async function ResourceDetailPage({ params }: Props) {
  const { key } = await params;
  return <ResourceDetail resourceKey={key} lang="th" />;
}
