import type { Metadata } from "next";
import { LandingExperience } from "@/app/landing/LandingExperience";
import { loadLandingData } from "@/lib/landingData";
import { SITE_EN } from "@/lib/siteText";

// kruaorry.com/en: the English home page (เว็บ 2 ภาษา, ครูเลือก 5 ธ.ค. 2569 "ทำตามภาพเลย").
// Same data as the Thai home page; resources are shown as their teachers wrote them, in Thai, marked "Content in Thai".
// Segment config must be a literal; keep in step with the Thai home page (LANDING_REVALIDATE_SECONDS).
export const revalidate = 3600;

const title = SITE_EN.home.title;
const description = SITE_EN.home.description;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/en", languages: { th: "/", en: "/en", "x-default": "/" } },
  openGraph: { title, description, url: "/en", locale: "en_US" },
};

export default async function EnglishHomePage() {
  const initial = await loadLandingData();
  return <LandingExperience initial={initial} lang="en" />;
}
