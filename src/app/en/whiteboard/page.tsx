import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { WHITEBOARD_TEXT } from "@/lib/whiteboard/text";
import { WhiteboardIntro } from "../../whiteboard/Intro";
import { WhiteboardApp } from "../../whiteboard/WhiteboardApp";
import "../../whiteboard/whiteboard.css";

// The English copy of /whiteboard (เว็บ 2 ภาษา): the same static page, words in English.
export const dynamic = "force-static";

const t = WHITEBOARD_TEXT.en;

export const metadata: Metadata = {
  title: { absolute: t.pageTitle },
  description: t.pageDescription,
  alternates: { canonical: "/en/whiteboard", languages: { th: "/whiteboard", en: "/en/whiteboard", "x-default": "/whiteboard" } },
  openGraph: { type: "website", locale: "en_US", title: t.pageTitle, description: t.pageDescription, url: "/en/whiteboard", images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: t.pageTitle, description: t.pageDescription, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default function EnglishWhiteboardPage() {
  return (
    <WhiteboardApp lang="en">
      <WhiteboardIntro lang="en" />
    </WhiteboardApp>
  );
}
