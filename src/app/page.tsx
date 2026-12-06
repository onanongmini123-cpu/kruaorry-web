import type { Metadata } from "next";
import { LandingExperience } from "@/app/landing/LandingExperience";
import { loadLandingData } from "@/lib/landingData";
import { jsonLdScript } from "@/lib/resourceSeo";
import { siteJsonLd } from "@/lib/siteJsonLd";

// Public, viewer-independent content: rendered on the server and revalidated
// in the background. Account-specific parts (header buttons) hydrate on the
// client after the page is already usable.
// Segment config must be a literal; keep in step with LANDING_REVALIDATE_SECONDS.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { th: "/", en: "/en", "x-default": "/" } },
};

export default async function HomePage() {
  const initial = await loadLandingData();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(siteJsonLd()) }} />
      <LandingExperience initial={initial} />
    </>
  );
}
