import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, Download, ExternalLink, MonitorPlay, Printer, Smartphone } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { loadTeacherProPricing, teacherProPriceText } from "@/lib/membershipIntro";
import { ONET_P6, ONET_P6_MORE_RESOURCES, ONET_P6_PATH, ONET_P6_PLAN_SLUG, daysUntilOnetExam, groupOnetSets, onetP6Faq } from "@/lib/onetP6";
import { breadcrumbListJsonLd, faqJsonLd, jsonLdScript } from "@/lib/resourceSeo";
import { absoluteUrl, DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { loadOnetP6Sets } from "./data";
import "../[slug]/teach.css";
import "./onet.css";

/*
 * ติว O-NET ป.6 (ครูอรรี่สั่ง 10 ธ.ค. 2569): a page for teachers who search "ติว O-NET ป.6",
 * "เกมติว O-NET ป.6", "ข้อสอบ O-NET ป.6" or "สอบ O-NET ป.6 วันไหน". Everything is drawn on the
 * server (the game list too) and refreshed every hour, which also moves the countdown on.
 * Dates and slugs: src/lib/onetP6.ts. Only free things are linked directly: the free library sets
 * (/games/<code>) and resource pages (/resources/<slug>), never a Pro game itself.
 */
export const revalidate = 3600;

const TITLE = "ติว O-NET ป.6 ฟรี เกมติว 4 วิชา + ตารางติว 30 วัน | KruAorry";
const DESCRIPTION = "ติว O-NET ป.6 ปีการศึกษา 2569 (สอบ 30 ม.ค. 2570) เกมติวฟรีคณิต ไทย วิทย์ อังกฤษ เล่นบนจอหรือมือถือนักเรียน พร้อมตารางติว 30 วันก่อนสอบแบบพิมพ์ได้";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: ONET_P6_PATH },
  openGraph: { type: "article", locale: "th_TH", title: TITLE, description: DESCRIPTION, url: ONET_P6_PATH, images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default async function OnetP6Page() {
  const [sets, pricing] = await Promise.all([loadOnetP6Sets(), loadTeacherProPricing()]);
  const groups = sets ? groupOnetSets(sets) : null;
  const total = groups?.reduce((sum, group) => sum + group.topics.length, 0) ?? 0;
  const daysLeft = daysUntilOnetExam(new Date());
  const planAvailable = ONET_P6_PLAN_SLUG.trim().length > 0;
  const price = teacherProPriceText(pricing);
  const faq = onetP6Faq(planAvailable);

  const learningResource = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: "ติว O-NET ป.6 — เกมติวฟรี 4 วิชา",
    description: DESCRIPTION,
    url: absoluteUrl(ONET_P6_PATH),
    inLanguage: "th",
    educationalLevel: "ป.6",
    about: ONET_P6.schedule.map((row) => row.subject),
    learningResourceType: "เกมติวข้อสอบ",
    isAccessibleForFree: true,
    provider: { "@type": "Organization", name: "KruAorry", url: absoluteUrl("/") },
  };
  const breadcrumb = breadcrumbListJsonLd([
    { name: "KruAorry", path: "/" },
    { name: "ติว O-NET ป.6", path: ONET_P6_PATH },
  ]);

  return (
    <div className="kru-teach kru-onet">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(learningResource) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />
      <PublicTopBar actionHref="/games" actionLabel="เกมจากเพื่อนครู" />

      <main className="kru-teach__main">
        <nav aria-label="เส้นทาง" className="kru-onet__crumbs">
          <Link href="/">หน้าแรก</Link> <span aria-hidden="true">›</span> <span aria-current="page">ติว O-NET ป.6</span>
        </nav>

        <header className="kru-teach__hero">
          <p className="kru-teach__eyebrow">ปีการศึกษา {ONET_P6.academicYear} · สอบ {ONET_P6.examDateLabel}</p>
          <h1>ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + ตารางติว 30 วันก่อนสอบ</h1>
          <p className="kru-teach__lead">
            รวมเกมติว O-NET ป.6 ครบ 4 วิชา คณิต ไทย วิทย์ อังกฤษ แยกเป็นหัวข้อสั้น ๆ ชุดละ 10 ข้อ
            ครูเปิดเล่นบนจอหน้าห้องได้ทันทีโดยไม่ต้องสมัคร หรือให้นักเรียนตอบจากมือถือก็ได้
            ใช้ทบทวนวันละหัวข้อก่อนสอบได้สบาย ๆ
          </p>
          {daysLeft !== null && (
            <p className="kru-onet__countdown" role="status">
              <CalendarDays size={20} aria-hidden="true" /> อีก <strong>{daysLeft}</strong> วันสอบ O-NET ป.6
            </p>
          )}
          <nav className="kru-teach__jump" aria-label="ไปยังส่วนต่าง ๆ">
            <a href="#games" className="kru-btn kru-btn--primary kru-btn--lg">ดูเกมติวทั้ง 4 วิชา<ArrowRight size={18} aria-hidden="true" /></a>
            <a href="#exam-date" className="kru-teach__textlink">สอบวันไหน</a>
          </nav>
        </header>

        <section className="kru-teach__section kru-card kru-teach__card" id="exam-date" aria-labelledby="onet-date-title">
          <h2 id="onet-date-title">สอบ O-NET ป.6 วันไหน</h2>
          <div className="kru-onet__table-wrap">
            <table className="kru-onet__table">
              <caption>วันสอบ {ONET_P6.examDateLabel} ({ONET_P6.examFormat})</caption>
              <thead><tr><th scope="col">เวลา</th><th scope="col">วิชา</th></tr></thead>
              <tbody>
                {ONET_P6.schedule.map((row) => <tr key={row.subject}><td>{row.time}</td><td>{row.subject}</td></tr>)}
              </tbody>
            </table>
          </div>
          <ul className="kru-teach__list">
            <li>ประกาศเลขที่นั่งสอบ {ONET_P6.seatAnnouncementLabel}</li>
            <li>ประกาศผลสอบ {ONET_P6.resultsLabel}</li>
          </ul>
          <p className="kru-teach__note">
            อ้างอิงประกาศ สทศ. ตรวจสอบล่าสุดที่{" "}
            <a href={ONET_P6.sourceUrl} target="_blank" rel="noopener">niets.or.th <ExternalLink size={14} aria-hidden="true" /></a>
          </p>
        </section>

        <section className="kru-teach__section" id="games" aria-labelledby="onet-games-title">
          <div className="kru-teach__heading">
            <h2 id="onet-games-title">เกมติว O-NET ป.6 ฟรี แยกรายวิชา</h2>
            <p>กดชื่อหัวข้อเพื่อเปิดเกม เล่นบนจอได้ฟรีไม่ต้องสมัคร{total > 0 ? ` · ทั้งหมด ${total} ชุด` : ""}</p>
          </div>
          {groups === null ? (
            <p className="kru-teach__note" role="status">ยังโหลดรายการเกมไม่ได้ในตอนนี้ ลองเปิดหน้านี้อีกครั้ง หรือดูที่ <Link href="/games?grade=p6">เกมจากเพื่อนครู ป.6</Link></p>
          ) : (
            <div className="kru-onet__subjects">
              {groups.filter((group) => group.topics.length > 0).map((group) => (
                <section key={group.id} className="kru-card kru-onet__subject" aria-labelledby={`onet-${group.id}`}>
                  <h3 id={`onet-${group.id}`}>{group.label} <span>{group.topics.length} หัวข้อ</span></h3>
                  <ul>
                    {group.topics.map((topic) => (
                      <li key={topic.code}>
                        <Link href={`/games/${topic.code}`}>{topic.topic}</Link>
                        <span className="kru-onet__count">{topic.questionCount} ข้อ</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>

        <section className="kru-teach__section kru-card kru-teach__card" aria-labelledby="onet-modes-title">
          <h2 id="onet-modes-title">ใช้ในห้องเรียนได้ 3 แบบ</h2>
          <ul className="kru-onet__modes">
            <li>
              <MonitorPlay size={22} aria-hidden="true" />
              <div><strong>เล่นบนจอหน้าห้อง</strong><p>กล่องปริศนา วงล้อสุ่มคำถาม บัตรคำ หรือจับคู่ ทั้งห้องช่วยกันตอบ ฟรี ไม่ต้องสมัคร ไม่ต้องใช้มือถือ</p></div>
            </li>
            <li>
              <Smartphone size={22} aria-hidden="true" />
              <div><strong>แข่งสดบนมือถือนักเรียน</strong><p>นักเรียนใส่รหัส 6 หลักแล้วตอบจากมือถือของตัวเอง ครูเข้าสู่ระบบด้วยบัญชีฟรีเพื่อเปิดห้องแข่ง</p></div>
            </li>
            <li>
              <Printer size={22} aria-hidden="true" />
              <div><strong>พิมพ์เป็นใบงาน</strong><p>พิมพ์ชุดคำถามเป็นใบงานพร้อมเฉลย หรือบันทึกเป็น PDF สำหรับสมาชิก Teacher Pro (ทดลองฟรี 7 วัน)</p></div>
            </li>
          </ul>
        </section>

        {planAvailable && (
          <section className="kru-teach__section kru-card kru-teach__card" id="plan" aria-labelledby="onet-plan-title">
            <h2 id="onet-plan-title">ตารางติว 30 วันก่อนสอบ (พิมพ์ได้)</h2>
            <p className="kru-onet__text">เริ่ม {ONET_P6.planStartLabel} วันละ 1 หัวข้อ วนครบ 4 วิชาจนถึงวันก่อนสอบ มีช่องกราฟคะแนนของห้องไว้ดูพัฒนาการ</p>
            <p><Link href={`/resources/${ONET_P6_PLAN_SLUG}`} className="kru-btn kru-btn--primary"><Download size={18} aria-hidden="true" />ดาวน์โหลดฟรี (สมัครบัญชีฟรี)</Link></p>
          </section>
        )}

        <section className="kru-teach__section" aria-labelledby="onet-more-title">
          <div className="kru-teach__heading">
            <h2 id="onet-more-title">อยากได้มากกว่านี้</h2>
          </div>
          <div className="kru-onet__more">
            {ONET_P6_MORE_RESOURCES.map((resource) => (
              <Link key={resource.slug} href={`/resources/${resource.slug}`} className="kru-card kru-onet__more-card">
                <strong>{resource.title}</strong>
                <span>{resource.note}</span>
                <span className="kru-onet__more-go">ดูรายละเอียด <ArrowRight size={16} aria-hidden="true" /></span>
              </Link>
            ))}
          </div>
          <p className="kru-teach__pro">
            Teacher Pro {price ? `${price} ` : ""}ทดลองฟรี 7 วัน ไม่ตัดเงินอัตโนมัติ{" "}
            <Link href="/membership">ดูสิทธิ์สมาชิก</Link>
          </p>
        </section>

        <section className="kru-teach__section kru-card kru-teach__card" aria-labelledby="onet-faq-title">
          <h2 id="onet-faq-title">คำถามที่พบบ่อย</h2>
          <div className="kru-onet__faq">
            {faq.map((entry) => (
              <details key={entry.question}>
                <summary>{entry.question}</summary>
                <p>{entry.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
