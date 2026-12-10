import { SITE_NAME, absoluteUrl } from "@/lib/site";
import { SOCIAL_LINKS } from "@/lib/socialLinks";

/**
 * Brand facts for Google on the home page (SEO review 6 Dec 2026): the site's name and the names
 * people search for it by, its logo, and its official social accounts. Only facts the site already shows.
 */
export function siteJsonLd(): Record<string, unknown> {
  const url = absoluteUrl("/");
  const alternateName = ["ครูอรรี่", "Kru Aorry"];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}#organization`,
        name: SITE_NAME,
        alternateName,
        url,
        logo: absoluteUrl("/mascot.png"),
        // The official accounts the footer links to (Facebook, YouTube, TikTok, LINE OA).
        sameAs: SOCIAL_LINKS.map((link) => link.url),
      },
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        name: SITE_NAME,
        alternateName,
        url,
        inLanguage: "th",
        publisher: { "@id": `${url}#organization` },
      },
    ],
  };
}
