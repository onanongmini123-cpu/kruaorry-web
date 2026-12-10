import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Lock } from "lucide-react";
import { Badge, ResourceCard, Tag } from "@/components/ui";
import { PublicTopBar } from "@/components/PublicTopBar";
import { TrialInvite } from "@/components/TrialInvite";
import { EnglishOffer } from "@/components/LangSwitch";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { RecentViewTracker } from "@/components/RecentViewTracker";
import { ResourceViewBeacon } from "@/components/analytics/ResourceViewBeacon";
import { ResourceFeedback } from "@/components/ResourceFeedback";
import { ACCESS_TIER_LABEL_EN, accessDescription, accessLabel, accessTier } from "@/lib/resourceAccess";
import { formatResourceGrades, formatResourceGradesEn } from "@/lib/resourceGrades";
import { DELIVERY_TYPE_LABEL, DELIVERY_TYPE_LABEL_EN, parseResourceMeta } from "@/lib/resourceMeta";
import { breadcrumbJsonLd, faqJsonLd, jsonLdScript, resourceAutoFaq, resourceJsonLd } from "@/lib/resourceSeo";
import { forEnglishPage } from "@/lib/resourceContentLanguage";
import { resourceHrefEn } from "@/lib/resourceUrl";
import { TEACHING_SETS, teachingSetPath } from "@/lib/teachingSets";
import { loadPublicResourceViewer, loadRelatedResources, resolvePublicResource } from "./data";
import { membershipUpgradeHref, publicResourceAction, resourceHref } from "./catalog";
import { resourceAccessCopy } from "./detailCopy";
import { englishResourceAction, resourceAccessCopyEn } from "./detailCopyEn";
import { PublicResourceCover } from "./PublicResourceCover";
import { HowToPlayVideo } from "./[key]/HowToPlayVideo";
import { TrialPreview } from "./[key]/TrialPreview";
import "./[key]/detail.css";
import { SITE_EN } from "@/lib/siteText";
import { ONET_P6_MORE_RESOURCES, ONET_P6_PATH } from "@/lib/onetP6";

const TH = {
  library: "คลังสื่อ",
  back: "กลับไปคลังสื่อ",
  isNew: "ใหม่",
  grade: "ระดับชั้น",
  subject: "วิชา",
  type: "ประเภท",
  minutes: "เวลาโดยประมาณ",
  minutesValue: (minutes: number) => `${minutes} นาที`,
  players: "รูปแบบการเล่น",
  audience: "เหมาะสำหรับ",
  objectives: "เป้าหมายการเรียนรู้",
  insideGame: "ภายในเกม/สื่อมีอะไร",
  inside: "ภายในสื่อมีอะไร",
  classroomUse: "วิธีใช้ในห้องเรียน",
  howToPlay: "วิธีเล่น",
  pictures: "รูปตัวอย่าง",
  details: "รายละเอียด",
  topics: "หัวข้อที่เกี่ยวข้อง",
  faq: "คำถามที่พบบ่อย",
  related: "สื่อที่เกี่ยวข้อง",
};

// The English words live in siteText.ts (one place for every English word on these pages).
const EN: typeof TH = {
  ...SITE_EN.detail,
  library: SITE_EN.common.library,
  back: SITE_EN.common.backToLibrary,
  isNew: SITE_EN.common.isNew,
};

const TIER_NOTE_EN = SITE_EN.access.note;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="kru-card kru-detail__section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function BulletList({ items }: { items: readonly string[] }) {
  return <ul className="kru-detail__list">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

/**
 * A resource's page, in Thai (/resources/<key>) or English (/en/resources/<key>, เว็บ 2 ภาษา 5 ธ.ค. 2569).
 * The Thai page shows exactly what it showed before. The English one has English labels, shows the
 * resource as its teacher wrote it (in Thai, marked "Content in Thai"), and leaves out what is only in
 * Thai for now: the ready-to-teach
 * sets, the reviews and the frequently asked questions.
 */
