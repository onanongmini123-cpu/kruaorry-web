import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { TrialInvite } from "@/components/TrialInvite";
import { EnglishOffer } from "@/components/LangSwitch";
import { Mascot } from "@/components/Mascot";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { LIBRARY_GRADES, LIBRARY_SUBJECTS, SUBJECT_INFO, gradeLabel, type LibraryCard } from "@/lib/liveQuizLibrary";
import { libraryText, type LibraryText } from "@/lib/libraryText";
import { libraryHomePath } from "@/lib/libraryShare";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import type { LiveLang } from "@/lib/liveQuizText";
import { loadLibraryList } from "./data";
import { LibraryCardView } from "./LibraryCardView";
import { LIBRARY_PAGE_SIZE, isBrowsing, libraryHref, readLibraryParams, type LibraryParams } from "./libraryParams";
import { ONET_P6_PATH } from "@/lib/onetP6";
import "./games.css";

/*
 * The "เกมจากเพื่อนครู" library home: /games in Thai, /en/games in English (ครูเลือก 5 ธ.ค.).
 * Both pages are this one component with a different language.
 */

type Raw = Record<string, string | string[] | undefined>;

const LANGUAGES = { th: "/games", en: "/en/games", "x-default": "/games" };

export function libraryHomeMetadata(lang: LiveLang): Metadata {
  const t = libraryText(lang);
  const metadata: Metadata = {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: libraryHomePath(lang), languages: LANGUAGES },
  };
  if (lang === "en") {
    metadata.openGraph = { type: "website", locale: "en_US", siteName: "KruAorry", title: t.metaTitle, description: t.metaDescription, url: libraryHomePath(lang), images: [DEFAULT_SHARE_IMAGE] };
  }
  return metadata;
}

/**
 * The English library lists the sets written in English (084, ครูเลือก 5 ธ.ค.); the Thai library
 * keeps every set, English ones included, as Thai teachers use those too.
 */
function onlyLang(lang: LiveLang): "en" | null {
  return lang === "en" ? "en" : null;
}

interface Shared {
  params: LibraryParams;
  lang: LiveLang;
  t: LibraryText;
}

function Hero({ params, lang, t }: Shared) {
  return (
    <section className="kru-fg-hero">
      <Mascot size={64} decorative />
      <div>
        <h1>{t.libraryName}</h1>
        <p>{t.tagline}</p>
      </div>
      <form className="kru-fg-search" action={libraryHomePath(lang)} method="get" role="search">
        <Search size={18} aria-hidden="true" />
        <input type="search" name="q" defaultValue={params.q} maxLength={60} placeholder={t.searchPlaceholder} aria-label={t.searchLabel} />
        {params.subject ? <input type="hidden" name="subject" value={params.subject} /> : null}
        {params.grade ? <input type="hidden" name="grade" value={params.grade} /> : null}
        <button type="submit" className="kru-fg-search__go">{t.search}</button>
      </form>
    </section>
  );
}

