import { LINE_OA_URL, MESSENGER_URL } from "@/lib/config";
import { SITE_NAME, absoluteUrl } from "@/lib/site";

/** Facebook page of the same account the Messenger link opens. */
const FACEBOOK_PAGE_URL = `https://www.facebook.com/${MESSENGER_URL.split("/").pop()}`;

/**
 * Brand facts for Google on the home page (SEO review 6 Dec 2026): the site's name and the names
 * people search for it by, its logo, and its official LINE/Facebook. Only facts the site already shows.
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
        sameAs: [FACEBOOK_PAGE_URL, LINE_OA_URL],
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
