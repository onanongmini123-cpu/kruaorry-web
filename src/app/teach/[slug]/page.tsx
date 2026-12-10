import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpenCheck, Clock, Printer, Users } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { ResourceCard } from "@/components/ui";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { PLAN_CARD_COPY } from "@/lib/membershipPlanCopy";
import { accessTier } from "@/lib/resourceAccess";
import { jsonLdScript } from "@/lib/resourceSeo";
import { absoluteUrl, DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { WORD_TYPE_LABEL, teachingSetBySlug, teachingSetPath, type TeachingTool } from "@/lib/teachingSets";
import { publicResourceAction, resourceHref } from "../../resources/catalog";
import { loadPublicResources, loadPublicResourceViewer } from "../../resources/data";
import { TeachPlay } from "./TeachPlay";
import "./teach.css";

type Props = { params: Promise<{ slug: string }> };

// Reads the visitor's session (which games they can open), like the library pages.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const set = teachingSetBySlug(slug);
  if (!set) return { title: "ไม่พบชุดพร้อมสอน", robots: { index: false, follow: false } };
  const title = `${set.shortTitle} ${set.title.replace(/^ชนิดของคำภาษาอังกฤษ\s*/, "")} — เกม ใบงานพร้อมเฉลย`;
  const path = teachingSetPath(set);
  return {
    title,
    description: set.summary,
    keywords: set.keywords,
    alternates: { canonical: path },
    openGraph: { type: "article", locale: "th_TH", title, description: set.summary, url: path, images: [DEFAULT_SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description: set.summary },
  };
}

const TOOL_LABEL: Record<TeachingTool, string> = {
  live: "⚡ แข่งสดผ่านมือถือ",
  wheel: "🎡 วงล้อสุ่มคำถาม",
  cards: "🃏 บัตรคำ",
  match: "🔗 จับคู่",
  boxes: "🎁 กล่องปริศนา",
  game: "🎮 เกมในคลัง",
  worksheet: "📝 ใบงาน",
  picker: "🎯 สุ่มชื่อ",
  teams: "👥 แบ่งทีม",
};

export default async function TeachingSetPage({ params }: Props) {
  const { slug } = await params;
  const set = teachingSetBySlug(slug);
  if (!set) notFound();

  const [catalog, viewer] = await Promise.all([loadPublicResources(), loadPublicResourceViewer()]);
  const games = set.gameSlugs
    .map((gameSlug) => catalog.resources.find((resource) => resource.slug === gameSlug))
    .filter((resource): resource is NonNullable<typeof resource> => Boolean(resource));
  const anyPro = games.some((game) => game.accessMode === "plans" && !publicResourceAction(game, viewer).canUse);
  const path = teachingSetPath(set);
  const worksheetHref = `${path}/worksheet`;
  const learningResource = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: set.title,
    description: set.summary,
    url: absoluteUrl(path),
    inLanguage: "th",
    educationalLevel: set.gradeLabel,
    about: set.subject,
    timeRequired: `PT${set.minutes}M`,
    isAccessibleForFree: true,
    provider: { "@type": "Organization", name: "KruAorry", url: absoluteUrl("/") },
  };

  return (
    <div className="kru-teach">
      <TrackOnMount event="teaching_set_view" properties={{ slug: set.slug, subject: set.subject, grade: set.gradeLabel }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(learningResource) }} />
      <PublicTopBar actionHref="/resources" actionLabel="คลังสื่อ" />

      <main className="kru-teach__main">
        <Link href="/resources" className="kru-teach__back"><ArrowLeft size={17} aria-hidden="true" />กลับไปคลังสื่อ</Link>

        <header className="kru-teach__hero">
          <p className="kru-teach__eyebrow">ชุดพร้อมสอน · {set.subject} {set.gradeLabel}</p>
          <h1>{set.title}</h1>
          <p className="kru-teach__lead">{set.summary}</p>
          <ul className="kru-teach__facts" aria-label="ข้อมูลชุดนี้">
            <li><Clock size={18} aria-hidden="true" /> 1 คาบ {set.minutes} นาที</li>
            <li><Users size={18} aria-hidden="true" /> ใช้จอเดียวได้ ไม่ต้องมีมือถือ</li>
            <li><BookOpenCheck size={18} aria-hidden="true" /> ใบงานพร้อมเฉลย {set.worksheet.rows.length} คำ</li>
          </ul>
          <nav className="kru-teach__jump" aria-label="ไปยังส่วนต่าง ๆ">
            <a href="#play" className="kru-btn kru-btn--primary kru-btn--lg">เปิดเกมหน้าห้อง<ArrowRight size={18} aria-hidden="true" /></a>
            <Link href={worksheetHref} className="kru-btn kru-btn--secondary kru-btn--lg"><Printer size={18} aria-hidden="true" />พิมพ์ใบงานพร้อมเฉลย</Link>
            <a href="#plan" className="kru-teach__textlink">ดูลำดับการสอน</a>
          </nav>
        </header>

        <section className="kru-teach__section" id="play" aria-labelledby="teach-play-title">
          <div className="kru-teach__heading">
            <h2 id="teach-play-title">เปิดเล่นบนจอได้ทันที</h2>
            <p>ไม่ต้องสมัคร ไม่ต้องใช้มือถือ เลือกชุดคำถาม แล้วเลือกแบบการเล่น</p>
          </div>
          <TeachPlay slug={set.slug} questionSets={set.questionSets} authenticated={viewer.authenticated} />
        </section>

        <div className="kru-teach__columns">
          <section className="kru-teach__section kru-card kru-teach__card" id="plan" aria-labelledby="teach-plan-title">
            <h2 id="teach-plan-title">ลำดับการสอน {set.minutes} นาที</h2>
            <ol className="kru-teach__steps">
              {set.steps.map((step) => (
                <li key={step.title}>
                  <span className="kru-teach__minutes">{step.minutes} นาที</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.detail}</p>
                    <p className="kru-teach__tools">{step.tools.map((tool) => <span key={tool}>{TOOL_LABEL[tool]}</span>)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <aside className="kru-teach__side">
            <section className="kru-card kru-teach__card" aria-labelledby="teach-goals-title">
              <h2 id="teach-goals-title">จุดประสงค์</h2>
              <ul className="kru-teach__list">{set.objectives.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
            <section className="kru-card kru-teach__card" aria-labelledby="teach-materials-title">
              <h2 id="teach-materials-title">อุปกรณ์</h2>
              <ul className="kru-teach__list">{set.materials.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          </aside>
        </div>

        <section className="kru-teach__section kru-card kru-teach__card" id="worksheet" aria-labelledby="teach-sheet-title">
          <div className="kru-teach__sheet-head">
            <div>
              <h2 id="teach-sheet-title">ใบงาน: {set.worksheet.title}</h2>
              <p>{set.worksheet.instructions} · {set.worksheet.rows.length} คำ · พิมพ์ A4 ได้ทั้งใบงานและเฉลย</p>
            </div>
            <div className="kru-teach__sheet-actions">
              <Link href={worksheetHref} className="kru-btn kru-btn--primary"><Printer size={18} aria-hidden="true" />พิมพ์ใบงาน</Link>
              <Link href={`${worksheetHref}?answers=1`} className="kru-btn kru-btn--secondary">ดูเฉลย</Link>
            </div>
          </div>
          <div className="kru-teach__sheet-preview">
            <table>
              <thead><tr><th>ที่</th><th>คำศัพท์</th><th>คำอ่าน</th><th>ประเภทของคำ</th><th>ความหมาย</th></tr></thead>
              <tbody>
                {set.worksheet.rows.slice(0, 4).map((row, index) => (
                  <tr key={row.word}><td>{index + 1}</td><td lang="en">{row.word}</td><td /><td /><td /></tr>
                ))}
              </tbody>
            </table>
            <p className="kru-teach__sheet-more">…และอีก {set.worksheet.rows.length - 4} คำ · คำใบ้: {Object.values(WORD_TYPE_LABEL).join(", ")}</p>
          </div>
        </section>

        {games.length > 0 && (
          <section className="kru-teach__section" aria-labelledby="teach-games-title">
            <div className="kru-teach__heading">
              <h2 id="teach-games-title">เกมในคลังที่สอนเรื่องนี้</h2>
              <p>ใช้อธิบายตอนสอน หรือให้เด็กฝึกต่อหลังทำใบงาน</p>
            </div>
            <div className="kru-teach__games">
              {games.map((game) => (
                <ResourceCard
                  key={game.id}
                  headingLevel={3}
                  title={game.title}
                  description={game.description}
                  meta={game.meta}
                  category={game.category}
                  deliveryMode={game.deliveryMode}
                  gradeLevels={game.gradeLevels}
                  requiredPlanNames={game.requiredPlanNames}
                  accessTier={accessTier(game.accessMode)}
                  coverImageUrl={game.coverImageUrl}
                  isNew={game.isNew}
                  trialAvailable={game.trialAvailable}
                  locked={publicResourceAction(game, viewer).locked}
                  href={resourceHref(game)}
                />
              ))}
            </div>
            {anyPro && (
              <p className="kru-teach__pro">
                เกมเต็มทั้ง 3 เกมใช้ได้กับ <b>{PLAN_CARD_COPY.teacher.title} {PLAN_CARD_COPY.teacher.price}</b> · ใบงาน เฉลย และเกมบนจอในหน้านี้ใช้ฟรี{" "}
                <Link href="/membership">ดูสิทธิ์สมาชิก</Link>
              </p>
            )}
          </section>
        )}

        <section className="kru-teach__section kru-card kru-teach__card" aria-labelledby="teach-onescreen-title">
          <h2 id="teach-onescreen-title">ห้องที่เด็กไม่มีมือถือ</h2>
          <ul className="kru-teach__list">{set.oneScreenTips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
          <p className="kru-teach__note">ตัวสุ่มชื่อและตัวแบ่งทีมอยู่ใน <Link href="/app/live">สร้างเกมเอง › เครื่องมือในห้องเรียน</Link> (สมัครฟรี)</p>
        </section>
      </main>
    </div>
  );
}
