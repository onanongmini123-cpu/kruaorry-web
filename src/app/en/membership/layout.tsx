import type { Metadata } from "next";
import { SITE_EN } from "@/lib/siteText";

// Like the Thai /membership page: its content depends on who is signed in, so it is not a
// search destination. It stays crawlable so the noindex tag is seen.
export const metadata: Metadata = {
  title: SITE_EN.membership.metaTitle,
  robots: { index: false, follow: true },
  alternates: { canonical: "/en/membership" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
