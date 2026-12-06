import type { Metadata } from "next";
import { SITE_EN } from "@/lib/siteText";

// A member's own page: not a search destination (robots.txt also keeps /en/app out).
export const metadata: Metadata = {
  title: SITE_EN.memberHome.metaTitle,
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
