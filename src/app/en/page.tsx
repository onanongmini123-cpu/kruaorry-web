import type { Metadata } from "next";
import { LandingExperience } from "@/app/landing/LandingExperience";
import { loadLandingData } from "@/lib/landingData";

// kruaorry.com/en: the English home page (เว็บ 2 ภาษา, ครูเลือก 5 ธ.ค. 2569 "ทำตามภาพเลย").
// Same data as the Thai home page; the page itself shows the English text of each resource.
// Segment config must be a literal; keep in step with the Thai home page (LANDING_REVALIDATE_SECONDS).
export const revalidate = 300;

const title = "KruAorry — teaching resources, classroom games and tools for teachers";
const description = "Find teaching resources, classroom games and tools. Many are free, more come with Teacher Pro.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/en", languages: { th: "/", en: "/en", "x-default": "/" } },
  openGraph: { title, description, url: "/en" },
};

export default async function EnglishHomePage() {
  const initial = await loadLandingData();
  return <LandingExperience initial={initial} lang="en" />;
}
