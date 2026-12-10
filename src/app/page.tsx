import type { Metadata } from "next";
import { LandingExperience } from "@/app/landing/LandingExperience";
import { loadLandingData } from "@/lib/landingData";
import { jsonLdScript } from "@/lib/resourceSeo";
import { siteJsonLd } from "@/lib/siteJsonLd";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";

// Public, viewer-independent content: rendered on the server and revalidated
// in the background (hourly, and at once when staff save something it shows:
// /api/admin/refresh-public). Account-specific parts (header buttons) hydrate on the
// client after the page is already usable.
// Segment config must be a literal; keep in step with LANDING_REVALIDATE_SECONDS.
export const revalidate = 3600;

// Share card title (Facebook, LINE, X). The search title (<title>) stays the layout's.
// openGraph/twitter replace the layout's objects whole, so the rest is repeated here.
const SHARE_TITLE = "KruAorry — เกมติวและสื่อการสอนพร้อมใช้ สำหรับครูไทย";
const SHARE_DESCRIPTION =
  "สื่อการสอน เกมการศึกษา เทมเพลตเอกสาร และเครื่องมือในห้องเรียน ใช้ได้ทุกคน ทั้งครู ผู้ปกครอง และนักเรียนที่อยากเรียนรู้ด้วยตัวเอง ใช้งานง่าย เริ่มได้ทันที";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { th: "/", en: "/en", "x-default": "/" } },
  openGraph: {
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    type: "website",
    locale: "th_TH",
    siteName: "KruAorry",
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    images: [DEFAULT_SHARE_IMAGE.url],
  },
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
