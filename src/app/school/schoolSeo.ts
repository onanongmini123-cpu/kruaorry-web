import QRCode from "qrcode";
import { DEFAULT_SHARE_IMAGE, SITE_NAME, absoluteUrl } from "@/lib/site";
import { SCHOOL_LINE_QR_URL, SCHOOL_PATH, SCHOOL_PILOT_OPEN, SCHOOL_PILOT_UNTIL, SCHOOL_PLANS, SCHOOL_TEXT, planPrice } from "@/lib/schoolPack";

const t = SCHOOL_TEXT;

/** The LINE QR code as an SVG, drawn here at build time with the `qrcode` package (no outside service). */
export function schoolQrSvg(): Promise<string> {
  return QRCode.toString(SCHOOL_LINE_QR_URL, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1d1b2e", light: "#ffffff" } });
}

/** Product + one Offer per plan (the price on show today), sold by the site's Organization. */
export function schoolJsonLd(pilotOpen = SCHOOL_PILOT_OPEN): Record<string, unknown> {
  const home = absoluteUrl("/");
  const url = absoluteUrl(SCHOOL_PATH);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: "แพ็กโรงเรียน Teacher Pro",
    description: t.pageDescription,
    url,
    image: absoluteUrl(DEFAULT_SHARE_IMAGE.url),
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: SCHOOL_PLANS.map((plan) => ({
      "@type": "Offer",
      name: plan.name,
      price: planPrice(plan, "pilot", pilotOpen),
      priceCurrency: "THB",
      url,
      availability: "https://schema.org/InStock",
      ...(pilotOpen ? { priceValidUntil: SCHOOL_PILOT_UNTIL } : {}),
      seller: { "@type": "Organization", "@id": `${home}#organization`, name: SITE_NAME, url: home },
    })),
  };
}