export async function ResourceDetail({ resourceKey: key, lang }: { resourceKey: string; lang: "th" | "en" }) {
  const en = lang === "en";
  const prefix = en ? "/en" : "";
  const [lookup, viewer] = await Promise.all([resolvePublicResource(key), loadPublicResourceViewer()]);

  if (lookup.status === "not_found") notFound();
  if (lookup.status === "unavailable") {
    return (
      <div className="kru-detail__page">
        <main className="kru-detail__main">
          <div role="status" className="kru-card kru-detail__section" style={{ textAlign: "center" }}>
            <h1 style={{ fontSize: "var(--fs-24)" }}>{en ? SITE_EN.detail.loadFailed : "ยังโหลดสื่อนี้ไม่ได้"}</h1>
            <p style={{ color: "var(--text-muted)", marginTop: "var(--sp-3)" }}>{en ? SITE_EN.common.loadFailed : "ไม่สามารถโหลดข้อมูลได้ในขณะนี้ กรุณาลองอีกครั้ง"}</p>
            <Link href={`${prefix}/resources/${key}`} className="kru-btn kru-btn--primary" style={{ marginTop: "var(--sp-5)" }}>{en ? SITE_EN.common.tryAgain : "ลองใหม่"}</Link>
          </div>
        </main>
      </div>
    );
  }
  // The same address in another form (UUID where a slug exists, or odd casing)
  // is moved permanently to the canonical URL so search engines keep one page.
  if (lookup.redirectTo) permanentRedirect(`${prefix}${lookup.redirectTo}`);

  const item = lookup.resource;
  const shownInThai = en && forEnglishPage(item).inThai;
  const canonicalPath = `${prefix}${lookup.canonicalPath}`;
  // Decided on the Thai text: "is this a game?" reads the Thai meta and tags.
  const thaiAction = publicResourceAction(lookup.resource, viewer);
  const action = en ? englishResourceAction(thaiAction, canonicalPath) : thaiAction;
  const copy = en ? resourceAccessCopyEn(item, viewer, thaiAction) : resourceAccessCopy(item, viewer, action);
  const tier = accessTier(item.accessMode);
  const gradeText = en ? formatResourceGradesEn(item.gradeLevels) : formatResourceGrades(item.gradeLevels);
  const parsedMeta = parseResourceMeta(item.meta);
  const detail = item.detail;
  const relatedThai = await loadRelatedResources(lookup.resource, 6);
  const related = en ? relatedThai.map((other) => forEnglishPage(other)) : relatedThai;
  const audience = en
    ? (gradeText ? SITE_EN.detail.audienceValue(gradeText) : null)
    : detail?.audience
    ?? (item.category || gradeText
      ? `ครูที่สอน${item.category ? `วิชา${item.category.replace(/^วิชา/, "")}` : ""}${gradeText ? ` ระดับชั้น ${gradeText}` : ""}`
      : null);
  const contents = detail?.contents.length ? detail.contents : parsedMeta.metrics;
  // What pressing the main button provably means for this viewer.
  const ctaEvents = action.canUse
    ? [
        { name: "resource_start" as const, properties: { resource_id: item.id, slug: item.slug ?? "", access_tier: tier, delivery_mode: item.deliveryMode, source: "detail" } },
        ...(item.deliveryMode === "web_app" ? [{ name: "outbound_game_open" as const, properties: { resource_id: item.id, source: "detail" } }] : []),
      ]
    : item.accessMode === "plans"
      ? [{ name: "upgrade_click" as const, properties: { resource_id: item.id, plan_id: item.requiredPlanIds.includes("founder") ? "founder" : "teacher", source: "resource_detail" } }]
      : item.accessMode === "authenticated"
        ? [{ name: "signup_start" as const, properties: { resource_id: item.id, source: "resource_detail" } }]
        : [];
  const players = detail?.players ?? parsedMeta.playModes;
  // A hand-written FAQ wins; otherwise short answers built from the facts above.
  const faq = en ? [] : detail?.faq.length ? detail.faq : resourceAutoFaq(item);
  // Ready-to-teach sets (lesson + worksheet + on-screen games) that use this resource. Thai only.
  const teachingSets = !en && item.slug ? TEACHING_SETS.filter((set) => set.gameSlugs.includes(item.slug as string)) : [];
  const t = en ? EN : TH;

  return (
    <div className="kru-detail__page">
      <ResourceViewBeacon resourceId={item.id} />
      <RecentViewTracker resourceId={item.id} />
      <TrackOnMount
        event="resource_view"
        properties={{ resource_id: item.id, slug: item.slug ?? "", access_tier: tier, delivery_mode: item.deliveryMode, authenticated: viewer.authenticated }}
      />
      {/* Structured data describes the Thai page (its wording is Thai), so the English page has none. */}
      {!en && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(resourceJsonLd(item, canonicalPath)) }}
        />
      )}
      {!en && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(item.title, canonicalPath)) }}
        />
      )}
      {item.accessMode !== "locked" && faq.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }}
        />
      )}
      <PublicTopBar
        actionHref={`${prefix}/resources`}
        actionLabel={t.library}
        lang={{ current: lang, thHref: lookup.canonicalPath, enHref: `/en${lookup.canonicalPath}`, label: en ? SITE_EN.common.language : "ภาษา" }}
      />
      {!en && <EnglishOffer />}

      <main className="kru-detail__main">
        <TrialInvite lang={lang} />
        <Link href={`${prefix}/resources`} className="kru-detail__back"><ArrowLeft size={17} aria-hidden="true" />{t.back}</Link>

        <div className="kru-detail__top">
          <div className="kru-card kru-detail__cover">
            <PublicResourceCover title={item.title} url={item.coverImageUrl} deliveryMode={item.deliveryMode} eager style={{ aspectRatio: "4 / 3" }} lang={lang} />
            <p>{copy.coverCaption}</p>
          </div>

          <div className="kru-detail__summary">
            <div className="kru-detail__badges">
              {item.isNew && <Badge tone="brand">{t.isNew}</Badge>}
              <Badge tone={tier === "pro" ? "member" : tier === "unavailable" ? "neutral" : "success"} icon={tier === "free" || tier === "member" ? undefined : Lock}>
                {en ? ACCESS_TIER_LABEL_EN[tier] : accessLabel(item.accessMode)}
              </Badge>
              {shownInThai && <Badge tone="neutral">{SITE_EN.common.contentInThai}</Badge>}
            </div>
            <h1>{item.title}</h1>
            <p className="kru-detail__tier-note">{en ? TIER_NOTE_EN[tier] : accessDescription(item.accessMode)}</p>

            <dl className="kru-detail__facts">
              {gradeText && <div><dt>{t.grade}</dt><dd>{gradeText}</dd></div>}
              {item.category && <div><dt>{t.subject}</dt><dd>{item.category}</dd></div>}
              <div><dt>{t.type}</dt><dd>{en ? DELIVERY_TYPE_LABEL_EN[item.deliveryMode] : DELIVERY_TYPE_LABEL[item.deliveryMode]}</dd></div>
              {detail?.estimatedMinutes && <div><dt>{t.minutes}</dt><dd>{t.minutesValue(detail.estimatedMinutes)}</dd></div>}
              {players && <div><dt>{t.players}</dt><dd>{players}</dd></div>}
            </dl>

            <div className="kru-card kru-detail__cta">
              <div className="kru-detail__cta-heading">{action.locked ? <Lock size={20} aria-hidden="true" /> : <BookOpen size={20} aria-hidden="true" />}{copy.heading}</div>
              <p>{copy.description}</p>
              {item.accessMode === "locked" && !action.canUse ? (
                <button type="button" disabled className="kru-btn kru-btn--primary kru-btn--block">{action.label}</button>
              ) : (
                <TrackedAnchor
                  events={ctaEvents}
                  className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block"
                  href={action.href}
                  target={action.opensNewTab ? "_blank" : undefined}
                  rel={action.opensNewTab ? "noopener noreferrer" : undefined}
                  referrerPolicy={action.opensNewTab ? "no-referrer" : undefined}
                  // English words run longer: let the button wrap instead of spilling out on a phone.
                  style={en ? { whiteSpace: "normal", textAlign: "center" } : undefined}
                >
                  {action.label}<ArrowRight size={18} aria-hidden="true" />
                </TrackedAnchor>
              )}
            </div>
          </div>
        </div>

        {teachingSets.map((set) => (
          <Link key={set.slug} href={teachingSetPath(set)} className="kru-card kru-detail__teachset">
            <span className="kru-detail__teachset-kicker">ชุดพร้อมสอน</span>
            <span className="kru-detail__teachset-title">{set.shortTitle}: ลำดับการสอน {set.minutes} นาที · ใบงานพร้อมเฉลย · เกมเปิดบนจอได้ฟรี</span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        ))}

        {!en && ONET_P6_MORE_RESOURCES.some((resource) => resource.slug === item.slug) && (
          <Link href={ONET_P6_PATH} className="kru-card kru-detail__teachset">
            <span className="kru-detail__teachset-kicker">ติว O-NET ป.6</span>
            <span className="kru-detail__teachset-title">เกมติวฟรี 4 วิชา แยกหัวข้อ · วันสอบ O-NET ป.6 · เล่นบนจอได้ไม่ต้องสมัคร</span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}

        <HowToPlayVideo videoId={item.youtubeVideoId} resourceTitle={item.title} lang={lang} />

        {/* Pro resource the viewer cannot open yet: watermarked pictures only. Pro members, free
            resources and resources without previews render exactly as before. */}
        {item.accessMode === "plans" && !action.canUse && (
          <TrialPreview images={item.previewImages} resourceTitle={item.title} upgradeHref={membershipUpgradeHref(item, canonicalPath)} lang={lang} />
        )}

        <div className="kru-detail__sections">
          {audience && (
            <Section title={t.audience}><p>{audience}</p></Section>
          )}
          {detail?.objectives.length ? <Section title={t.objectives}><BulletList items={detail.objectives} /></Section> : null}
          {contents.length > 0 && (
            <Section title={item.deliveryMode === "web_app" ? t.insideGame : t.inside}><BulletList items={contents} /></Section>
          )}
          {detail?.classroomUse.length ? <Section title={t.classroomUse}><BulletList items={detail.classroomUse} /></Section> : null}
          {detail?.howToPlay.length ? <Section title={t.howToPlay}><ol className="kru-detail__list kru-detail__list--ordered">{detail.howToPlay.map((step) => <li key={step}>{step}</li>)}</ol></Section> : null}
          {detail?.previews.length ? (
            <Section title={t.pictures}>
              <div className="kru-detail__previews">
                {detail.previews.map((preview) => (
                  <figure key={preview.url}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview.url} alt={preview.caption ?? (en ? SITE_EN.detail.picture(item.title) : `ตัวอย่างจาก ${item.title}`)} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    {preview.caption && <figcaption>{preview.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            </Section>
          ) : null}
          {item.description && (
            <Section title={t.details}><p className="kru-detail__description">{item.description}</p></Section>
          )}
          {item.tags.length > 0 && (
            <div className="kru-detail__tags" aria-label={t.topics}>{item.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>
          )}
          {faq.length ? (
            <Section title={t.faq}>
              <div className="kru-detail__faq">
                {faq.map((entry) => (
                  <details key={entry.question}>
                    <summary>{entry.question}</summary>
                    <p>{entry.answer}</p>
                  </details>
                ))}
              </div>
            </Section>
          ) : null}
        </div>

        {/* Reviews are written in Thai, so the English page leaves them out for now. */}
        {!en && (
          <ResourceFeedback
            resourceId={item.id}
            authenticated={viewer.authenticated}
            canInteract={action.canUse}
            initialAverage={item.reviewAverage}
            initialCount={item.reviewCount}
          />
        )}

        {related.length > 0 && (
          <section className="kru-detail__related" aria-labelledby="related-heading">
            <h2 id="related-heading">{t.related}</h2>
            <div className="kru-detail__related-grid">
              {related.map((other) => (
                <ResourceCard
                  key={other.id}
                  title={other.title}
                  description={other.description}
                  meta={other.meta}
                  category={other.category}
                  deliveryMode={other.deliveryMode}
                  gradeLevels={other.gradeLevels}
                  requiredPlanNames={other.requiredPlanNames}
                  accessTier={accessTier(other.accessMode)}
                  coverImageUrl={other.coverImageUrl}
                  isNew={other.isNew}
                  trialAvailable={other.trialAvailable}
                  locked={publicResourceAction(other, viewer).locked}
                  href={en ? resourceHrefEn(other) : resourceHref(other)}
                  lang={lang}
                  inThai={en && "inThai" in other ? Boolean(other.inThai) : undefined}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
