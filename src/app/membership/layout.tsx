import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { MEMBERSHIP_TITLE, loadTeacherProPricing, membershipDescription } from "@/lib/membershipIntro";
import { MembershipIntroProvider } from "./MembershipIntro";

// Open to search (ครูสั่ง 10 ธ.ค. 2569: เปิดให้ Google เก็บหน้าสมัครสมาชิก). A visitor who is not
// signed in, as a search engine is, sees only general words: plans, prices and how to sign up;
// everything about a member is drawn in the browser after sign-in. The English copy
// (/en/membership) stays noindex. The price comes from the plans table, refreshed every hour,
// and at once when staff save a membership change (/api/admin/refresh-public, tag "plans").
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const description = membershipDescription(await loadTeacherProPricing());
  return {
    title: { absolute: MEMBERSHIP_TITLE },
    description,
    alternates: { canonical: "/membership" },
    openGraph: { title: MEMBERSHIP_TITLE, description, type: "website", locale: "th_TH", siteName: "KruAorry", url: "/membership", images: [DEFAULT_SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title: MEMBERSHIP_TITLE, description, images: [DEFAULT_SHARE_IMAGE.url] },
  };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const pricing = await loadTeacherProPricing();
  return <MembershipIntroProvider pricing={pricing}>{children}</MembershipIntroProvider>;
}
