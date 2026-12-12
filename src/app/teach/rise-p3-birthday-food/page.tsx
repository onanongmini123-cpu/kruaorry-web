import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { jsonLdScript } from "@/lib/resourceSeo";
import { absoluteUrl, DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { loadViewerWorksheetAccess } from "../../resources/data";
import { BirthdayKit } from "./BirthdayKit";
import { BIRTHDAY_KIT_LESSONS, BIRTHDAY_KIT_PATH, uniqueWordCount } from "./data";
import "../[slug]/teach.css";
import "./kit.css";

/*
 * ชุดพร้อมสอนรายหน่วย ป.3 หน่วยที่ 5 Birthday food (ครูอรรี่ 12 ธ.ค. 2569), from the mockup
 * "ชุดพร้อมสอนรายหน่วย ป.3 Birthday food (ตัวอย่าง)". Everyone: flashcards with sound, review games
 * and the slides of lesson 1. Members (the plans that may print library worksheets: Teacher Pro,
 * Founder, a running trial; staff always) also get the slides of all 13 lessons and printable
 * worksheets with answers. Access comes from the same session read as the library worksheets.
 */
export const dynamic = "force-dynamic";

const TITLE = "ชุดพร้อมสอน ป.3 หน่วยที่ 5 Birthday food — บัตรคำ เกม สไลด์ ใบงาน ครบ 13 คาบ";
const DESCRIPTION = "ภาษาอังกฤษ ป.3 เทอม 2 หน่วย Birthday food ครบ 13 คาบ เลือกคาบแล้วเปิดบัตรคำพร้อมเสียงอ่าน เกมทบทวนคำศัพท์ สไลด์สอน และใบงานพร้อมเฉลยได้ในหน้าเดียว ใช้คู่กับแผนการสอนอิง RISE 3";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: BIRTHDAY_KIT_PATH },
  openGraph: { type: "article", locale: "th_TH", title: TITLE, description: DESCRIPTION, url: BIRTHDAY_KIT_PATH, images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default async function BirthdayKitPage() {
  const access = await loadViewerWorksheetAccess();
  const learningResource = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: "ชุดพร้อมสอน ป.3 หน่วยที่ 5 Birthday food",
    description: DESCRIPTION,
    url: absoluteUrl(BIRTHDAY_KIT_PATH),
    inLanguage: "th",
    educationalLevel: "ป.3",
    about: "ภาษาอังกฤษ",
    isAccessibleForFree: false,
    provider: { "@type": "Organization", name: "KruAorry", url: absoluteUrl("/") },
  };

  return (
    <div className="kru-teach kru-kit">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(learningResource) }} />
      <PublicTopBar actionHref="/resources" actionLabel="คลังสื่อ" />
      <main className="kru-teach__main">
        <Link href="/resources" className="kru-teach__back"><ArrowLeft size={17} aria-hidden="true" />กลับไปคลังสื่อ</Link>

        <header className="kru-kit__hero">
          <div>
            <p className="kru-teach__eyebrow">ชุดพร้อมสอนรายหน่วย · ภาษาอังกฤษ ป.3 · เทอม 2</p>
            <h1>หน่วยที่ 5 <span lang="en">Birthday food</span></h1>
            <p className="kru-teach__lead">ครบทั้งหน่วย {BIRTHDAY_KIT_LESSONS.length} คาบ เลือกคาบที่จะสอน แล้วเปิดบัตรคำพร้อมเสียงอ่าน เกมทบทวน สไลด์ และใบงานได้ในหน้าเดียว ใช้คู่กับแผนการสอนอิง RISE 3</p>
            <ul className="kru-kit__facts">
              <li>{BIRTHDAY_KIT_LESSONS.length} คาบ</li>
              <li>คำศัพท์ {uniqueWordCount()} คำ</li>
              <li>ใบงาน {BIRTHDAY_KIT_LESSONS.length} ใบ + เฉลย</li>
              <li>ใช้จอเดียวได้</li>
            </ul>
          </div>
          <div className="kru-kit__cake" aria-hidden="true">🎂<span style={{ top: "6%", left: "10%" }}>🎈</span><span style={{ top: "12%", right: "8%" }}>🍔</span><span style={{ bottom: "8%", left: "12%" }}>🍦</span><span style={{ bottom: "10%", right: "12%" }}>🎉</span></div>
        </header>

        <BirthdayKit access={access} />

        <section className="kru-kit__plan" aria-labelledby="kit-plan">
          <h2 id="kit-plan">ใครใช้อะไรได้</h2>
          <div><b>ทุกคน ไม่ต้องสมัคร</b><p>บัตรคำ + เสียงอ่าน และเกมทบทวน ครบทุกคาบ · สไลด์คาบที่ 1 · ดูตัวอย่างใบงาน</p></div>
          <div><b>สมาชิก</b><p>สไลด์ครบ {BIRTHDAY_KIT_LESSONS.length} คาบ เปิดเต็มจอ · พิมพ์ใบงานพร้อมเฉลยทุกคาบ</p></div>
        </section>
        <p className="kru-kit__note">เสียงอ่านใช้เสียงที่มีในเครื่องของผู้เปิด จึงฟังต่างกันไปตามมือถือหรือคอมพิวเตอร์ · ภาพทั้งหมดเป็นอีโมจิ ไม่ได้ใช้ภาพจากหนังสือเรียน</p>
      </main>
    </div>
  );
}
