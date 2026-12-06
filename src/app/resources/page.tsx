import type { Metadata } from "next";
import { ResourceLibrary, first, type SearchParams } from "./ResourceLibrary";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const params = await searchParams;
  const filtered = ["q", "category", "grade", "access", "type"].some((name) => first(params[name as keyof typeof params]));
  return {
    title: "คลังสื่อการสอน",
    description: "ค้นหาเกม สื่อ และเครื่องมือสำหรับห้องเรียน กรองตามระดับชั้น วิชา ประเภท และสิทธิ์การใช้งาน มีทั้งแบบใช้ฟรี สมาชิกฟรี และ Teacher Pro",
    // Every filter combination is the same library: one canonical URL, and
    // result pages for a particular search are not worth indexing.
    alternates: { canonical: "/resources", languages: { th: "/resources", en: "/en/resources", "x-default": "/resources" } },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function ResourcesPage({ searchParams }: { searchParams: SearchParams }) {
  return <ResourceLibrary params={await searchParams} lang="th" />;
}
