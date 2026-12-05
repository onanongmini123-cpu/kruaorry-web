import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { EnglishOffer } from "@/components/LangSwitch";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { FilterSheet, ResourceCard } from "@/components/ui";
import {
  ACCESS_FILTER_OPTIONS,
  activeFilterCount,
  filterDiscoveredResources,
  normalizeDiscoveryFilters,
  resourceDiscoveryHref,
  type ResourceAccessFilter,
} from "@/lib/resourceDiscovery";
import { RESOURCE_GRADE_OPTIONS, formatResourceGradesEn } from "@/lib/resourceGrades";
import { DELIVERY_TYPE_LABEL_EN, RESOURCE_TYPE_OPTIONS, type ResourceTypeFilter } from "@/lib/resourceMeta";
import { publicFreeAccountAction } from "@/lib/publicAuthState";
import { ACCESS_TIER_LABEL_EN, accessTier } from "@/lib/resourceAccess";
import { inEnglish } from "@/lib/resourceEnglish";
import { resourceHrefEn } from "@/lib/resourceUrl";
import { ENGLISH_MEMBER_HOME } from "@/lib/authReturnPath";
import { publicResourceAction, resourceHref } from "./catalog";
import { loadPublicResources, loadPublicResourceViewer } from "./data";
import "./library.css";

export type SearchParams = Promise<{
  q?: string | string[];
  category?: string | string[];
  grade?: string | string[];
  access?: string | string[];
  type?: string | string[];
}>;

export function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value ?? "").trim().slice(0, 100);
}


const TH = {
  eyebrow: "คลังสื่อสำหรับครูไทย",
  title: "เลือกสื่อที่ตรงกับชั้นเรียน ก่อนเปิดใช้หรือสมัครสมาชิก",
  lead: "ดูภาพปก รายละเอียด และวิชาของสื่อที่เผยแพร่จริงได้ฟรี ป้าย “ใช้ฟรี” เปิดได้ทันที “สมาชิกฟรี” ใช้บัญชีฟรี และ “Teacher Pro” สำหรับสมาชิกแพ็ก Teacher Pro",
  counts: (all: number, free: number) => `สื่อพร้อมดู ${all} รายการ · ใช้ฟรีทันที ${free} รายการ`,
  games: "🤝 เกมจากเพื่อนครู · เลือกเกม แล้วกดเล่นได้เลย",
  formLabel: "ค้นหาและกรองคลังสื่อ",
  search: "ค้นหาสื่อ",
  placeholder: "พิมพ์วิชา ระดับชั้น หรือเรื่องที่ต้องการ",
  grade: "ระดับชั้น",
  allGrades: "ทุกระดับชั้น",
  everyGrade: "สื่อที่ใช้ได้ทุกระดับ",
  subject: "วิชา",
  allSubjects: "ทุกวิชา",
  type: "ประเภท",
  access: "สิทธิ์การใช้งาน",
  apply: "ดูผลลัพธ์",
  submit: "ค้นหา",
  unavailable: "ยังโหลดคลังสื่อไม่ได้",
  unavailableNote: "ไม่สามารถโหลดข้อมูลได้ในขณะนี้ กรุณาลองอีกครั้ง",
  retry: "ลองใหม่",
  empty: "ทีมงานกำลังเตรียมสื่อชุดใหม่",
  emptyNote: "ยังไม่มีสื่อที่เปิดให้ใช้ในขณะนี้ สมัครสมาชิกฟรีไว้ก่อน แล้วกลับมาดูใหม่ได้เลย",
  noMatch: "ยังไม่พบสื่อที่ตรงกับที่ค้นหา",
  noMatchNote: "ลองพิมพ์ให้สั้นลง ใช้ชื่อวิชา หรือเลือกทุกระดับชั้นและทุกประเภท หรือเริ่มจากหมวดเหล่านี้",
  freeChip: "สื่อที่ใช้ฟรี",
  clearAll: "ล้างตัวกรองทั้งหมด",
  found: (n: number) => `พบ ${n} รายการ`,
  clear: "ล้างตัวกรอง",
};

const EN: typeof TH = {
  eyebrow: "Teaching resource library",
  title: "Find resources for your class before you open them or sign up",
  lead: "See the cover, details and subject of every published resource for free. “Free” opens right away, “Free account” needs a free account, and “Teacher Pro” is for Teacher Pro members.",
  counts: (all: number, free: number) => `${all} resources to browse · ${free} free right away`,
  games: "🤝 Teacher Games · pick a game and play right away",
  formLabel: "Search and filter the library",
  search: "Search resources",
  placeholder: "Search a subject, grade or topic",
  grade: "Grade",
  allGrades: "All grades",
  everyGrade: "For every grade",
  subject: "Subject",
  allSubjects: "All subjects",
  type: "Type",
  access: "Access",
  apply: "Show results",
  submit: "Search",
  unavailable: "The library could not be loaded",
  unavailableNote: "The data can't be loaded right now. Please try again.",
  retry: "Try again",
  empty: "A new set of resources is on its way",
  emptyNote: "There are no resources open yet. Sign up free for now and come back soon.",
  noMatch: "Nothing matches your search yet",
  noMatchNote: "Try a shorter word or a subject, choose all grades and all types, or start from one of these.",
  freeChip: "Free resources",
  clearAll: "Clear all filters",
  found: (n: number) => `${n} ${n === 1 ? "resource" : "resources"} found`,
  clear: "Clear filters",
};

