import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { WHITEBOARD_TEXT } from "@/lib/whiteboard/text";
import { WhiteboardIntro } from "./Intro";
import { WhiteboardApp } from "./WhiteboardApp";
import "./whiteboard.css";

/*
 * ไวท์บอร์ดครู (รอบ 1, ธ.ค. 2569). The page is built once and served as a static file: no session
 * check on the server (Vercel CPU). The guest intro is in the HTML for search engines; the browser
 * then asks Supabase whether the visitor is signed in and, for a member, swaps in the board. The
 * board keeps everything in the browser (no database, no API calls while drawing).
 */
export const dynamic = "force-static";

const t = WHITEBOARD_TEXT.th;

export const metadata: Metadata = {
  title: { absolute: t.pageTitle },
  description: t.pageDescription,
  alternates: { canonical: "/whiteboard", languages: { th: "/whiteboard", en: "/en/whiteboard", "x-default": "/whiteboard" } },
  openGraph: { type: "website", locale: "th_TH", title: t.pageTitle, description: t.pageDescription, url: "/whiteboard", images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: t.pageTitle, description: t.pageDescription, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default function WhiteboardPage() {
  return (
    <WhiteboardApp lang="th">
      <WhiteboardIntro lang="th" />
    </WhiteboardApp>
  );
}
