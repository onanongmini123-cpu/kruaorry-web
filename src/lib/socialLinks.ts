/*
 * KruAorry's official social accounts (ครูอรรี่ให้มา 10 ธ.ค. 2569): the footer links and the home
 * page's Organization "sameAs" both read this one list. Plain URLs only, no tracking parameters.
 */
export type SocialNetwork = "facebook" | "youtube" | "tiktok" | "line";

export interface SocialLink {
  network: SocialNetwork;
  name: string;
  url: string;
  /** Read aloud by screen readers; the visible label is `name`. */
  label: { th: string; en: string };
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  { network: "facebook", name: "Facebook", url: "https://www.facebook.com/profile.php?id=100089318252854", label: { th: "Facebook ครูอรรี่", en: "KruAorry on Facebook" } },
  { network: "youtube", name: "YouTube", url: "https://www.youtube.com/@kruaorry", label: { th: "YouTube ครูอรรี่", en: "KruAorry on YouTube" } },
  { network: "tiktok", name: "TikTok", url: "https://www.tiktok.com/@kruornly0312", label: { th: "TikTok ครูอรรี่", en: "KruAorry on TikTok" } },
  { network: "line", name: "LINE", url: "https://line.me/R/ti/p/@202btsbl", label: { th: "LINE OA ครูอรรี่", en: "KruAorry on LINE" } },
];