const RESOURCE_TYPE_OPTIONS_EN: typeof RESOURCE_TYPE_OPTIONS = [
  { value: "all", label: "All types" },
  { value: "online", label: DELIVERY_TYPE_LABEL_EN.web_app },
  { value: "template", label: DELIVERY_TYPE_LABEL_EN.google_template },
  { value: "form", label: DELIVERY_TYPE_LABEL_EN.google_form },
  { value: "file", label: DELIVERY_TYPE_LABEL_EN.file_download },
];

const ACCESS_FILTER_OPTIONS_EN: typeof ACCESS_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "free", label: ACCESS_TIER_LABEL_EN.free },
  { value: "member", label: ACCESS_TIER_LABEL_EN.member },
  { value: "pro", label: ACCESS_TIER_LABEL_EN.pro },
];

function gradeOptionEn(value: string): string {
  return value === "vocational" ? "Vocational" : formatResourceGradesEn([value]);
}

/**
 * The resource library, in Thai (/resources) or English (/en/resources, เว็บ 2 ภาษา 5 ธ.ค. 2569).
 * The Thai page shows exactly what it showed before; the English one shows each resource's English
 * text where there is some (an "In Thai" tag where there is none) and English labels.
 */
export async function ResourceLibrary({ params, lang }: { params: Awaited<SearchParams>; lang: "th" | "en" }) {
  const en = lang === "en";
  const base = en ? "/en/resources" : "/resources";
  const filters = normalizeDiscoveryFilters({
    query: first(params.q),
    category: first(params.category),
    grade: first(params.grade),
    access: first(params.access) as ResourceAccessFilter,
    type: first(params.type) as ResourceTypeFilter,
  });
  const [loaded, viewer] = await Promise.all([loadPublicResources(), loadPublicResourceViewer()]);
  const result = en ? { ...loaded, resources: loaded.resources.map((item) => inEnglish(item)) } : { ...loaded, resources: loaded.resources.map((item) => ({ ...item, inThai: false })) };
  const categories = [...new Set(result.resources.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, en ? "en" : "th"));
  const visible = filterDiscoveredResources(result.resources, filters);
  const freeCount = result.resources.filter((item) => accessTier(item.accessMode) === "free").length;
  const narrowing = activeFilterCount(filters);
  const hasFilters = Boolean(filters.query) || narrowing > 0;
  const accountAction = en
    ? viewer.authenticated ? { href: ENGLISH_MEMBER_HOME, label: "My games" } : { href: "/en/login?mode=signup", label: "Sign up free" }
    : publicFreeAccountAction(viewer.authenticated ? "member" : "guest")!;
  const t = en ? EN : TH;

  return (
    <div style={{ minHeight: "100vh", background: "var(--surface-page)" }}>
      <PublicTopBar
        actionHref={accountAction.href}
        actionLabel={accountAction.label}
        lang={{ current: lang, thHref: resourceDiscoveryHref("/resources", filters), enHref: resourceDiscoveryHref("/en/resources", filters), label: en ? "Language" : "ภาษา" }}
      />
      {!en && <EnglishOffer enHref={resourceDiscoveryHref("/en/resources", filters)} />}

      <main>
        {result.status === "ready" && hasFilters && (
          <TrackOnMount
            event="search"
            properties={{
              source: "library",
              query_length: filters.query.length,
              filters_count: narrowing,
              results_count: visible.length,
            }}
          />
        )}
        <section style={{ background: "var(--wash-hero)" }}>
          <div style={{ maxWidth: "var(--container-max)", margin: "auto", padding: "var(--sp-10) var(--sp-5)" }}>
            <p style={{ fontSize: "var(--fs-14)", color: "var(--text-link)", fontWeight: "var(--fw-bold)" }}>{t.eyebrow}</p>
            <h1 style={{ fontSize: "clamp(2rem, 5vw, var(--fs-44))", maxWidth: 680, marginTop: "var(--sp-3)" }}>{t.title}</h1>
            <p style={{ fontSize: "var(--fs-18)", color: "var(--text-body)", maxWidth: 670, marginTop: "var(--sp-4)" }}>{t.lead}</p>
            {result.status === "ready" && result.resources.length > 0 && <p style={{ marginTop: "var(--sp-5)", color: "var(--text-muted)" }}>{t.counts(result.resources.length, freeCount)}</p>}
            <p style={{ marginTop: "var(--sp-4)" }}>
              <Link href={en ? "/en/games" : "/games"} className="kru-home-gameslink" style={{ whiteSpace: "normal" }}>{t.games}</Link>
            </p>
          </div>
        </section>

        <section style={{ maxWidth: "var(--container-max)", margin: "auto", padding: "var(--sp-8) var(--sp-5) var(--sp-13)" }}>
          {result.status === "ready" && result.resources.length > 0 && (
            <form action={base} method="get" className="kru-lib-filters" role="search" aria-label={t.formLabel}>
              <label className="kru-lib-field kru-lib-search">
                {t.search}
                <input className="kru-input" name="q" type="search" defaultValue={filters.query} placeholder={t.placeholder} maxLength={100} />
              </label>
              <FilterSheet id="library-filters" activeCount={narrowing} lang={lang}>
                <label className="kru-lib-field">
                  {t.grade}
                  <select className="kru-select" name="grade" defaultValue={filters.grade}>
                    <option value="">{t.allGrades}</option>
                    {RESOURCE_GRADE_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>{item.value === "all" ? t.everyGrade : en ? gradeOptionEn(item.value) : item.label}</option>
                    ))}
                  </select>
                </label>
                <label className="kru-lib-field">
                  {t.subject}
                  <select className="kru-select" name="category" defaultValue={filters.category}>
                    <option value="">{t.allSubjects}</option>
                    {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="kru-lib-field">
                  {t.type}
                  <select className="kru-select" name="type" defaultValue={filters.type}>
                    {(en ? RESOURCE_TYPE_OPTIONS_EN : RESOURCE_TYPE_OPTIONS).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label className="kru-lib-field">
                  {t.access}
                  <select className="kru-select" name="access" defaultValue={filters.access}>
                    {(en ? ACCESS_FILTER_OPTIONS_EN : ACCESS_FILTER_OPTIONS).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <button type="submit" className="kru-btn kru-btn--primary kru-filter-sheet__apply">{t.apply}</button>
              </FilterSheet>
              <button type="submit" className="kru-btn kru-btn--primary kru-lib-submit"><Search size={18} aria-hidden="true" />{t.submit}</button>
            </form>
          )}

          {result.status === "unavailable" ? (
            <div role="status" className="kru-card kru-lib-empty">
              <BookOpen size={32} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
              <h2 style={{ fontSize: "var(--fs-24)" }}>{t.unavailable}</h2>
              <p style={{ color: "var(--text-muted)" }}>{t.unavailableNote}</p>
              <Link href={base} className="kru-btn kru-btn--primary">{t.retry}</Link>
            </div>
          ) : result.resources.length === 0 ? (
            <div role="status" className="kru-card kru-lib-empty">
              <BookOpen size={32} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
              <h2 style={{ fontSize: "var(--fs-24)" }}>{t.empty}</h2>
              <p style={{ color: "var(--text-muted)" }}>{t.emptyNote}</p>
              <Link href={accountAction.href} className="kru-btn kru-btn--primary">{accountAction.label}</Link>
            </div>
          ) : visible.length === 0 ? (
            <div role="status" className="kru-card kru-lib-empty">
              <Search size={32} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
              <h2 style={{ fontSize: "var(--fs-24)" }}>{t.noMatch}</h2>
              <p style={{ color: "var(--text-muted)", maxWidth: 480 }}>{t.noMatchNote}</p>
              <div className="kru-lib-empty__chips">
                <Link className="kru-btn kru-btn--secondary kru-btn--sm" href={resourceDiscoveryHref(base, { access: "free" })}>{t.freeChip}</Link>
                {categories.slice(0, 6).map((item) => (
                  <Link key={item} className="kru-btn kru-btn--secondary kru-btn--sm" href={resourceDiscoveryHref(base, { category: item })}>{item}</Link>
                ))}
              </div>
              <Link href={base} className="kru-lib-clear">{t.clearAll}</Link>
            </div>
          ) : (
            <>
              <div className="kru-lib-summary">
                <p role="status">{t.found(visible.length)}</p>
                {hasFilters && <Link href={base} className="kru-lib-clear">{t.clear}</Link>}
              </div>
              <div className="kru-lib-grid">
                {visible.map((item, index) => (
                  <ResourceCard
                    headingLevel={2}
                    key={item.id}
                    title={item.title}
                    description={item.description}
                    meta={item.meta}
                    category={item.category}
                    deliveryMode={item.deliveryMode}
                    gradeLevels={item.gradeLevels}
                    requiredPlanNames={item.requiredPlanNames}
                    accessTier={accessTier(item.accessMode)}
                    coverImageUrl={item.coverImageUrl}
                    isNew={item.isNew}
                    trialAvailable={item.trialAvailable}
                    locked={publicResourceAction(item, viewer).locked}
                    href={en ? resourceHrefEn(item) : resourceHref(item)}
                    priority={index < 4}
                    lang={lang}
                    inThai={item.inThai}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
