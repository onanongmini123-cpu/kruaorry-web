import type { Metadata } from "next";
import { ResourceLibrary, first, type SearchParams } from "@/app/resources/ResourceLibrary";
import { SITE_EN } from "@/lib/siteText";

// kruaorry.com/en/resources: the resource library in English (เว็บ 2 ภาษา, 5 ธ.ค. 2569).
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const params = await searchParams;
  const filtered = ["q", "category", "grade", "access", "type"].some((name) => first(params[name as keyof typeof params]));
  return {
    title: SITE_EN.library.metaTitle,
    description: SITE_EN.library.metaDescription,
    alternates: { canonical: "/en/resources", languages: { th: "/resources", en: "/en/resources", "x-default": "/resources" } },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function EnglishResourcesPage({ searchParams }: { searchParams: SearchParams }) {
  return <ResourceLibrary params={await searchParams} lang="en" />;
}
