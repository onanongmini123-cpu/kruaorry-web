import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// TrackedAnchor reports events in the browser; here it shows them as attributes so they can be checked.
vi.mock("@/components/analytics/TrackedAnchor", () => ({
  TrackedAnchor: ({ events, children, ...anchor }: { events: { name: string; properties?: Record<string, unknown> }[]; children?: React.ReactNode }) =>
    React.createElement("a", { ...anchor, "data-events": JSON.stringify(events) }, children),
}));
vi.mock("@/components/PublicTopBar", () => ({ PublicTopBar: () => null }));

import {
  QUESTION_MESSAGE,
  QUOTE_MESSAGE,
  SCHOOL_LINE_ID,
  SCHOOL_LINE_QR_URL,
  SCHOOL_PILOT_OPEN,
  SCHOOL_PILOT_UNTIL,
  SCHOOL_PLANS,
  lineOaMessageUrl,
  lineShareUrl,
  perTeacher,
  perTeacherLabel,
  perTeacherRange,
  planPrice,
  planQuoteMessage,
  principalMessage,
  SCHOOL_TEXT,
  featurePreviewSrc,
  schoolMailto,
  SCHOOL_SEGMENTS,
  fillQuoteFields,
  fillQuoteHref,
  parseSchoolSegment,
  schoolSteps,
  segmentQuoteHref,
  segmentQuoteMessage,
} from "@/lib/schoolPack";
import { SOCIAL_LINKS } from "@/lib/socialLinks";
import { sanitizeProperties } from "@/lib/analytics";
import { SchoolPackView } from "./SchoolPackView";
import { SchoolPackCard } from "@/components/SchoolPackCard";
import { TEACHER_PRO_SINGLE_PRICE, schoolPackSavings } from "@/lib/schoolPack";
import { schoolJsonLd, schoolQrSvg } from "./schoolSeo";
import SchoolPage, { dynamic, metadata } from "./page";

const root = join(__dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const render = (pilotOpen: boolean) => renderToStaticMarkup(React.createElement(SchoolPackView, { pilotOpen, qrSvg: "<svg data-qr></svg>" }));
/** The selector list of the rule in @media print that sets display: none !important. */
const printHidden = (css: string) => {
  const print = css.slice(css.indexOf("@media print"));
  const end = print.indexOf("{ display: none !important; }");
  return print.slice(print.lastIndexOf("}", end) + 1, end);
};
const decode = (html: string) => html.replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#x27;/g, "'");
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => decode(m[1]));
/** Each link's address and the events it reports (read before un-escaping the attributes). */
const lineLinks = (html: string) => [...html.matchAll(/<a\b[^>]*>/g)]
  .map((m) => ({ href: decode(m[0].match(/href="([^"]*)"/)?.[1] ?? ""), events: JSON.parse(decode(m[0].match(/data-events="([^"]*)"/)?.[1] ?? "[]")) }))
  .filter((link) => /^https:\/\/(line\.me|lin\.ee)\//.test(link.href));
/** A whole price such as 9,900 (not the end of 19,900). */
const hasPrice = (html: string, value: number) => new RegExp(`(?<![\\d,])${value.toLocaleString("en-US")}(?![\\d,])`).test(html);
const textOf = (html: string) => decode(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " "));

describe("school pack prices (ครูอรรี่อนุมัติ 12 ธ.ค. 2569)", () => {
  it("has the four plans with the approved prices", () => {
    expect(SCHOOL_PLANS.map((p) => [p.name, p.seats, p.regular, p.pilot])).toEqual([
      ["ครูไม่เกิน 10 คน", 10, 6900, 4990],
      ["ครูไม่เกิน 25 คน", 25, 12900, 9900],
      ["ครูไม่เกิน 50 คน", 50, 19900, 16900],
      ["ไม่จำกัดจำนวนครู", null, 29900, 24900],
    ]);
    expect(SCHOOL_PLANS.find((p) => p.badge)?.name).toBe("ครูไม่เกิน 25 คน");
    expect(SCHOOL_PILOT_UNTIL).toBe("2027-03-31");
  });

  it("works out the price per teacher, rounded to whole baht", () => {
    expect(SCHOOL_PLANS.map((p) => perTeacher(p, p.pilot))).toEqual([499, 396, 338, null]);
    expect(SCHOOL_PLANS.map((p) => perTeacher(p, p.regular))).toEqual([690, 516, 398, null]);
    expect(perTeacherLabel(SCHOOL_PLANS[1], 9900)).toBe("เฉลี่ยคนละ 396 บาท/ปี");
    expect(perTeacherLabel(SCHOOL_PLANS[3], 24900)).toBe("ครูทุกคนในโรงเรียน");
    expect(perTeacherRange("pilot", true)).toBe("338–499");
  });

  it("never shows a pilot price once the pilot is closed", () => {
    for (const plan of SCHOOL_PLANS) expect(planPrice(plan, "pilot", false)).toBe(plan.regular);
    expect(principalMessage(false)).toContain("เฉลี่ยคนละ 398–690 บาท");
  });
});

