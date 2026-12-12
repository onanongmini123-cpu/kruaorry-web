import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { SCHOOL_PATH, SCHOOL_PILOT_OPEN, SCHOOL_TEXT } from "@/lib/schoolPack";
import { schoolJsonLd, schoolQrSvg } from "./schoolSeo";
import { SchoolPackView } from "./SchoolPackView";
import "./school.css";

/*
 * แพ็กโรงเรียน Teacher Pro (รอบ 1, 12 ธ.ค. 2569). Thai only. Built once and served as a static file:
 * no session check, no database, no API on the server (Vercel CPU). Prices and words: src/lib/schoolPack.ts.
 * Only the browser of a signed-in member asks Supabase for their own school (QuoteFill.tsx).
 */
export const dynamic = "force-static";

const t = SCHOOL_TEXT;

export const metadata: Metadata = {
  title: { absolute: t.pageTitle },
  description: t.pageDescription,
  alternates: { canonical: SCHOOL_PATH },
  openGraph: { type: "website", locale: "th_TH", title: t.pageTitle, description: t.pageDescription, url: SCHOOL_PATH, images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: t.pageTitle, description: t.pageDescription, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default async function SchoolPage() {
  const qrSvg = await schoolQrSvg();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schoolJsonLd()).replace(/</g, "\\u003c") }} />
      <SchoolPackView pilotOpen={SCHOOL_PILOT_OPEN} qrSvg={qrSvg} />
    </>
  );
}
