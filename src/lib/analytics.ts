import { track as trackVercel } from "@vercel/analytics";
import { markSiteUsed } from "@/lib/memberSchool";

/**
 * One place that product code reports what visitors do. Nothing here knows
 * about a vendor: providers (Google Tag Manager/GA4, Plausible, Vercel
 * Analytics, a first-party endpoint…) are plugged in with
 * `registerAnalyticsProvider`, so changing tool never touches business code.
 *
 * Rules, enforced in `sanitizeProperties`:
 *  - only the allow-listed property names below are ever sent;
 *  - no emails, phone numbers, names, user ids or free text from forms;
 *  - events are reported only where the thing provably happened (a click, a
 *    page view, a successful call). There is deliberately no game_start or
 *    game_complete: external games do not call back into this site, so
 *    those cannot be known. See docs/analytics.md.
 */

export type AnalyticsEventName =
  | "home_view"
  | "search"
  | "resource_view"
  | "resource_start"
  | "outbound_game_open"
  | "signup_start"
  | "signup_complete"
  | "pricing_view"
  | "upgrade_click"
  | "checkout_start"
  | "payment_submit"
  | "pro_activated"
  | "favorite_add"
  | "download"
  | "teaching_set_view"
  | "teaching_set_play"
  | "teaching_set_save"
  | "worksheet_print"
  | "share_link_create"
  | "shared_set_view"
  | "shared_set_copy"
  | "slip_upload_select"
  | "slip_upload_success"
  | "slip_upload_error"
  | "slip_line_fallback"
  | "library_view"
  | "library_set_view"
  | "library_submit"
  | "library_like"
  | "library_report"
  | "library_share"
  | "homework_create"
  | "homework_open"
  | "homework_submit"
  | "library_live"
  // ไวท์บอร์ดครู (/whiteboard): never the board's content, only what kind of thing happened.
  | "wb_open"
  | "wb_insert"
  | "wb_pages"
  | "wb_export"
  | "wb_fullscreen"
  | "wb_guest_signup_click"
  // แพ็กโรงเรียน (/school): which LINE button was used, never what was typed.
  | "school_line_click"
  | "school_feature_preview"
  // การ์ดแพ็กโรงเรียนใต้ Teacher Pro: placement pricing | membership_wizard
  | "school_cta_click"
  // /school รอบ 5: which kind of buyer a teacher picked (segment public | private | tutor)
  | "school_segment_select"
  // การ์ดถามโรงเรียนในพื้นที่สมาชิก: only that it was shown / saved / put off — never the school.
  | "school_prompt_shown"
  | "school_prompt_saved"
  | "school_prompt_dismissed";

/**
 * Events that prove a teacher really used something (played, opened,
 * downloaded). The first one on a device lets the member-area school card
 * appear; nothing about the event itself is stored.
 */
export const SITE_USE_EVENTS: ReadonlySet<AnalyticsEventName> = new Set<AnalyticsEventName>([
  "resource_start",
  "outbound_game_open",
  "download",
  "teaching_set_play",
  "library_live",
]);

export type AnalyticsValue = string | number | boolean;
export type AnalyticsProperties = Record<string, AnalyticsValue>;

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  properties: AnalyticsProperties;
}

export interface AnalyticsProvider {
  name: string;
  track(event: AnalyticsEvent): void;
}

/** Property names that may be reported. Anything else is dropped. */
export const ALLOWED_PROPERTIES = new Set([
  "resource_id",
  "slug",
  "access_tier",
  "delivery_mode",
  "grade",
  "subject",
  "plan_id",
  "source",
  "mode",
  "stage",
  "cta",
  "results_count",
  "query_length",
  "filters_count",
  "authenticated",
  "lang",
  // whiteboard: device (desktop | mobile), kind (template id, text, image, cover, shade, letter),
  // pages (how many pages a board has), type (png | print)
  "device",
  "kind",
  "pages",
  "type",
  // school pack card (school_cta_click): placement pricing | membership_wizard
  // school pack: placement (hero | plan_card | faq | sticky | share_principal | add_friend | contact), plan (s10 | s25 | s50 | unlimited)
  "placement",
  "plan",
  // school pack previews (รอบ 3): feature (games | create | live | homework | share | whiteboard);
  // a preview's LINE button reports placement preview_<feature>
  "feature",
  // school pack รอบ 5: segment (public | private | tutor) on school_segment_select and every school_line_click
  "segment",
]);

const MAX_STRING = 80;
const EMAIL_LIKE = /\S+@\S+/;
const PHONE_LIKE = /\d[\d\s().-]{7,}\d/;
const UUID_LIKE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizeProperties(properties: Record<string, unknown> | undefined): AnalyticsProperties {
  const clean: AnalyticsProperties = {};
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (!ALLOWED_PROPERTIES.has(key)) continue;
    if (typeof value === "boolean") clean[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === "string") {
      const text = value.replace(/\s+/g, " ").trim().slice(0, MAX_STRING);
      // A resource id is a UUID (digits and hyphens), not a phone number.
      if (!text || EMAIL_LIKE.test(text) || (PHONE_LIKE.test(text) && !UUID_LIKE.test(text))) continue;
      clean[key] = text;
    }
  }
  return clean;
}

const providers: AnalyticsProvider[] = [];

export function registerAnalyticsProvider(provider: AnalyticsProvider): () => void {
  providers.push(provider);
  return () => {
    const index = providers.indexOf(provider);
    if (index >= 0) providers.splice(index, 1);
  };
}

type DataLayerWindow = Window & {
  dataLayer?: unknown[];
  plausible?: (name: string, options?: { props?: AnalyticsProperties }) => void;
};

/**
 * Adapters for tools that are already on the page when present (a Tag Manager
 * snippet, a Plausible script). Without any of them an event goes nowhere,
 * which is the safe default.
 */
const pageProviders: AnalyticsProvider[] = [
  {
    name: "vercel",
    track({ name, properties }) {
      // Hobby includes page views but does not support custom events. Keep
      // these off unless the owner explicitly enables them on an eligible plan.
      if (process.env.NEXT_PUBLIC_VERCEL_CUSTOM_EVENTS_ENABLED === "true") {
        trackVercel(name, properties);
      }
    },
  },
  {
    name: "dataLayer",
    track({ name, properties }) {
      const target = window as DataLayerWindow;
      if (Array.isArray(target.dataLayer)) target.dataLayer.push({ event: name, ...properties });
    },
  },
  {
    name: "plausible",
    track({ name, properties }) {
      const target = window as DataLayerWindow;
      if (typeof target.plausible === "function") target.plausible(name, { props: properties });
    },
  },
];

/** Report something that happened. Never throws and never blocks the page. */
export function trackEvent(name: AnalyticsEventName, properties?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (SITE_USE_EVENTS.has(name)) markSiteUsed();
  const event: AnalyticsEvent = { name, properties: sanitizeProperties(properties) };
  for (const provider of [...pageProviders, ...providers]) {
    try {
      provider.track(event);
    } catch {
      // A broken analytics tool must never break the product.
    }
  }
}