describe("LINE and email links", () => {
  it("takes the LINE account from socialLinks.ts", () => {
    expect(SOCIAL_LINKS.find((l) => l.network === "line")?.url).toBe("https://line.me/R/ti/p/@202btsbl");
    expect(SCHOOL_LINE_ID).toBe("@202btsbl");
    expect(SCHOOL_LINE_QR_URL).toBe("https://line.me/R/ti/p/@202btsbl");
  });

  it("types the quote message in LINE with Thai and new lines encoded", () => {
    const url = lineOaMessageUrl(QUOTE_MESSAGE);
    expect(url.startsWith("https://line.me/R/oaMessage/@202btsbl/?text=")).toBe(true);
    expect(url).not.toMatch(/[\s฀-๿]/);
    expect(url).toContain("%0A");
    expect(decodeURIComponent(url.split("?text=")[1])).toBe("ขอใบเสนอราคาแพ็กโรงเรียน KruAorry\nชื่อโรงเรียน:\nจังหวัด:\nจำนวนครู:\nชื่อผู้ติดต่อ:");
    expect(decodeURIComponent(lineOaMessageUrl(QUESTION_MESSAGE).split("?text=")[1])).toBe("สอบถามแพ็กโรงเรียน KruAorry");
  });

  it("names the plan and the price on show in a plan card's message", () => {
    expect(planQuoteMessage(SCHOOL_PLANS[1], "pilot", true).split("\n")[0]).toBe("ขอใบเสนอราคา แพ็กครูไม่เกิน 25 คน (ราคานำร่อง 9,900 บาท)");
    expect(planQuoteMessage(SCHOOL_PLANS[3], "regular", true).split("\n")[0]).toBe("ขอใบเสนอราคา แพ็กไม่จำกัดจำนวนครู (ราคาปกติ 29,900 บาท)");
    expect(planQuoteMessage(SCHOOL_PLANS[0], "pilot", false).split("\n")[0]).toBe("ขอใบเสนอราคา แพ็กครูไม่เกิน 10 คน (ราคาปกติ 6,900 บาท)");
    expect(planQuoteMessage(SCHOOL_PLANS[0], "pilot", true)).toContain("\nชื่อโรงเรียน:\nจังหวัด:\nจำนวนครู:\nชื่อผู้ติดต่อ:");
  });

  it("shares the principal message on LINE, encoded", () => {
    const message = principalMessage(true);
    expect(message).toContain("เฉลี่ยคนละ 338–499 บาท");
    expect(message).toContain("kruaorry.com/school");
    expect(message).toContain("LINE @202btsbl");
    const url = lineShareUrl(message);
    expect(url.startsWith("https://line.me/R/share?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1])).toBe(message);
  });

  it("writes the email with an encoded Thai subject and body", () => {
    const mail = schoolMailto();
    expect(mail.startsWith("mailto:hello@kruaorry.com?subject=")).toBe(true);
    expect(mail).not.toMatch(/[\s฀-๿]/);
    const params = new URLSearchParams(mail.split("?")[1]);
    expect(params.get("subject")).toBe("ขอใบเสนอราคาแพ็กโรงเรียน KruAorry");
    expect(params.get("body")).toBe("ชื่อโรงเรียน:\nจังหวัด:\nจำนวนครู:\nชื่อผู้ติดต่อ:\nเบอร์โทร:\n");
  });
});

describe("the /school page", () => {
  it("is static, Thai, with its own canonical", () => {
    expect(dynamic).toBe("force-static");
    expect(metadata.title).toEqual({ absolute: "แพ็กโรงเรียน Teacher Pro | KruAorry" });
    expect(metadata.alternates?.canonical).toBe("/school");
    expect(metadata.openGraph).toMatchObject({ locale: "th_TH", url: "/school" });
  });

  it("shows the short hero and both prices side by side while the pilot is open", () => {
    const html = render(true);
    const text = textOf(html);
    expect(SCHOOL_PILOT_OPEN).toBe(true);
    expect(text).toContain("ราคานำร่อง ถึง 31 มี.ค. 70");
    expect(text).toContain("ครูทั้งโรงเรียน ใช้ Pro ทั้งปี");
    expect(text).toContain("เริ่ม 4,990 บาท/ปี · ไม่ต้องบวก VAT");
    expect(text).toContain("รายคน 699 บาท/ปี · ยืนราคา 30 วัน");
    // no price switch any more: the regular price is struck through next to the pilot price
    expect(html).not.toContain("role=\"radiogroup\"");
    for (const plan of SCHOOL_PLANS) expect(html).toMatch(new RegExp(`<s[^>]*>${plan.regular.toLocaleString("en-US")}</s><strong>${plan.pilot.toLocaleString("en-US")}</strong>`));
    expect(text).toContain("ยอดนิยม");
  });

  it("keeps every detail, but only inside the one accordion, closed at first", () => {
    const html = render(true);
    const at = html.indexOf("<details");
    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html.slice(at, html.indexOf(">", at))).not.toContain(" open");
    // the paper-only price table (hidden on screen) is checked in its own test below
    const before = textOf(html.slice(0, at).replace(/<section[^>]*kru-school-average--print[\s\S]*?<\/section>/, ""));
    const inside = textOf(html.slice(at));
    expect(inside).toContain("รายละเอียด & คำถามที่พบบ่อย");
    for (const line of [
      "เฉลี่ยคนละ 499 บาท/ปี", "เฉลี่ยคนละ 396 บาท/ปี", "เฉลี่ยคนละ 338 บาท/ปี",
      "สมัครรายคน 699 บาท/คน/ปี · ราคาสุทธิ ไม่ต้องบวก VAT · ใบเสนอราคายืนราคา 30 วัน",
      "3 โรงเรียนแรก หรือถึง 31 มี.ค. 2570",
      "ใบเสร็จรับเงิน", "ใบงานและสื่อการสอน by ครูอรรี่",
      "หมดอายุแล้วไม่ต่อ บัญชีกลับเป็นสมาชิกฟรี ผลงานไม่หาย",
      "จ่าย Teacher Pro เองไปแล้ว?",
      "หักภาษี ณ ที่จ่ายได้ไหม", "นักเรียนเล่นพร้อมกันสูงสุด 60 คน",
    ]) {
      expect(inside, line).toContain(line);
      expect(before, line).not.toContain(line);
    }
    // the screens above the accordion: short names only, no per-teacher average, no long text
    expect(before).not.toContain("เฉลี่ยคนละ");
    expect(before).not.toContain("ดูตัวอย่างได้ที่");
    expect(before).not.toContain("เรียน ท่าน ผอ.");
    for (const short of ["เกม+สื่อ Pro", "สร้างเกมเอง", "เกมแข่งสด", "การบ้านออนไลน์", "แบ่งปันในโรงเรียน", "ไวท์บอร์ดครู", "ใบสั่งซื้อ", "เปิดสิทธิ์ 2 วัน", "ชำระภายใน 30 วัน", "ขั้นตอนจัดซื้อ"]) {
      expect(before, short).toContain(short);
    }
  });

  it("on paper: the whole price table comes right after the heading, kept on one page, in at most 2 A4 pages", () => {
    const html = render(true);
    const printTable = html.indexOf("kru-school-average--print");
    expect(printTable).toBeGreaterThan(html.indexOf("<h1"));
    expect(printTable).toBeLessThan(html.indexOf('id="school-plans"'));
    const copy = html.slice(printTable, html.indexOf("</section>", printTable));
    expect(html.slice(html.lastIndexOf("<section", printTable), printTable)).toContain("kru-school-print-only");
    for (const plan of SCHOOL_PLANS) expect(hasPrice(copy, plan.pilot), String(plan.pilot)).toBe(true);
    expect(textOf(copy)).toContain("ใบเสนอราคายืนราคา 30 วัน");
    const css = read("src/app/school/school.css");
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain("@page { size: A4 portrait; margin: 12mm 12mm 14mm; }");
    expect(print).toContain(".kru-school-table thead { display: table-header-group; }");
    expect(print).toContain("orphans: 3; widows: 3;");
    expect(print).toContain("width: 28mm; height: 28mm;");
    expect(print).toMatch(/\.kru-school-page2 \{ break-before: page; page-break-before: always; \}/);
    // Safari: break-inside works on plain blocks only, and break-after on headings is ignored
    expect(print).toContain(".print-keep { display: block; break-inside: avoid; page-break-inside: avoid; }");
    expect(print).toMatch(/\.kru-school, \.kru-school-details, \.kru-school-details__body, \.kru-school-faq, \.kru-school-faq > div \{ display: block !important; \}/);
  });

  it("on paper every heading sits inside one .print-keep wrapper with its content", () => {
    const html = render(true);
    // the nearest element above the heading that carries print-keep must be inside the heading's own section
    const keep = (id: string) => {
      const h = html.indexOf(`id="${id}"`);
      const section = html.lastIndexOf("<section", h);
      const at = html.lastIndexOf("print-keep", h);
      return at > section ? "print-keep" : html.slice(section, html.indexOf(">", section));
    };
    for (const id of ["school-p-average", "school-d-benefits", "school-d-steps", "school-d-docs", "school-d-conditions", "school-d-paid", "school-contact", "school-d-faq"]) {
      expect(keep(id), id).toContain("print-keep");
    }
    // the FAQ heading travels with the first question; every question with its answer
    const faq = html.slice(html.indexOf('id="school-d-faq"'), html.indexOf('id="school-contact"'));
    expect(faq.match(/<div class="print-keep"><dt>/g)).toHaveLength(SCHOOL_TEXT.faq.length);
    expect(html.indexOf("<dt>", html.indexOf('id="school-d-faq"'))).toBeLessThan(html.indexOf("</div>", html.indexOf('id="school-d-faq"')));
  });

  it("hides the icon grid, the step icons, the chips and the principal part on paper by their own classes", () => {
    const html = render(true);
    const hidden = printHidden(read("src/app/school/school.css"));
    for (const cls of ["kru-school-icons", "kru-school-flow", "kru-school-segments", "kru-school-benefits", "kru-school-steps", "kru-school-sticky", "kru-school-preview", "kru-school-plans"]) {
      expect(hidden, cls).toContain(`.${cls}`);
    }
    expect(hidden).toContain(".kru-school button");
    expect(html).toMatch(/class="kru-school-section kru-school-benefits"/);
    expect(html).toMatch(/class="kru-school-section kru-school-steps"/);
    expect(html).toMatch(/<ul class="kru-school-icons"/);
    expect(html).toMatch(/<ol class="kru-school-flow"/);
    expect(html).toMatch(/class="kru-school-section kru-school-noprint" aria-labelledby="school-principal"/);
  });

  it("opens the accordion for printing and hides the buttons on paper", () => {
    const client = read("src/app/school/SchoolClient.tsx");
    expect(client).toContain("\"beforeprint\"");
    expect(client).toMatch(/openAllDetails\(\); window\.print\(\)/);
    const css = read("src/app/school/school.css");
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain("::details-content");
    expect(print).toMatch(/\.kru-school-sticky[^{]*\{ display: none !important; \}/);
    expect(print).toContain(".kru-school-line");
  });

  it("drops every pilot price, the badge and the strike-through when the pilot is closed", () => {
    const html = render(false);
    expect(html).not.toContain("ราคานำร่อง");
    expect(html).not.toContain("<s ");
    expect(textOf(html)).toContain("เริ่ม 6,900 บาท/ปี · ไม่ต้องบวก VAT");
    for (const plan of SCHOOL_PLANS) {
      expect(hasPrice(html, plan.pilot), String(plan.pilot)).toBe(false);
      expect(hasPrice(html, plan.regular), String(plan.regular)).toBe(true);
    }
  });

  it("reports every LINE button with school_line_click and where it sits", () => {
    const html = render(true);
    const line = lineLinks(html);
    expect(line.length).toBeGreaterThanOrEqual(SCHOOL_PLANS.length + 5);
    for (const link of line) {
      expect(link.events, link.href).toHaveLength(1);
      expect(link.events[0].name).toBe("school_line_click");
      expect(sanitizeProperties(link.events[0].properties)).toEqual(link.events[0].properties);
    }
    const props = line.map((link) => link.events[0].properties as { placement: string; plan?: string });
    expect(new Set(props.map((p) => p.placement))).toEqual(new Set(["hero", "plan_card", "faq", "sticky", "share_principal", "add_friend", "contact"]));
    expect(props.filter((p) => p.plan).map((p) => p.plan)).toEqual(["s10", "s25", "s50", "unlimited"]);
  });

  it("puts LINE before email and has no phone number or tel: link", () => {
    const html = render(true);
    const links = hrefs(html);
    expect(links.some((h) => h.startsWith("tel:"))).toBe(false);
    expect(textOf(html)).not.toMatch(/0\d{1,2}[-\s]?\d{3}[-\s]?\d{3,4}/);
    const contact = html.slice(html.indexOf("school-contact"));
    expect(contact.indexOf("line.me")).toBeLessThan(contact.indexOf("mailto:"));
  });

  it("links only to allowed pages: no Pro game, no 14-day trial, no 'รวม VAT'", () => {
    for (const pilotOpen of [true, false]) {
      const html = render(pilotOpen);
      for (const href of hrefs(html)) {
        const ok = /^https:\/\/line\.me\/R\/(oaMessage\/@202btsbl\/\?text=|share\?text=|ti\/p\/@202btsbl$)/.test(href)
          || href.startsWith("mailto:hello@kruaorry.com")
          || ["/", "/games", "/whiteboard", "/membership", "/resources"].includes(href);
        expect(ok, href).toBe(true);
      }
      const text = textOf(html);
      expect(text).not.toContain("14 วัน");
      expect(text).not.toContain("รวม VAT");
      expect(text).toContain("ไม่ต้องบวก VAT");
      expect(text).toContain("7 วัน");
    }
  });

  it("draws the QR code for the LINE account here, with no outside QR service", async () => {
    const svg = await schoolQrSvg();
    expect(svg.startsWith("<svg")).toBe(true);
    const page = renderToStaticMarkup(await SchoolPage());
    expect(page).toContain(svg);
    expect(page).not.toMatch(/api\.qrserver|chart\.googleapis|quickchart/);
    expect(read("src/app/school/schoolSeo.ts")).toContain("QRCode.toString(SCHOOL_LINE_QR_URL");
  });

  it("makes each of the six icons a button that opens its preview (รอบ 3)", () => {
    const html = render(true);
    const ids = [...html.matchAll(/<button[^>]*data-feature="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["games", "create", "live", "homework", "share", "whiteboard"]);
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(6);
    expect(textOf(html)).toContain("แตะดูตัวอย่าง");
    expect(html).toMatch(/<dialog[^>]*class="kru-school-preview/);
    // the pictures load only once a preview is open: none in the page as first sent
    expect(html).not.toContain("<img");
    expect(html).not.toContain(".webp");
  });

  it("has a one-line preview for each feature, as approved", () => {
    expect(SCHOOL_TEXT.benefits.map((b) => [b.id, b.preview])).toEqual([
      ["games", "เปิดสอนบนจอได้ทันที ดาวน์โหลดได้"],
      ["create", "ใส่คำถาม รูป เสียงของครูเอง"],
      ["live", "นักเรียนเล่นพร้อมกันได้ 60 คน"],
      ["homework", "สั่งงานไม่จำกัด งานละ 200 คน"],
      ["share", "คัดลอกเกมเพื่อนครูไปแก้ใช้ต่อ"],
      ["whiteboard", "เขียนสอนหน้าห้องได้ทุกวิชา"],
    ]);
    for (const b of SCHOOL_TEXT.benefits) expect(featurePreviewSrc(b.id)).toBe(`/school/preview-${b.id}.webp`);
  });

  it("ships a 1200×750 webp under 150KB for every preview", () => {
    for (const b of SCHOOL_TEXT.benefits) {
      const file = readFileSync(join(root, "public", featurePreviewSrc(b.id)));
      expect(file.length, b.id).toBeLessThanOrEqual(150 * 1024);
      expect(file.subarray(0, 4).toString("latin1")).toBe("RIFF");
      expect(file.subarray(8, 16).toString("latin1")).toBe("WEBPVP8 ");
      expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff], b.id).toEqual([1200, 750]);
    }
  });

  it("reports opening a preview and its LINE button with allowed properties only", () => {
    expect(sanitizeProperties({ feature: "whiteboard" })).toEqual({ feature: "whiteboard" });
    expect(sanitizeProperties({ placement: "preview_live" })).toEqual({ placement: "preview_live" });
    const source = read("src/app/school/FeaturePreview.tsx");
    expect(source).toContain("trackEvent(\"school_feature_preview\", { feature: FEATURES[i].id })");
    expect(source).toContain("placement={`preview_${feature.id}`}");
    expect(source).toContain("lineOaMessageUrl(QUOTE_MESSAGE)");
    // a modal <dialog>: Esc, focus trap and screen readers come with showModal()
    expect(source).toContain("showModal()");
    // no link to any game: the preview has one button only (LINE)
    expect(source).not.toMatch(/href=["{`][^"}`]*(\/games\/|\/play|\/s\/)/);
  });

  it("never links to a game or shows an email in the page (only the school contact address)", () => {
    for (const pilotOpen of [true, false]) {
      const html = render(pilotOpen);
      expect(html).not.toMatch(/\/games\/[A-Za-z0-9]|\/play\b|\/s\/[A-Za-z0-9]/);
      const emails = [...decode(html).matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)].map((m) => m[0]);
      expect(new Set(emails)).toEqual(new Set(["hello@kruaorry.com"]));
    }
  });

  it("hides the preview on paper and the sticky LINE bar while a preview is open", () => {
    const css = read("src/app/school/school.css");
    expect(css).toContain("html.kru-school-preview-open .kru-school-sticky { display: none; }");
    expect(printHidden(css)).toContain(".kru-school-preview");
  });

  it("describes the four plans as offers in THB from the site's Organization", () => {
    const data = schoolJsonLd(true) as { "@type": string; offers: { price: number; priceCurrency: string; seller: { "@id": string } }[] };
    expect(data["@type"]).toBe("Product");
    expect(data.offers.map((o) => o.price)).toEqual([4990, 9900, 16900, 24900]);
    expect(data.offers.every((o) => o.priceCurrency === "THB" && o.seller["@id"] === "https://kruaorry.com/#organization")).toBe(true);
    expect((schoolJsonLd(false) as typeof data).offers.map((o) => o.price)).toEqual([6900, 12900, 19900, 29900]);
  });

  it("shows the school-pack card right after Teacher Pro (home pricing and membership wizard)", () => {
    const wizard = read("src/app/membership/WizardSteps.tsx");
    const pricing = read("src/app/landing/PricingSection.tsx");
    expect(wizard).toContain('<SchoolPackCard placement="membership_wizard" />');
    expect(pricing).toContain('<SchoolPackCard placement="pricing" className="kru-pricing__school-card" />');
    // straight after the Teacher Pro card, still inside the price grid
    expect(pricing.indexOf("<SchoolPackCard")).toBeGreaterThan(pricing.indexOf('id="pricing-pro"'));
    expect(pricing.indexOf("<SchoolPackCard")).toBeLessThan(pricing.indexOf("founderPlan && founder &&"));
    // the old small text link is gone
    expect(wizard + pricing).not.toContain("สำหรับโรงเรียน: แพ็กโรงเรียน →");
    expect(read("src/app/landing/pricing.css")).toContain(".kru-pricing__school-card { grid-column: 2; }");
  });
});

describe("school-pack card numbers (from schoolPack.ts)", () => {
  const render = (pilotOpen: boolean) =>
    renderToStaticMarkup(React.createElement(SchoolPackCard, { placement: "pricing", pilotOpen })).replace(/<!-- -->/g, "");

  it("works the numbers out from the plans and the single Teacher Pro price", () => {
    for (const pilotOpen of [true, false]) {
      const kind = pilotOpen ? "pilot" : "regular";
      const each = SCHOOL_PLANS.filter((p) => p.seats).map((p) => Math.floor(planPrice(p, kind, pilotOpen) / (p.seats as number)));
      const s10 = SCHOOL_PLANS.find((p) => p.id === "s10")!;
      const s = schoolPackSavings(pilotOpen);
      expect(s.single).toBe(TEACHER_PRO_SINGLE_PRICE);
      expect([s.minEach, s.maxEach]).toEqual([Math.min(...each), Math.max(...each)]);
      expect(s.maxSavingPercent).toBe(Math.floor((1 - Math.min(...each) / TEACHER_PRO_SINGLE_PRICE) * 100));
      expect(s.example).toEqual({ teachers: 10, singleTotal: 10 * TEACHER_PRO_SINGLE_PRICE, pack: planPrice(s10, kind, pilotOpen), save: 10 * TEACHER_PRO_SINGLE_PRICE - planPrice(s10, kind, pilotOpen) });
    }
  });

  it("pilot prices: 338–499 a teacher, up to 51% off, 10 teachers 6,990 → 4,990", () => {
    expect(schoolPackSavings(true)).toEqual({
      kind: "pilot", single: 699, minEach: 338, maxEach: 499, maxSavingPercent: 51,
      example: { teachers: 10, singleTotal: 6990, pack: 4990, save: 2000 },
    });
    const html = render(true);
    expect(html).toContain("ประหยัดสูงสุด 51%");
    expect(html).toContain("เฉลี่ยเหลือคนละ 338–499 บาท/ปี");
    expect(html).toContain("จากปกติคนละ <s>699</s> บาท");
    expect(html).toContain("ซื้อรายคน 6,990 → แพ็ก 4,990");
    expect(html).toContain("ประหยัด 2,000 บาท");
    expect(html).toContain("คิดเมื่อใช้ครบจำนวนที่นั่งในแพ็ก");
    expect(html).toMatch(/<a [^>]*href="\/school"/);
    expect(html).toContain('data-placement="pricing"');
  });

  it("after the pilot ends the card switches to regular prices by itself", () => {
    expect(schoolPackSavings(false)).toEqual({
      kind: "regular", single: 699, minEach: 398, maxEach: 690, maxSavingPercent: 43,
      example: { teachers: 10, singleTotal: 6990, pack: 6900, save: 90 },
    });
    const html = render(false);
    expect(html).toContain("ประหยัดสูงสุด 43%");
    expect(html).toContain("เฉลี่ยเหลือคนละ 398–690 บาท/ปี");
    expect(html).toContain("ซื้อรายคน 6,990 → แพ็ก 6,900");
    expect(html).toContain("ประหยัด 90 บาท");
  });

  it("has no number typed in by hand and reports school_cta_click with its placement", () => {
    const card = read("src/components/SchoolPackCard.tsx");
    const jsx = card.slice(card.indexOf("return ("));
    expect(jsx).not.toMatch(/\b(338|499|699|4,?990|6,?990|2,?000|5[12])\b/);
    expect(card).toContain('trackEvent("school_cta_click", { placement })');
    expect(sanitizeProperties({ placement: "membership_wizard" })).toEqual({ placement: "membership_wizard" });
  });
});

describe("/school รอบ 5: โรงเรียนรัฐ / เอกชน / สถาบันกวดวิชา", () => {
  it("reads ?type= and falls back to โรงเรียนรัฐ", () => {
    expect(parseSchoolSegment("")).toBe("public");
    expect(parseSchoolSegment("?type=private")).toBe("private");
    expect(parseSchoolSegment("?type=tutor&x=1")).toBe("tutor");
    expect(parseSchoolSegment("?type=bogus")).toBe("public");
    expect(SCHOOL_SEGMENTS.map((s) => s.label)).toEqual(["โรงเรียนรัฐ", "โรงเรียนเอกชน", "สถาบันกวดวิชา"]);
  });

  it("รัฐ keeps the 4 steps; เอกชน and กวดวิชา get the 3 prepaid steps", () => {
    expect(schoolSteps("public").map((s) => s.short)).toEqual(["ใบเสนอราคา", "ใบสั่งซื้อ", "เปิดสิทธิ์ 2 วัน", "ชำระภายใน 30 วัน"]);
    for (const seg of ["private", "tutor"] as const) {
      expect(schoolSteps(seg).map((s) => s.short)).toEqual(["ใบเสนอราคา", "โอนเงิน", "เปิดสิทธิ์ภายใน 1 วันทำการ"]);
    }
  });

  it("changes the quote message per chip and still fills the member's school", () => {
    expect(segmentQuoteMessage(QUOTE_MESSAGE, "public")).toBe(QUOTE_MESSAGE);
    const priv = segmentQuoteMessage(QUOTE_MESSAGE, "private");
    expect(priv.split("\n")[0]).toBe("ขอใบเสนอราคาแพ็กโรงเรียน KruAorry (โรงเรียนเอกชน)");
    expect(priv.split("\n").slice(1).join("\n")).toBe(QUOTE_MESSAGE.split("\n").slice(1).join("\n"));
    const tutor = segmentQuoteMessage(QUOTE_MESSAGE, "tutor");
    expect(tutor).toContain("\nชื่อสถาบัน:\n");
    expect(tutor).toContain("\nจำนวนติวเตอร์:");
    expect(tutor).not.toContain("ชื่อโรงเรียน:");
    const plan = segmentQuoteMessage(planQuoteMessage(SCHOOL_PLANS[0], "pilot", true), "private");
    expect(plan.split("\n")[0]).toMatch(/\(โรงเรียนเอกชน\)$/);
    expect(segmentQuoteMessage(QUESTION_MESSAGE, "tutor")).toBe(QUESTION_MESSAGE);
    const school = { name: "สถาบันทดสอบ", province: "เลย" };
    expect(fillQuoteFields(tutor, school)).toContain("ชื่อสถาบัน: สถาบันทดสอบ\nจังหวัด: เลย\nจำนวนติวเตอร์:");
    expect(fillQuoteFields(priv, school)).toContain("ชื่อโรงเรียน: สถาบันทดสอบ\nจังหวัด: เลย");
    const href = segmentQuoteHref(lineOaMessageUrl(QUOTE_MESSAGE), "tutor");
    expect(href).toBe(lineOaMessageUrl(tutor));
    expect(fillQuoteHref(href, school)).toBe(lineOaMessageUrl(fillQuoteFields(tutor, school)));
    expect(segmentQuoteHref(lineShareUrl(QUOTE_MESSAGE), "tutor")).toBe(lineShareUrl(QUOTE_MESSAGE));
  });

  it("starts on โรงเรียนรัฐ with three chips above the steps, hidden on paper", () => {
    const html = render(true);
    const chips = html.slice(html.indexOf("kru-school-segments"), html.indexOf("</div>", html.indexOf("kru-school-segments")));
    expect(html.slice(html.lastIndexOf("<div", html.indexOf("kru-school-segments")), html.indexOf("kru-school-segments") + 40)).toContain("kru-school-noprint");
    expect(chips.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(chips).toMatch(/aria-pressed="true"[^>]*>โรงเรียนรัฐ</);
    expect(html.indexOf("kru-school-segments")).toBeGreaterThan(html.indexOf('id="school-steps"'));
    expect(textOf(html)).toContain("ชำระภายใน 30 วัน");
    // every LINE click carries the segment
    for (const link of lineLinks(html)) expect(link.events[0].properties.segment).toBe("public");
    expect(hrefs(html).some((h) => h.startsWith("tel:"))).toBe(false);
  });

  it("adds the two FAQ items and reports the chip with school_segment_select", () => {
    const html = textOf(render(true));
    expect(html).toContain("โรงเรียนเอกชน / สถาบันกวดวิชาซื้อได้ไหม");
    expect(html).toContain("ได้ ราคาเดียวกัน โอนแล้วเปิดสิทธิ์ภายใน 1 วันทำการ");
    expect(html).toContain("สถาบันกวดวิชานำใบงานไปทำชีทได้ไหม");
    expect(html).toContain("ห้ามลบโลโก้ KruAorry");
    expect(sanitizeProperties({ segment: "tutor" })).toEqual({ segment: "tutor" });
    const source = read("src/app/school/SchoolSegment.tsx");
    expect(source).toContain('trackEvent("school_segment_select", { segment: next })');
  });
});