function SubjectTiles({ params, lang, t }: Shared) {
  // Thai-language lessons are for Thai classrooms: the English page leaves that tile out.
  const subjects = lang === "en" ? LIBRARY_SUBJECTS.filter((subject) => subject !== "thai") : LIBRARY_SUBJECTS;
  return (
    <nav className="kru-fg-tiles" aria-label={t.subjectNav}>
      <Link href={libraryHref({ ...params, subject: null, page: 1 }, lang)} className={`kru-fg-tile kru-fg-bg-ink${params.subject === null ? " is-on" : ""}`} aria-current={params.subject === null ? "page" : undefined}>
        <span aria-hidden="true">🌈</span>{t.allSubjects}
      </Link>
      {subjects.map((subject) => {
        const info = SUBJECT_INFO[subject];
        const on = params.subject === subject;
        return (
          <Link key={subject} href={libraryHref({ ...params, subject: on ? null : subject, page: 1 }, lang)} className={`kru-fg-tile kru-fg-bg-${info.tone}${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined}>
            <span aria-hidden="true">{info.pic}</span>{info[lang]}
          </Link>
        );
      })}
    </nav>
  );
}

function GradeChips({ params, lang, t }: Shared) {
  return (
    <nav className="kru-fg-chiprow" aria-label={t.gradeNav}>
      <Link href={libraryHref({ ...params, grade: null, page: 1 }, lang)} className={params.grade === null ? "is-on" : ""}>{t.allGrades}</Link>
      {LIBRARY_GRADES.map((grade) => (
        <Link key={grade} href={libraryHref({ ...params, grade: params.grade === grade ? null : grade, page: 1 }, lang)} className={params.grade === grade ? "is-on" : ""}>
          {gradeLabel(grade, lang)}
        </Link>
      ))}
    </nav>
  );
}

function ShareInvite({ t }: { t: LibraryText }) {
  return (
    <aside className="kru-fg-invite">
      <span aria-hidden="true">🤝</span>
      <div>
        <b>{t.inviteTitle}</b>
        <p>{t.inviteText}</p>
      </div>
      <Link href="/app/live" className="kru-btn kru-btn--primary">{t.makeOwn}</Link>
    </aside>
  );
}

function Grid({ cards, lang }: { cards: LibraryCard[]; lang: LiveLang }) {
  return (
    <div className="kru-fg-grid">
      {cards.map((card) => <LibraryCardView key={card.code} card={card} lang={lang} />)}
    </div>
  );
}

function Unavailable({ missing, t }: { missing: boolean; t: LibraryText }) {
  return (
    <div className="kru-fg-empty">
      <Mascot size={72} decorative />
      <p>{missing ? t.libraryMissing : t.libraryFailed}</p>
      <Link href="/app/live" className="kru-btn kru-btn--primary">{t.makeOwn}</Link>
    </div>
  );
}

async function Home({ params, lang, t }: Shared) {
  const [week, newest] = await Promise.all([
    loadLibraryList({ sort: "week", limit: 10, lang: onlyLang(lang) }),
    loadLibraryList({ sort: "new", limit: 12, lang: onlyLang(lang) }),
  ]);
  if (newest.state !== "ok") return <Unavailable missing={newest.state === "missing"} t={t} />;
  const popular = week.state === "ok" ? week.value.cards.filter((card) => card.weekPlays > 0) : [];
  if (newest.value.cards.length === 0) {
    return (
      <>
        <div className="kru-fg-empty">
          <Mascot size={72} decorative />
          <p>{t.libraryEmpty}</p>
        </div>
        <ShareInvite t={t} />
      </>
    );
  }
  return (
    <>
      {popular.length > 0 && (
        <section aria-labelledby="lib-popular">
          <h2 id="lib-popular" className="kru-fg-h2">{t.popular}</h2>
          <div className="kru-fg-rail">
            {popular.map((card, index) => <LibraryCardView key={card.code} card={card} rank={index + 1} compact lang={lang} />)}
          </div>
        </section>
      )}
      <section aria-labelledby="lib-new">
        <div className="kru-fg-headrow">
          <h2 id="lib-new" className="kru-fg-h2">{t.newest}</h2>
          <Link href={libraryHref({ ...params, sort: "new" }, lang)} className="kru-fg-more">{t.seeAll} <ChevronRight size={16} aria-hidden="true" /></Link>
        </div>
        <Grid cards={newest.value.cards} lang={lang} />
      </section>
      <ShareInvite t={t} />
    </>
  );
}

async function Results({ params, lang, t }: Shared) {
  const result = await loadLibraryList({
    query: params.q,
    subject: params.subject,
    grade: params.grade,
    sort: params.sort,
    limit: LIBRARY_PAGE_SIZE,
    offset: (params.page - 1) * LIBRARY_PAGE_SIZE,
    lang: onlyLang(lang),
  });
  if (result.state !== "ok") return <Unavailable missing={result.state === "missing"} t={t} />;
  const { cards, total } = result.value;
  const pages = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE));
  return (
    <section aria-labelledby="lib-results">
      <div className="kru-fg-headrow">
        <h2 id="lib-results" className="kru-fg-h2">
          {params.q ? t.resultsFor(params.q) : t.allSets} <small>{t.setCount(total)}</small>
        </h2>
        <div className="kru-fg-seg" role="group" aria-label={t.sortNav}>
          <Link href={libraryHref({ ...params, sort: "new", page: 1 }, lang)} className={params.sort === "new" ? "is-on" : ""}>{t.sortNew}</Link>
          <Link href={libraryHref({ ...params, sort: "popular", page: 1 }, lang)} className={params.sort === "popular" ? "is-on" : ""}>{t.sortPopular}</Link>
        </div>
      </div>
      {cards.length === 0 ? (
        <div className="kru-fg-empty kru-fg-empty--small">
          <p>{t.noMatch}</p>
          <Link href={libraryHomePath(lang)} className="kru-btn kru-btn--secondary">{t.seeAll}</Link>
        </div>
      ) : (
        <Grid cards={cards} lang={lang} />
      )}
      {pages > 1 && (
        <nav className="kru-fg-pager" aria-label={t.pagerNav}>
          {params.page > 1 ? <Link href={libraryHref({ ...params, page: params.page - 1 }, lang)} className="kru-btn kru-btn--secondary"><ChevronLeft size={16} aria-hidden="true" /> {t.previous}</Link> : <span />}
          <span>{t.pageOf(params.page, pages)}</span>
          {params.page < pages ? <Link href={libraryHref({ ...params, page: params.page + 1 }, lang)} className="kru-btn kru-btn--secondary">{t.next} <ChevronRight size={16} aria-hidden="true" /></Link> : <span />}
        </nav>
      )}
      <ShareInvite t={t} />
    </section>
  );
}

export function LibraryHome({ raw, lang }: { raw: Raw; lang: LiveLang }) {
  const t = libraryText(lang);
  const params = readLibraryParams(raw);
  const browsing = isBrowsing(raw);
  const shared = { params, lang, t };
  // The same filters in the other language, for ไทย | English.
  const thHref = browsing ? libraryHref(params, "th") : libraryHomePath("th");
  const enHref = browsing ? libraryHref(params, "en") : libraryHomePath("en");
  return (
    <div className="kru-fg">
      <TrackOnMount event="library_view" properties={{ filtered: browsing, lang }} />
      <PublicTopBar actionHref="/app/live" actionLabel={t.makeOwn} lang={{ current: lang, thHref, enHref, label: t.langNav }} />
      {lang === "th" && <EnglishOffer />}
      <main className="kru-fg__main">
        <TrialInvite lang={lang} />
        <Hero {...shared} />
        <SubjectTiles {...shared} />
        <GradeChips {...shared} />
        {lang === "th" && params.grade === "p6" && (
          <p className="kru-fg-onet"><Link href={ONET_P6_PATH}>📝 ติว O-NET ป.6: รวมเกมติว 4 วิชา + วันสอบ</Link></p>
        )}
        {browsing ? <Results {...shared} /> : <Home {...shared} />}
      </main>
    </div>
  );
}
