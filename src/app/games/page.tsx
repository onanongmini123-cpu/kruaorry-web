import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { Mascot } from "@/components/Mascot";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { LIBRARY_GRADES, LIBRARY_SUBJECTS, SUBJECT_INFO, gradeLabel, type LibraryCard } from "@/lib/liveQuizLibrary";
import { loadLibraryList } from "./data";
import { LibraryCardView } from "./LibraryCardView";
import { LIBRARY_PAGE_SIZE, isBrowsing, libraryHref, readLibraryParams, type LibraryParams } from "./libraryParams";
import "./games.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "เกมจากเพื่อนครู — ชุดคำถามที่ครูแชร์ เปิดเล่นบนจอได้ทันที",
  description: "ชุดคำถามจากเพื่อนครูทั่วประเทศ ไทย อังกฤษ คณิต วิทย์ สังคม ศิลปะ เลือกแล้วเปิดเล่นบนจอได้ทันที กล่องปริศนา วงล้อ บัตรคำ จับคู่ พิมพ์เป็นใบงานได้",
  alternates: { canonical: "/games" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function Hero({ params }: { params: LibraryParams }) {
  return (
    <section className="kru-fg-hero">
      <Mascot size={64} decorative />
      <div>
        <h1>เกมจากเพื่อนครู</h1>
        <p>เพื่อนครูทำแล้ว เราเปิดเล่นได้เลย</p>
      </div>
      <form className="kru-fg-search" action="/games" method="get" role="search">
        <Search size={18} aria-hidden="true" />
        <input type="search" name="q" defaultValue={params.q} maxLength={60} placeholder="วันนี้สอนเรื่องอะไรดี?" aria-label="ค้นหาชุดคำถาม" />
        {params.subject ? <input type="hidden" name="subject" value={params.subject} /> : null}
        {params.grade ? <input type="hidden" name="grade" value={params.grade} /> : null}
        <button type="submit" className="kru-fg-search__go">ค้นหา</button>
      </form>
    </section>
  );
}

function SubjectTiles({ params }: { params: LibraryParams }) {
  return (
    <nav className="kru-fg-tiles" aria-label="เลือกวิชา">
      <Link href={libraryHref({ ...params, subject: null, page: 1 })} className={`kru-fg-tile kru-fg-bg-ink${params.subject === null ? " is-on" : ""}`} aria-current={params.subject === null ? "page" : undefined}>
        <span aria-hidden="true">🌈</span>ทั้งหมด
      </Link>
      {LIBRARY_SUBJECTS.map((subject) => {
        const info = SUBJECT_INFO[subject];
        const on = params.subject === subject;
        return (
          <Link key={subject} href={libraryHref({ ...params, subject: on ? null : subject, page: 1 })} className={`kru-fg-tile kru-fg-bg-${info.tone}${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined}>
            <span aria-hidden="true">{info.pic}</span>{info.th}
          </Link>
        );
      })}
    </nav>
  );
}

function GradeChips({ params }: { params: LibraryParams }) {
  return (
    <nav className="kru-fg-chiprow" aria-label="เลือกชั้น">
      <Link href={libraryHref({ ...params, grade: null, page: 1 })} className={params.grade === null ? "is-on" : ""}>ทุกชั้น</Link>
      {LIBRARY_GRADES.map((grade) => (
        <Link key={grade} href={libraryHref({ ...params, grade: params.grade === grade ? null : grade, page: 1 })} className={params.grade === grade ? "is-on" : ""}>
          {gradeLabel(grade)}
        </Link>
      ))}
    </nav>
  );
}

function ShareInvite() {
  return (
    <aside className="kru-fg-invite">
      <span aria-hidden="true">🤝</span>
      <div>
        <b>อยากแชร์ชุดคำถามของคุณครูบ้าง?</b>
        <p>สร้างชุดใน &quot;สร้างเกมเอง&quot; แล้วกด แชร์ → ส่งเข้า &quot;เกมจากเพื่อนครู&quot; ครูอรรี่จะตรวจก่อนขึ้นคลัง</p>
      </div>
      <Link href="/app/live" className="kru-btn kru-btn--primary">สร้างเกมเอง</Link>
    </aside>
  );
}

function Grid({ cards }: { cards: LibraryCard[] }) {
  return (
    <div className="kru-fg-grid">
      {cards.map((card) => <LibraryCardView key={card.code} card={card} />)}
    </div>
  );
}

function Unavailable({ missing }: { missing: boolean }) {
  return (
    <div className="kru-fg-empty">
      <Mascot size={72} decorative />
      <p>{missing ? "คลัง \"เกมจากเพื่อนครู\" กำลังจะเปิดเร็ว ๆ นี้" : "โหลดคลังไม่สำเร็จ ลองรีเฟรชอีกครั้ง"}</p>
      <Link href="/app/live" className="kru-btn kru-btn--primary">สร้างเกมเอง</Link>
    </div>
  );
}

async function Home({ params }: { params: LibraryParams }) {
  const [week, newest] = await Promise.all([
    loadLibraryList({ sort: "week", limit: 10 }),
    loadLibraryList({ sort: "new", limit: 12 }),
  ]);
  if (newest.state !== "ok") return <Unavailable missing={newest.state === "missing"} />;
  const popular = week.state === "ok" ? week.value.cards.filter((card) => card.weekPlays > 0) : [];
  if (newest.value.cards.length === 0) {
    return (
      <>
        <div className="kru-fg-empty">
          <Mascot size={72} decorative />
          <p>ยังไม่มีชุดในคลัง เป็นคนแรกที่แชร์ให้เพื่อนครูไหมคะ?</p>
        </div>
        <ShareInvite />
      </>
    );
  }
  return (
    <>
      {popular.length > 0 && (
        <section aria-labelledby="lib-popular">
          <h2 id="lib-popular" className="kru-fg-h2">🔥 ยอดนิยมสัปดาห์นี้</h2>
          <div className="kru-fg-rail">
            {popular.map((card, index) => <LibraryCardView key={card.code} card={card} rank={index + 1} compact />)}
          </div>
        </section>
      )}
      <section aria-labelledby="lib-new">
        <div className="kru-fg-headrow">
          <h2 id="lib-new" className="kru-fg-h2">✨ ใหม่ล่าสุด</h2>
          <Link href={libraryHref({ ...params, sort: "new" })} className="kru-fg-more">ดูทั้งหมด <ChevronRight size={16} aria-hidden="true" /></Link>
        </div>
        <Grid cards={newest.value.cards} />
      </section>
      <ShareInvite />
    </>
  );
}

async function Results({ params }: { params: LibraryParams }) {
  const result = await loadLibraryList({
    query: params.q,
    subject: params.subject,
    grade: params.grade,
    sort: params.sort,
    limit: LIBRARY_PAGE_SIZE,
    offset: (params.page - 1) * LIBRARY_PAGE_SIZE,
  });
  if (result.state !== "ok") return <Unavailable missing={result.state === "missing"} />;
  const { cards, total } = result.value;
  const pages = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE));
  return (
    <section aria-labelledby="lib-results">
      <div className="kru-fg-headrow">
        <h2 id="lib-results" className="kru-fg-h2">
          {params.q ? `ผลค้นหา "${params.q}"` : "ชุดคำถามทั้งหมด"} <small>{total} ชุด</small>
        </h2>
        <div className="kru-fg-seg" role="group" aria-label="เรียงลำดับ">
          <Link href={libraryHref({ ...params, sort: "new", page: 1 })} className={params.sort === "new" ? "is-on" : ""}>ใหม่ล่าสุด</Link>
          <Link href={libraryHref({ ...params, sort: "popular", page: 1 })} className={params.sort === "popular" ? "is-on" : ""}>ยอดนิยม</Link>
        </div>
      </div>
      {cards.length === 0 ? (
        <div className="kru-fg-empty kru-fg-empty--small">
          <p>ยังไม่มีชุดที่ตรงกับที่เลือก ลองเปลี่ยนวิชา ชั้น หรือคำค้นดูนะคะ</p>
          <Link href="/games" className="kru-btn kru-btn--secondary">ดูทั้งหมด</Link>
        </div>
      ) : (
        <Grid cards={cards} />
      )}
      {pages > 1 && (
        <nav className="kru-fg-pager" aria-label="หน้า">
          {params.page > 1 ? <Link href={libraryHref({ ...params, page: params.page - 1 })} className="kru-btn kru-btn--secondary"><ChevronLeft size={16} aria-hidden="true" /> ก่อนหน้า</Link> : <span />}
          <span>หน้า {params.page} / {pages}</span>
          {params.page < pages ? <Link href={libraryHref({ ...params, page: params.page + 1 })} className="kru-btn kru-btn--secondary">ถัดไป <ChevronRight size={16} aria-hidden="true" /></Link> : <span />}
        </nav>
      )}
      <ShareInvite />
    </section>
  );
}

export default async function GamesPage({ searchParams }: Props) {
  const raw = await searchParams;
  const params = readLibraryParams(raw);
  const browsing = isBrowsing(raw);
  return (
    <div className="kru-fg">
      <TrackOnMount event="library_view" properties={{ filtered: browsing }} />
      <PublicTopBar actionHref="/app/live" actionLabel="สร้างเกมเอง" />
      <main className="kru-fg__main">
        <Hero params={params} />
        <SubjectTiles params={params} />
        <GradeChips params={params} />
        {browsing ? <Results params={params} /> : <Home params={params} />}
      </main>
    </div>
  );
}
