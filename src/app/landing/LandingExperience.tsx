"use client";

import { type FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Gamepad2,
  Gift,
  Globe,
  Presentation,
  Search,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { Button, ResourceCard } from "@/components/ui";
import { fetchFounderCapacity, fetchPlans, fetchPublishedResources, type Plan, type Resource } from "@/lib/data";
import type { LandingData } from "@/lib/landingData";
import { createClient } from "@/lib/supabase/client";
import { filterDiscoveredResources, resourceDiscoveryHref } from "@/lib/resourceDiscovery";
import { publicCoverUrl } from "@/lib/resourceVisibility";
import type { FounderCapacity } from "@/lib/founderCapacity";
import {
  fetchMembershipSchemaReadiness,
  type MembershipSchemaReadiness,
} from "@/lib/membershipSchemaReadiness";
import { FeaturedResourceCarousel } from "@/app/landing/FeaturedResourceCarousel";
import { FreeSamplesRow, pickFreeSamples } from "@/app/landing/FreeSamplesRow";
import { PromoBanners } from "@/app/landing/PromoBanners";
import { MyHome, MyHomeSkeleton } from "@/app/landing/MyHome";
import { useViewerSummary } from "@/app/landing/useViewerSummary";
import { isNewSince, readSignedInHint, visitBaseline, writeSignedInHint } from "@/lib/myHome";
import { HomepageVideosSection } from "@/app/landing/HomepageVideosSection";
import { HomepageRankings } from "@/app/landing/HomepageRankings";
import { buildRankingRows } from "@/lib/homepageRankings";
import { PricingSection, type PricingCta } from "@/app/landing/PricingSection";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { TrackOnVisible } from "@/components/analytics/TrackOnVisible";
import { trackEvent } from "@/lib/analytics";
import { rememberLiveLang } from "@/lib/useLiveLang";
import { FREE_SIGNUP_HREF } from "@/lib/authReturnPath";
import { ACCESS_TIER_DESCRIPTION, ACCESS_TIER_LABEL, ACCESS_TIER_LABEL_EN, accessTier } from "@/lib/resourceAccess";
import { resourceHref, resourceHrefEn } from "@/lib/resourceUrl";
import { inEnglish } from "@/lib/resourceEnglish";
import { EnglishOffer, LangSwitch } from "@/components/LangSwitch";
import { ENGLISH_MEMBER_HOME } from "@/lib/authReturnPath";
import {
  initialPublicAuthState,
  observePublicAuthState,
  publicFreeAccountAction,
  publicHeaderActions,
} from "@/lib/publicAuthState";

// Four ways in. Each card is a real link (keyboard focusable, opens in the
// same tab, works without JavaScript). Destinations only use filters the
// library already understands.
const ENTRY_CARDS = [
  { icon: Gamepad2, tone: "purple", title: "เกมในห้องเรียน", desc: "เกมสนุกที่เล่นได้ทั้งห้อง ฝึกคำศัพท์ คิดเลข และอื่น ๆ", href: resourceDiscoveryHref("/resources", { query: "เกม" }) },
  { icon: Presentation, tone: "pink", title: "สื่อพร้อมสอน", desc: "เปิดใช้หรือดาวน์โหลดแล้วสอนได้เลย ไม่ต้องทำเอง", href: "/resources" },
  { icon: Wrench, tone: "blue", title: "เครื่องมือครู", desc: "จับเวลา สุ่มชื่อ จับกลุ่ม และเทมเพลต Google พร้อมใช้", href: resourceDiscoveryHref("/resources", { query: "เครื่องมือ" }) },
  { icon: Crown, tone: "gold", title: "Teacher Pro", desc: "ดูสิทธิ์และราคาของแพ็กสำหรับใช้สื่อและเกมอย่างเต็มรูปแบบ", href: "#pricing" },
  { icon: Users, tone: "green", title: "เกมจากเพื่อนครู", desc: "เกมพร้อมเล่น เปิดบนจอได้ทันที", href: "/games" },
] as const;

// The English home page (เว็บ 2 ภาษา, ครูเลือก 5 ธ.ค. 2569 "ทำตามภาพเลย"): the same page in English,
// without the Thai promo banners, the Thai videos and the prices (ครู: ราคา "ค่อยว่ากัน").
// No Teacher Pro card, since it only led to the prices.
const ENTRY_CARDS_EN = [
  { icon: Gamepad2, tone: "purple", title: "Classroom games", desc: "Fun games for the whole class: vocabulary, maths and more", href: resourceDiscoveryHref("/en/resources", { query: "game" }) },
  { icon: Presentation, tone: "pink", title: "Ready-to-teach resources", desc: "Open or download and teach straight away, nothing to make", href: "/en/resources" },
  { icon: Wrench, tone: "blue", title: "Teacher tools", desc: "Timers, name pickers, groups and ready-made Google templates", href: resourceDiscoveryHref("/en/resources", { query: "Google" }) },
  { icon: Users, tone: "green", title: "Teacher Games", desc: "Ready-to-play quiz games, on the board in seconds", href: "/en/games" },
] as const;

const ACCESS_TIER_DESCRIPTION_EN = { free: "Open right away, no sign-up", member: "Sign up free to use", pro: "For Teacher Pro members" } as const;

const EN = {
  checking: "Checking your account",
  signIn: "Log in",
  signUp: "Sign up free",
  signUpShort: "Sign up",
  myArea: "My games",
  heading: "How can Kru Aorry help today?",
  tagline: "KruAorry.com: a digital helper for teachers and parents",
  lead: "Find teaching resources, games and classroom tools. Many are free, more come with Teacher Pro",
  searchLabel: "Search resources and tools",
  searchPlaceholder: "Search a subject, grade or topic",
  search: "Search",
  tryFree: "Try free resources",
  legend: "What the labels mean",
  resultsEyebrow: "Results from the published library",
  resultsTitle: "Kru Aorry picked these for you",
  resultsQuery: (query: string) => `Search: “${query}”`,
  seeAll: "See all resources",
  searching: "Finding the right resources...",
  noMatch: "Nothing matches that search yet",
  noMatchHint: "Try a subject, a grade or a shorter word, then search again.",
  openAll: "Browse all resources",
  freeEyebrow: "Start without paying",
  freeTitle: "Try the free resources",
  freeLead: "Some open right away, and some only need a free account.",
  freeAll: "See all free resources",
  freeLoading: "Loading free resources",
  freeLoadingNote: "Kru Aorry is picking resources you can really use.",
  freeEmpty: "A new set of free resources is on its way",
  freeEmptyNote: "There are no free resources published right now. Browse the whole library or sign up for now.",
  entry: "Start from what you need",
  go: "Open",
  footer: "KruAorry: teaching resources and tools for teachers",
  terms: "Terms of use",
  privacy: "Privacy policy",
};

const ACCESS_LEGEND = ["free", "member", "pro"] as const;

type LandingResource = Resource & { isFree: boolean };

function toLandingResource(resource: Resource): LandingResource {
  const value = (resource as Resource & { gradeLevels?: unknown }).gradeLevels;
  return {
    ...resource,
    coverImageUrl: publicCoverUrl(resource.coverImageUrl),
    isFree: resource.free,
    gradeLevels: Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [],
  };
}

const isSupabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** useSyncExternalStore needs a subscribe function; the sign-in hint never changes while the page is open. */
const subscribeNothing = () => () => undefined;

const FOUNDER_REFRESH_INTERVAL_MS = 5 * 60_000;
const FOUNDER_REFRESH_MIN_GAP_MS = 60_000;

export function LandingExperience({ initial, lang = "th" }: { initial: LandingData; lang?: "th" | "en" }) {
  const en = lang === "en";
  const [plans, setPlans] = useState<Plan[]>(initial.plans);
  const [founderCapacity, setFounderCapacity] = useState<FounderCapacity | null>(initial.founderCapacity);
  const [membershipSchemaReadiness, setMembershipSchemaReadiness] = useState<MembershipSchemaReadiness>(
    initial.loaded ? initial.readiness : isSupabaseConfigured ? "checking" : "unavailable",
  );
  const [resources, setResources] = useState<Resource[]>(initial.resources);
  // Rendered on the server: when the first response already carries the data
  // there is nothing to wait for and no loading placeholder to show.
  const [samplesLoaded, setSamplesLoaded] = useState(initial.loaded || !isSupabaseConfigured);
  const [plansLoaded, setPlansLoaded] = useState(initial.loaded || !isSupabaseConfigured);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [discoveryInput, setDiscoveryInput] = useState("");
  const [discoveryQuery, setDiscoveryQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [publicAuthState, setPublicAuthState] = useState(() => initialPublicAuthState(isSupabaseConfigured));

  const isMember = publicAuthState === "member";
  const viewer = useViewerSummary(isMember);
  // A returning member sees a placeholder (not a jump) while the sign-in check runs. Everyone
  // else gets the normal cached page; the hint only exists on a browser that was signed in.
  const signedInHint = useSyncExternalStore(subscribeNothing, readSignedInHint, () => false);
  // The member's own area (ส่วนของฉัน) is still Thai, so the English page keeps the full hero instead.
  const showMySkeleton = !en && !hasSearched && (publicAuthState === "checking" ? signedInHint : isMember && viewer.status === "loading");
  const showMyHome = !en && !hasSearched && isMember && viewer.status !== "loading" && viewer.status !== "idle";
  const compactHero = !en && (isMember || (publicAuthState === "checking" && signedInHint));
  // "New since your last visit": fixed for this tab, so a reload does not clear the badges.
  const baseline = useMemo(() => (viewer.userId ? visitBaseline(viewer.userId) : null), [viewer.userId]);
  const hideAccountCta = isMember && (viewer.kind === "pro" || viewer.kind === "admin");
  const upgradeAction = isMember && viewer.kind === "free" ? { href: "/membership", label: "อัปเกรดเป็น Teacher Pro" } : null;

  const discoverableResources = useMemo(
    () => resources.map(toLandingResource).map((resource) => (
      isMember && baseline !== null ? { ...resource, isNew: isNewSince(resource.publishedAt, baseline, resource.isNew) } : resource
    )).map((resource) => (en ? inEnglish(resource) : resource)),
    [resources, isMember, baseline, en],
  );
  const cardHref = en ? resourceHrefEn : resourceHref;
  const freeSamples = useMemo(
    () => pickFreeSamples(discoverableResources),
    [discoverableResources],
  );
  const discoveryMatches = useMemo(
    () => filterDiscoveredResources(discoverableResources, { query: discoveryQuery }).slice(0, 4),
    [discoveryQuery, discoverableResources],
  );
  const discoveryResultsHref = resourceDiscoveryHref(en ? "/en/resources" : "/resources", { query: discoveryQuery });
  const headerActions = en
    ? publicAuthState === "checking" ? [] : publicAuthState === "member"
      ? [{ href: ENGLISH_MEMBER_HOME, label: EN.myArea, emphasis: "primary" as const }]
      : [{ href: "/en/login", label: EN.signIn, emphasis: "ghost" as const }, { href: "/en/login?mode=signup", label: EN.signUpShort, emphasis: "primary" as const }]
    : publicHeaderActions(publicAuthState);
  const freeAccountAction = en
    ? publicAuthState === "checking" ? null : publicAuthState === "member"
      ? { href: ENGLISH_MEMBER_HOME, label: EN.myArea }
      : { href: "/en/login?mode=signup", label: EN.signUp }
    : publicFreeAccountAction(publicAuthState);

  const handleDiscoverySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = discoveryInput.trim().slice(0, 100);
    setDiscoveryQuery(query);
    setHasSearched(true);
    trackEvent("search", {
      source: "home",
      query_length: query.length,
      results_count: filterDiscoveredResources(discoverableResources, { query }).length,
    });
  };

  const handleSignupClick = (source: string) => {
    // Only a visitor who is not signed in is starting to sign up.
    if (freeAccountAction?.href === FREE_SIGNUP_HREF) trackEvent("signup_start", { source });
    else if (en && freeAccountAction?.href === "/en/login?mode=signup") trackEvent("signup_start", { source, lang: "en" });
  };

  const handlePricingClick = (cta: PricingCta) => {
    if (cta === "free_signup") handleSignupClick("pricing");
    else trackEvent("upgrade_click", { source: "pricing", plan_id: cta === "founder_offer" ? "founder" : "teacher" });
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    return observePublicAuthState(createClient().auth, setPublicAuthState);
  }, []);

  useEffect(() => {
    if (publicAuthState === "member") writeSignedInHint(true);
    else if (publicAuthState === "guest") writeSignedInHint(false);
  }, [publicAuthState]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Server-rendered data is already in state; only fetch when it was not
    // available (outage at render time) or after an explicit retry.
    if (initial.loaded && loadAttempt === 0) return;
    let active = true;
    const supabase = createClient();
    Promise.all([
      fetchPlans(supabase),
      fetchMembershipSchemaReadiness(supabase),
      fetchFounderCapacity(supabase),
    ])
      .then(([rows, readiness, capacity]) => {
        if (!active) return;
        setPlans(rows);
        setMembershipSchemaReadiness(readiness);
        setFounderCapacity(readiness === "ready" ? capacity : null);
        setPlansLoaded(true);
      })
      .catch(() => {
        if (active) setPlansLoaded(true);
      });
    return () => { active = false; };
  }, [loadAttempt, initial.loaded]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const supabase = createClient();
    let lastRefresh = Date.now();
    const refreshFounderCapacity = () => {
      lastRefresh = Date.now();
      void fetchMembershipSchemaReadiness(supabase).then(async (readiness) => {
        if (!active) return;
        setMembershipSchemaReadiness(readiness);
        const capacity = readiness === "ready" ? await fetchFounderCapacity(supabase) : null;
        if (active) setFounderCapacity(capacity);
      });
    };
    // This is the public front page: the page is rebuilt every few minutes on
    // the server and the membership page checks the real capacity before any
    // application, so the open tab only needs a slow refresh, never while it
    // is hidden, and not on every quick tab switch.
    const timer = window.setInterval(() => {
      if (!document.hidden) refreshFounderCapacity();
    }, FOUNDER_REFRESH_INTERVAL_MS);
    const onFocus = () => {
      if (Date.now() - lastRefresh >= FOUNDER_REFRESH_MIN_GAP_MS) refreshFounderCapacity();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || initial.loaded) return;
    let active = true;
    fetchPublishedResources(createClient())
      .then((rows) => {
        if (active) setResources(rows);
      })
      .catch(() => {
        // Keep the public page usable when the catalog service is unavailable.
      })
      .finally(() => {
        if (active) setSamplesLoaded(true);
      });
    return () => { active = false; };
  }, [initial.loaded]);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <TrackOnMount event="home_view" />
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "rgba(255,255,255,0.9)",
          backdropFilter: "saturate(180%) blur(14px)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div
          className="kru-public-header__inner"
          style={{
            maxWidth: "var(--container-max)",
            margin: "0 auto",
            padding: "var(--sp-4) var(--sp-5)",
            display: "flex",
            alignItems: "center",
            gap: "var(--sp-4)",
          }}
        >
          <Mascot size={32} lang={lang} />
          <span style={{ fontFamily: "var(--font-display)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-18)", color: "var(--text-strong)" }}>
            KruAorry
          </span>
          <div className="kru-public-header__spacer" style={{ flex: 1 }} />
          {/* ปุ่ม English เล็ก ๆ (ครูเลือก 5 ธ.ค.) now opens the English home page (เว็บ 2 ภาษา); on that page it is
              ไทย | English. "เกมจากเพื่อนครู" left this bar the same day (ครูเลือก: อยู่ในเมนูพอ) — it is in the menu cards below and the member menu. */}
          {en ? (
            <span className="kru-home-langswitch">
              <LangSwitch current="en" thHref="/" enHref="/en" label="Language" shortOnPhones />
            </span>
          ) : (
            <Link href="/en" lang="en" hrefLang="en" aria-label="English" className="kru-home-englishlink" onClick={() => rememberLiveLang("en")}>
              <Globe size={16} aria-hidden="true" />
              <span className="kru-home-englishlink__full">English</span>
              <span className="kru-home-englishlink__short" aria-hidden="true">EN</span>
            </Link>
          )}
          {publicAuthState === "checking" ? (
            <span className="kru-public-auth-placeholder kru-public-auth-placeholder--header" role="status">
              <span className="kru-visually-hidden">{en ? EN.checking : "กำลังตรวจสอบบัญชีสมาชิก"}</span>
            </span>
          ) : headerActions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className={`kru-btn kru-btn--${action.emphasis} kru-btn--sm`}
              onClick={() => {
                if (action.href === FREE_SIGNUP_HREF) trackEvent("signup_start", { source: "home_header" });
                else if (en && action.href === "/en/login?mode=signup") trackEvent("signup_start", { source: "home_header", lang: "en" });
              }}
            >
              {action.label}
            </Link>
          ))}
        </div>
      </header>
      {/* A visitor from abroad on the Thai home page is offered the English one (renders nothing on the server). */}
      {!en && <EnglishOffer enHref="/en" />}

      <main style={{ flex: 1 }}>
        <section className={`kru-discovery-hero${compactHero ? " kru-discovery-hero--compact" : ""}${en ? " kru-discovery-hero--en" : ""}`}>
          <div className="kru-discovery-hero__grid">
            <div className="kru-discovery-hero__content">
              <div className="kru-discovery-hero__eyebrow">
                <Mascot size={56} lang={lang} />
                <h1>{en ? EN.heading : "วันนี้มีอะไรให้ครูอรรี่ช่วยคะ?"}</h1>
              </div>
              <p className="kru-discovery-hero__tagline">{en ? EN.tagline : "KruAorry.com ผู้ช่วยครูและผู้ปกครองในยุคดิจิทัล"}</p>
              {!compactHero && (
                <p className="kru-discovery-hero__lead">
                  {en ? EN.lead : "ค้นหาสื่อ เกม และเครื่องมือสำหรับใช้ในห้องเรียน มีทั้งแบบใช้ฟรีและสำหรับสมาชิก Teacher Pro"}
                </p>
              )}

              <form className="kru-discovery-search" role="search" onSubmit={handleDiscoverySubmit}>
                <label className="kru-visually-hidden" htmlFor="landing-discovery-search">{en ? EN.searchLabel : "ค้นหาสื่อและเครื่องมือ"}</label>
                <div className="kru-discovery-search__field">
                  <Search size={20} aria-hidden="true" />
                  <input
                    id="landing-discovery-search"
                    type="search"
                    value={discoveryInput}
                    onChange={(event) => setDiscoveryInput(event.target.value)}
                    placeholder={en ? EN.searchPlaceholder : "พิมพ์วิชา ระดับชั้น หรือเรื่องที่ต้องการ"}
                    maxLength={100}
                    autoComplete="off"
                  />
                </div>
                <Button size="lg" type="submit">{en ? EN.search : "ค้นหาสื่อและเกม"}</Button>
              </form>

              {!compactHero && (
                <>
                  <div className="kru-discovery-hero__secondary">
                    <Link href={resourceDiscoveryHref(en ? "/en/resources" : "/resources", { access: "free" })} className="kru-btn kru-btn--secondary">
                      {en ? EN.tryFree : "ลองใช้ฟรี"}
                    </Link>
                    {freeAccountAction ? (
                      <Link href={freeAccountAction.href} onClick={() => handleSignupClick("home_hero")}>{freeAccountAction.label} <ArrowRight size={16} aria-hidden="true" /></Link>
                    ) : (
                      <span className="kru-public-auth-placeholder kru-public-auth-placeholder--inline" aria-hidden="true" />
                    )}
                  </div>

                  <ul className="kru-access-legend" aria-label={en ? EN.legend : "ความหมายของป้ายสิทธิ์"}>
                    {ACCESS_LEGEND.map((tier) => (
                      <li key={tier}>
                        <strong>{en ? ACCESS_TIER_LABEL_EN[tier] : ACCESS_TIER_LABEL[tier]}</strong>
                        <span>{en ? ACCESS_TIER_DESCRIPTION_EN[tier] : ACCESS_TIER_DESCRIPTION[tier]}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

          </div>
        </section>

        {showMySkeleton && <MyHomeSkeleton />}
        {showMyHome && <MyHome summary={viewer} resources={discoverableResources} baseline={baseline} />}

        {!hasSearched && (
          <>
            {!en && <PromoBanners banners={initial.banners} />}
            <FeaturedResourceCarousel
              resources={discoverableResources}
              loading={!samplesLoaded}
              lang={lang}
            />
          </>
        )}

        {hasSearched && (
          <section aria-live="polite" className="kru-discovery-results">
            <div className="kru-discovery-results__heading">
              <div>
                <p className="kru-discovery-results__eyebrow">{en ? EN.resultsEyebrow : "ผลลัพธ์จากคลังสื่อที่เผยแพร่จริง"}</p>
                <h2>{en ? EN.resultsTitle : "ครูอรรี่เลือกมาให้แล้วค่ะ"}</h2>
                {discoveryQuery && <p>{en ? EN.resultsQuery(discoveryQuery) : <>คำค้น “{discoveryQuery}”</>}</p>}
              </div>
              <Link href={discoveryResultsHref}>{en ? EN.seeAll : "ดูสื่อทั้งหมด"} <ArrowRight size={17} aria-hidden="true" /></Link>
            </div>

            {!samplesLoaded ? (
              <p role="status" className="kru-discovery-results__status">{en ? EN.searching : "กำลังค้นหาสื่อที่เหมาะให้ค่ะ..."}</p>
            ) : discoveryMatches.length === 0 ? (
              <div role="status" className="kru-card kru-discovery-results__status">
                <strong>{en ? EN.noMatch : "ยังไม่พบสื่อตรงกับคำค้นนี้"}</strong>
                <span>{en ? EN.noMatchHint : "ลองใช้ชื่อวิชา ระดับชั้น หรือคำที่สั้นลง แล้วค้นหาอีกครั้งได้เลยค่ะ"}</span>
                <Link href={en ? "/en/resources" : "/resources"}>{en ? EN.openAll : "เปิดดูสื่อทั้งหมด"}</Link>
              </div>
            ) : (
              <div className="kru-discovery-results__grid">
                {discoveryMatches.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    title={resource.title}
                    description={resource.description}
                    meta={resource.meta}
                    category={resource.category}
                    deliveryMode={resource.affordance}
                    gradeLevels={resource.gradeLevels}
                    requiredPlanNames={resource.requiredPlanNames}
                    accessTier={accessTier(resource.accessMode)}
                    coverImageUrl={resource.coverImageUrl}
                    isNew={resource.isNew}
                    trialAvailable={resource.trialAvailable}
                    href={cardHref(resource)}
                    lang={lang}
                    inThai={"inThai" in resource ? Boolean(resource.inThai) : undefined}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        <HomepageRankings
          rows={buildRankingRows(initial.rankings, discoverableResources, lang)}
          heartCounts={initial.rankings?.heartCounts ?? {}}
          lang={lang}
        />

        <section className="kru-free-showcase">
          <div className="kru-free-showcase__heading">
            <div>
              <span className="kru-free-showcase__eyebrow"><Gift size={16} aria-hidden="true" /> {en ? EN.freeEyebrow : "เริ่มใช้ได้โดยไม่เสียค่าใช้จ่าย"}</span>
              <h2>{en ? EN.freeTitle : "ลองสื่อฟรีก่อนเลือกแพ็ก"}</h2>
              <p>{en ? EN.freeLead : "บางรายการเปิดใช้ได้ทันที และบางรายการใช้เพียงบัญชีฟรีโดยไม่ต้องซื้อแพ็ก"}</p>
            </div>
            <div className="kru-free-showcase__actions">
              <Link href={en ? "/en/resources?access=free" : "/resources?access=free"} className="kru-btn kru-btn--primary kru-btn--lg">
                {en ? EN.freeAll : "ดูสื่อฟรีทั้งหมด"} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              {hideAccountCta || (en && isMember) ? null : upgradeAction && !en ? (
                <Link href={upgradeAction.href} className="kru-btn kru-btn--secondary">
                  {upgradeAction.label}
                </Link>
              ) : freeAccountAction ? (
                <Link href={freeAccountAction.href} className="kru-btn kru-btn--secondary" onClick={() => handleSignupClick("home_free_showcase")}>
                  {freeAccountAction.label}
                </Link>
              ) : (
                <span className="kru-public-auth-placeholder kru-public-auth-placeholder--button" aria-hidden="true" />
              )}
            </div>
          </div>

          {!samplesLoaded ? (
            <div role="status" className="kru-free-showcase__state">
              <span className="kru-free-showcase__state-icon"><Sparkles size={24} aria-hidden="true" /></span>
              <div>
                <strong>{en ? EN.freeLoading : "กำลังโหลดสื่อฟรี"}</strong>
                <p>{en ? EN.freeLoadingNote : "ครูอรรี่กำลังเลือกสื่อที่เปิดให้ใช้ได้จริงค่ะ"}</p>
              </div>
            </div>
          ) : freeSamples.length > 0 ? (
            <FreeSamplesRow samples={freeSamples} lang={lang} />
          ) : (
            <div role="status" className="kru-free-showcase__state">
              <span className="kru-free-showcase__state-icon"><Gift size={24} aria-hidden="true" /></span>
              <div>
                <strong>{en ? EN.freeEmpty : "กำลังเตรียมสื่อฟรีชุดใหม่"}</strong>
                <p>{en ? EN.freeEmptyNote : "ยังไม่มีสื่อฟรีที่เผยแพร่ในขณะนี้ คุณครูเปิดดูคลังทั้งหมดหรือสมัครบัญชีไว้ก่อนได้ค่ะ"}</p>
              </div>
            </div>
          )}
        </section>

        {!en && <HomepageVideosSection videos={initial.videos} />}

        <nav className="kru-entry-cards" aria-label={en ? EN.entry : "เริ่มต้นจากสิ่งที่ต้องการ"}>
          {(en ? ENTRY_CARDS_EN : ENTRY_CARDS).map((card) => (
            <Link key={card.title} href={card.href} className={`kru-card kru-entry-card kru-entry-card--${card.tone}`}>
              <span className="kru-entry-card__icon"><card.icon size={26} aria-hidden="true" /></span>
              <strong>{card.title}</strong>
              <span>{card.desc}</span>
              <span className="kru-entry-card__go">{en ? EN.go : "ดูเลย"} <ArrowRight size={16} aria-hidden="true" /></span>
            </Link>
          ))}
        </nav>

        {!en && (
        <TrackOnVisible event="pricing_view" properties={{ source: "home" }}>
        <PricingSection
          plans={plans}
          loaded={plansLoaded}
          founder={membershipSchemaReadiness === "unavailable" ? null : { full: founderCapacity?.isFull === true }}
          membershipUnavailable={membershipSchemaReadiness === "unavailable"}
          freeAction={freeAccountAction
            ? { href: freeAccountAction.href, label: publicAuthState === "member" ? freeAccountAction.label : "สมัครฟรี" }
            : undefined}
          hideActions={hideAccountCta}
          onRetry={() => { setPlansLoaded(false); setLoadAttempt((attempt) => attempt + 1); }}
          onCtaClick={handlePricingClick}
        />
        </TrackOnVisible>
        )}
      </main>

      <footer style={{ borderTop: "1px solid var(--border-subtle)", padding: "var(--sp-7) var(--sp-5)", textAlign: "center", fontSize: "var(--fs-13)", color: "var(--text-muted)" }}>
        <div>{en ? EN.footer : "KruAorry — สื่อการสอนและเครื่องมือสำหรับครูไทย"}</div>
        <div style={{ marginTop: 8, display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
          <Link href={en ? "/en/terms" : "/terms"} style={{ minHeight: "var(--tap-min)", display: "inline-flex", alignItems: "center", color: "var(--text-muted)" }}>
            {en ? EN.terms : "เงื่อนไขการใช้งาน"}
          </Link>
          <Link href={en ? "/en/privacy" : "/privacy"} style={{ minHeight: "var(--tap-min)", display: "inline-flex", alignItems: "center", color: "var(--text-muted)" }}>
            {en ? EN.privacy : "นโยบายความเป็นส่วนตัว"}
          </Link>
        </div>
      </footer>

      <style jsx>{`
        .kru-visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }

        .kru-public-auth-placeholder {
          display: inline-block;
          border-radius: var(--r-button);
          background: linear-gradient(100deg, var(--purple-50) 20%, var(--purple-100) 50%, var(--purple-50) 80%);
          background-size: 220% 100%;
          animation: kru-public-auth-pulse 1.4s ease-in-out infinite;
        }

        .kru-public-auth-placeholder--header {
          width: 132px;
          height: 36px;
          flex: 0 0 132px;
        }

        .kru-public-auth-placeholder--inline {
          width: 132px;
          height: 24px;
        }

        .kru-public-auth-placeholder--button {
          width: 148px;
          height: var(--tap-min);
        }

        @keyframes kru-public-auth-pulse {
          from { background-position: 100% 0; }
          to { background-position: -100% 0; }
        }

        .kru-discovery-hero {
          overflow: hidden;
          background:
            radial-gradient(circle at 10% 10%, rgba(255,255,255,.92), transparent 30%),
            linear-gradient(145deg, var(--purple-50) 0%, var(--pink-50) 52%, var(--blue-50) 100%);
        }

        .kru-discovery-hero__grid {
          width: min(100%, var(--container-max));
          min-width: 0;
          margin: 0 auto;
          padding: clamp(48px, 7vw, 88px) var(--sp-5);
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          align-items: center;
          justify-items: center;
          text-align: center;
        }

        .kru-discovery-hero__content {
          min-width: 0;
        }

        .kru-discovery-hero__content {
          width: min(100%, 860px);
        }

        /* Signed-in members: a short hero so "ส่วนของฉัน" is visible without scrolling. */
        .kru-discovery-hero--compact .kru-discovery-hero__grid {
          padding-top: clamp(20px, 3vw, 32px);
          padding-bottom: clamp(20px, 3vw, 32px);
        }

        .kru-discovery-hero--compact .kru-discovery-hero__eyebrow :global(svg),
        .kru-discovery-hero--compact .kru-discovery-hero__eyebrow :global(img) {
          width: 40px;
          height: 40px;
        }

        .kru-discovery-hero--compact h1 {
          font-size: clamp(1.5rem, 5vw, 2.25rem);
        }

        .kru-discovery-hero--compact .kru-discovery-hero__tagline {
          margin-top: var(--sp-2);
          font-size: var(--fs-14);
        }

        .kru-discovery-hero--compact .kru-discovery-search {
          margin-top: var(--sp-4);
        }

        .kru-discovery-hero__eyebrow {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: clamp(10px, 2vw, 18px);
          color: var(--purple-700);
        }

        .kru-discovery-hero__tagline {
          margin-top: var(--sp-4);
          color: var(--text-strong);
          font-family: var(--font-display);
          font-size: clamp(1.125rem, 3.2vw, 1.5rem);
          font-weight: var(--fw-semibold);
          line-height: 1.4;
        }

        .kru-discovery-hero h1 {
          margin: 0;
          font-size: clamp(2rem, 6.4vw, 3.5rem);
          line-height: 1.12;
          letter-spacing: -.03em;
          text-wrap: balance;
        }

        /* English home page: the longer English question stays on one line beside the mascot on wider screens. */
        @media (min-width: 900px) {
          .kru-discovery-hero--en h1 { white-space: nowrap; font-size: clamp(2rem, 4.6vw, 3.25rem); }
        }

        .kru-discovery-hero__lead {
          max-width: 660px;
          margin-inline: auto;
          margin-top: var(--sp-4);
          color: var(--text-body);
          font-size: clamp(1rem, 2vw, 1.2rem);
          line-height: 1.75;
        }

        .kru-discovery-search {
          max-width: 760px;
          margin-inline: auto;
          margin-top: var(--sp-6);
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: var(--sp-3);
          align-items: stretch;
        }

        .kru-discovery-search__field {
          min-width: 0;
          min-height: 54px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 var(--sp-5);
          border: 1px solid rgba(107, 76, 184, .2);
          border-radius: var(--r-button);
          background: rgba(255,255,255,.94);
          box-shadow: 0 14px 36px rgba(83, 54, 142, .09);
        }

        .kru-discovery-search__field:focus-within {
          box-shadow: var(--ring-focus), 0 14px 36px rgba(83, 54, 142, .09);
        }

        .kru-discovery-search__field input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--text-strong);
          font: inherit;
        }

        .kru-discovery-search__field input::placeholder {
          color: var(--text-muted);
        }

        .kru-discovery-hero__secondary {
          max-width: 760px;
          margin-inline: auto;
          justify-content: center;
          margin-top: var(--sp-5);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          color: var(--text-muted);
          font-size: var(--fs-13);
        }

        .kru-discovery-hero__secondary a,
        .kru-discovery-results__heading > a {
          min-height: var(--tap-min, 44px);
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-weight: var(--fw-semibold);
        }

        .kru-discovery-results {
          width: min(100%, var(--container-max));
          margin: 0 auto;
          padding: var(--sp-10) var(--sp-5) var(--sp-4);
        }

        .kru-discovery-results__heading {
          display: flex;
          align-items: end;
          justify-content: space-between;
          gap: var(--sp-5);
          flex-wrap: wrap;
        }

        .kru-discovery-results__heading h2 {
          margin-top: var(--sp-2);
          font-size: clamp(1.75rem, 4vw, var(--fs-30));
        }

        .kru-discovery-results__heading p:not(.kru-discovery-results__eyebrow) {
          margin-top: var(--sp-2);
          color: var(--text-muted);
        }

        .kru-discovery-results__eyebrow {
          color: var(--purple-700);
          font-size: var(--fs-13);
          font-weight: var(--fw-semibold);
        }

        .kru-discovery-results__status {
          margin-top: var(--sp-6);
          padding: var(--sp-7);
          display: grid;
          gap: var(--sp-3);
          text-align: center;
          color: var(--text-muted);
        }

        .kru-discovery-results__grid {
          margin-top: var(--sp-6);
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 280px));
          gap: var(--gap-grid);
          justify-content: center;
          align-items: stretch;
        }

        .kru-free-showcase {
          max-width: var(--container-max);
          margin: 0 auto;
          padding: 0 var(--sp-5) var(--sp-13);
        }

        .kru-free-showcase__heading {
          padding: clamp(24px, 4vw, 40px);
          display: flex;
          align-items: end;
          justify-content: space-between;
          gap: var(--sp-7);
          flex-wrap: wrap;
          border: 1px solid rgba(47, 169, 124, .2);
          border-radius: var(--r-panel);
          background:
            radial-gradient(circle at 92% 12%, rgba(255,255,255,.92), transparent 34%),
            linear-gradient(135deg, var(--green-50), var(--blue-50));
        }

        .kru-free-showcase__eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: var(--status-success-fg);
          font-size: var(--fs-13);
          font-weight: var(--fw-bold);
        }

        .kru-free-showcase__heading h2 {
          margin-top: var(--sp-3);
          font-size: clamp(1.8rem, 4vw, var(--fs-30));
        }

        .kru-free-showcase__heading p {
          max-width: 620px;
          margin-top: var(--sp-3);
          color: var(--text-muted);
        }

        .kru-free-showcase__actions {
          display: flex;
          align-items: center;
          gap: var(--sp-3);
          flex-wrap: wrap;
        }

        .kru-free-showcase__actions a:hover {
          text-decoration: none;
        }

        .kru-free-showcase__actions .kru-btn--primary:hover {
          color: var(--white);
        }

        .kru-free-showcase__state {
          min-height: 150px;
          margin-top: var(--sp-6);
          padding: var(--sp-7);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--sp-5);
          border: 1px dashed var(--border-brand);
          border-radius: var(--r-card);
          background: var(--surface-card);
          color: var(--text-muted);
          text-align: left;
        }

        .kru-free-showcase__state strong {
          color: var(--text-strong);
          font-size: var(--fs-18);
        }

        .kru-free-showcase__state p {
          max-width: 580px;
          margin-top: 4px;
          font-size: var(--fs-14);
        }

        .kru-free-showcase__state-icon {
          width: 52px;
          height: 52px;
          flex: 0 0 auto;
          display: grid;
          place-items: center;
          border-radius: var(--r-lg);
          background: var(--green-50);
          color: var(--status-success-fg);
        }

        .kru-access-legend {
          max-width: 760px;
          text-align: left;
          margin: var(--sp-6) auto 0;
          padding: 0;
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: var(--sp-3);
          list-style: none;
        }

        .kru-access-legend li {
          min-width: 0;
          padding: var(--sp-3) var(--sp-4);
          display: grid;
          gap: 2px;
          border-radius: var(--r-md);
          background: rgba(255, 255, 255, .72);
          font-size: var(--fs-13);
          line-height: var(--lh-snug);
          color: var(--text-muted);
        }

        .kru-access-legend strong {
          color: var(--text-strong);
          font-size: var(--fs-14);
        }

        .kru-entry-cards {
          width: min(100%, var(--container-max));
          margin: 0 auto;
          padding: var(--sp-10) var(--sp-5) var(--sp-4);
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: var(--gap-grid);
        }

        :global(.kru-entry-card) {
          min-width: 0;
          min-height: 100%;
          padding: var(--sp-6);
          display: flex;
          flex-direction: column;
          gap: var(--sp-3);
          color: var(--text-body);
          text-decoration: none;
          transition: transform .15s ease, box-shadow .15s ease;
        }

        :global(.kru-entry-card:hover) {
          transform: translateY(-2px);
          box-shadow: var(--shadow-md);
          text-decoration: none;
        }

        :global(.kru-entry-card:focus-visible) {
          outline: none;
          box-shadow: var(--ring-focus);
        }

        .kru-entry-card__icon {
          width: 48px;
          height: 48px;
          display: grid;
          place-items: center;
          border-radius: var(--r-md);
          background: var(--purple-100);
          color: var(--purple-700);
        }

        :global(.kru-entry-card--pink) .kru-entry-card__icon { background: var(--pink-100); color: var(--pink-700); }
        :global(.kru-entry-card--blue) .kru-entry-card__icon { background: var(--blue-100); color: var(--blue-700); }
        :global(.kru-entry-card--gold) .kru-entry-card__icon { background: var(--status-warning-bg); color: var(--status-warning-fg); }

        :global(.kru-entry-card) > strong {
          color: var(--text-strong);
          font-size: var(--fs-18);
        }

        :global(.kru-entry-card) > span:not(.kru-entry-card__icon):not(.kru-entry-card__go) {
          font-size: var(--fs-14);
          line-height: var(--lh-snug);
        }

        .kru-entry-card__go {
          margin-top: auto;
          padding-top: var(--sp-2);
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: var(--text-link);
          font-size: var(--fs-14);
          font-weight: var(--fw-semibold);
        }

        @media (max-width: 1000px) {
          .kru-entry-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }

        @media (max-width: 560px) {
          .kru-entry-cards { grid-template-columns: 1fr; padding-top: var(--sp-8); }
          .kru-access-legend { grid-template-columns: 1fr; }
        }

        @media (max-width: 860px) {
          .kru-discovery-hero__grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }

        @media (max-width: 560px) {
          .kru-discovery-hero__grid {
            padding-top: var(--sp-9);
            padding-bottom: var(--sp-9);
          }

          .kru-discovery-hero h1 {
            font-size: clamp(2rem, 8.8vw, 2.25rem);
          }

          .kru-discovery-hero__eyebrow {
            flex-direction: column;
          }

          .kru-discovery-search {
            grid-template-columns: minmax(0, 1fr);
          }

          .kru-discovery-results__heading {
            align-items: flex-start;
          }

          .kru-free-showcase__heading {
            padding: var(--sp-6);
          }

          .kru-free-showcase__actions,
          .kru-free-showcase__actions a {
            width: 100%;
          }

          .kru-free-showcase__state {
            align-items: flex-start;
            justify-content: flex-start;
            text-align: left;
          }
        }

        @media (max-width: 360px) {
          .kru-public-header__inner {
            padding-inline: var(--sp-3) !important;
            gap: var(--sp-2) !important;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .kru-public-auth-placeholder {
            transition: none;
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
