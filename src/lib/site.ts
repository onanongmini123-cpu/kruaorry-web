/**
 * The public address of the site. Canonical URLs, the sitemap, robots and
 * share previews all derive from this single value; it must match the domain
 * visitors are sent to (the primary domain in the hosting project).
 */
export const SITE_ORIGIN = "https://kruaorry.com";
export const SITE_NAME = "KruAorry";

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_ORIGIN).toString();
}

/** Share-preview image for pages that have no picture of their own. */
/** Share card (Open Graph / X) for every page without its own picture: 1200×630, the size Facebook, LINE and X show large. */
export const DEFAULT_SHARE_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "KruAorry เกมติวและสื่อการสอนพร้อมใช้ สำหรับครูไทย",
} as const;
