import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import type { AnalyticsEventName } from "@/lib/analytics";
import { LINE_OA_URL } from "@/lib/config";
import "./LineAddFriendCard.css";

const TEXT = {
  th: { title: "แอดเพื่อน LINE KruAorry", sub: "รับข่าวสื่อใหม่ก่อนใคร และทักถามครูอรรี่ได้โดยตรง", add: "แอดเพื่อน" },
  en: { title: "Add KruAorry on LINE", sub: "Hear about new resources first and message Kru Aorry directly", add: "Add friend" },
} as const;

/** Simple add-friend card (owner chose the simple option, 10 Dec 2026). No account link, no database. */
export function LineAddFriendCard({ lang, track }: {
  lang: "th" | "en";
  /** Report the add-friend click (e.g. the school pack page); without it the link is a plain link. */
  track?: { name: AnalyticsEventName; properties?: Record<string, unknown> };
}) {
  const t = TEXT[lang];
  const link = { className: "kru-line-add__btn", href: LINE_OA_URL, target: "_blank", rel: "noopener noreferrer" };
  return (
    <section className="kru-line-add" aria-label={t.title}>
      <span className="kru-line-add__logo" aria-hidden="true">LINE</span>
      <div className="kru-line-add__copy"><strong>{t.title}</strong><small>{t.sub}</small></div>
      {track ? <TrackedAnchor {...link} events={[track]}>{t.add}</TrackedAnchor> : <a {...link}>{t.add}</a>}
    </section>
  );
}
