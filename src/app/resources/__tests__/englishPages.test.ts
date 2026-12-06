import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_ENTITLEMENTS } from "@/lib/entitlement";
import { safeAuthNext, englishAuthDestination } from "@/lib/authReturnPath";
import { downloadLoginHref } from "@/lib/downloadReturnPath";
import { SITE_EN } from "@/lib/siteText";
import { publicResourceAction, toPublicResource, type PublicResource, type PublicResourceViewer } from "../catalog";
import { englishResourceAction, resourceAccessCopyEn } from "../detailCopyEn";

// เว็บ 2 ภาษา (ธ.ค. 2569): /en/resources and /en/resources/<key>. Resource titles and descriptions are
// teachers' own Thai text: the English pages show them as written, marked "Content in Thai".
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rows = [
  { id: id(1), slug: "count-to-ten", status: "published", title: "เกมนับเลข", meta: "เกมนับเลขสนุก ๆ", description: "รายละเอียด", category: "คณิตศาสตร์", delivery_mode: "web_app", cover_image_url: null, tags: ["นับเลข"], grade_levels: ["p1", "p2"], access_mode: "public", is_new: true, review_count: 2, review_average: 5, youtube_video_id: "dQw4w9WgXcQ" },
  { id: id(2), slug: null, status: "published", title: "แม่แบบตารางสอน", meta: "", description: "ใช้ทำตารางสอน", category: "ธุรการครู", delivery_mode: "file_download", cover_image_url: null, tags: [], grade_levels: ["all"], access_mode: "authenticated", is_new: false, review_count: 0 },
  { id: id(3), slug: "pro-pack", status: "published", title: "ชุดใบงาน Pro", meta: "", description: "", category: "ภาษาอังกฤษ", delivery_mode: "file_download", cover_image_url: null, tags: [], grade_levels: ["p3"], access_mode: "plans", required_plan_ids: ["founder", "teacher"], required_plan_names: ["Founder 100", "Teacher Pro"], is_new: false, review_count: 0 },
];
const resources = rows.map((row) => {
  const resource = toPublicResource(row) as PublicResource;
  return row.id === id(3) ? { ...resource, previewImages: ["https://abc.supabase.co/storage/v1/object/public/resource-covers/previews/r/a.webp"], trialAvailable: true } : resource;
});
const guest: PublicResourceViewer = { authenticated: false, role: null, entitlements: EMPTY_ENTITLEMENTS };
const member: PublicResourceViewer = { authenticated: true, role: "member", entitlements: EMPTY_ENTITLEMENTS };
let viewer = guest;

vi.mock("@/app/resources/data", () => ({
  loadPublicResources: async () => ({ status: "ready", resources }),
  loadPublicResourceViewer: async () => viewer,
  loadRelatedResources: async (item: PublicResource) => resources.filter((other) => other.id !== item.id),
  resolvePublicResource: async (key: string) => {
    const resource = resources.find((item) => item.slug === key || item.id === key);
    return resource
      ? { status: "found", resource, canonicalPath: `/resources/${resource.slug ?? resource.id}`, redirectTo: null }
      : { status: "not_found" };
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  permanentRedirect: (to: string) => { throw new Error(`redirect ${to}`); },
  // ไทย | English and "View in English" change the language in place (router.refresh only).
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => "/",
}));

async function render(node: unknown): Promise<string> {
  let element = node as React.ReactElement;
  while (React.isValidElement(element) && typeof element.type === "function" && element.type.constructor.name === "AsyncFunction") {
    element = await (element.type as (props: unknown) => Promise<React.ReactElement>)(element.props);
  }
  return renderToStaticMarkup(element);
}
/** Thai words in the page, apart from styles. */
const thaiIn = (html: string) => [...new Set(html.replace(/<style[\s\S]*?<\/style>/g, "").match(/[฀-๿][฀-๿\s.]*/g) ?? [])].map((text) => text.trim());
const RESOURCE_WORDS = rows.flatMap((row) => [row.title, row.meta, row.description, row.category, ...row.tags]).filter(Boolean);
/** Part of a teacher's own text (a title, description, category or tag). */
const isResourceText = (text: string) => RESOURCE_WORDS.some((words) => words.includes(text));

describe("English library (/en/resources)", () => {
  it("is English apart from the teachers' own Thai text, which is marked, and its links stay in /en", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/page")).default;
    const html = await render(await page({ searchParams: Promise.resolve({}) }));
    expect(html).toContain('lang="en"');
    expect(html).toContain('action="/en/resources"');
    expect(html).toContain('href="/en/resources/count-to-ten"');
    expect(html).toContain(`href="/en/resources/${id(2)}"`);
    expect(html).toContain('href="/en/login?mode=signup"');
    expect(html.match(/Content in Thai/g)?.length).toBe(3);
    // No link to a Thai page: ไทย in the ไทย | English switch is a button that changes this page in place.
    expect(html).not.toMatch(/href="\/(resources|login|games|membership|app)\b/);
    expect(html).toMatch(/<button type="button" lang="th"[^>]*>(<[^>]+>)*ไทย/);
    // Only the resources' own words and the ไทย | English switch are Thai.
    expect(thaiIn(html).filter((text) => !isResourceText(text) && text !== "ไทย")).toEqual([]);
  });

  it("is indexed only unfiltered, with the Thai page as its pair", async () => {
    const { generateMetadata } = await import("@/app/en/resources/page");
    expect((await generateMetadata({ searchParams: Promise.resolve({ q: "x" }) })).robots).toEqual({ index: false, follow: true });
    const meta = await generateMetadata({ searchParams: Promise.resolve({}) });
    expect(meta.alternates).toEqual({ canonical: "/en/resources", languages: { th: "/resources", en: "/en/resources", "x-default": "/resources" } });
  });
});

describe("English resource page (/en/resources/<key>)", () => {
  it("a free game: English labels and button, Thai content marked, no reviews or Thai structured data", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/[key]/page")).default;
    const html = await render(await page({ params: Promise.resolve({ key: "count-to-ten" }) }));
    expect(html).toContain("<h1>เกมนับเลข</h1>");
    expect(html).toContain("Content in Thai");
    expect(html).toContain("Play free");
    expect(html).toContain("Grade 1–2");
    expect(html).toContain("How to play (video)");
    expect(html).toContain('href="/en/resources"');
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain("kru-feedback");
    expect(thaiIn(html).filter((text) => !isResourceText(text) && text !== "ไทย" && !text.startsWith("ตัวอย่าง"))).toEqual([]);
  });

  it("a Pro resource says the membership page is Thai and how membership is paid, without prices", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/[key]/page")).default;
    const html = await render(await page({ params: Promise.resolve({ key: "pro-pack" }) }));
    expect(html).toContain(SITE_EN.actions.getPro);
    expect(html).toContain("bank transfer in Thai baht");
    expect(html).toContain("cards from abroad aren&#x27;t accepted yet");
    expect(html).not.toMatch(/฿|\b(699|79|299|599)\b/);
  });

  it("a member's download opens the English download page", async () => {
    viewer = member;
    const page = (await import("@/app/en/resources/[key]/page")).default;
    const html = await render(await page({ params: Promise.resolve({ key: id(2) }) }));
    expect(html).toContain(`href="/en/download/${id(2)}"`);
    expect(html).toContain("Download the file");
  });

  it("is kept out of search while its content is Thai; the Thai page has no hreflang to it yet", async () => {
    const english = await import("@/app/en/resources/[key]/page");
    const meta = await english.generateMetadata({ params: Promise.resolve({ key: "count-to-ten" }) });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates).toEqual({ canonical: "/en/resources/count-to-ten" });
    const thai = await import("@/app/resources/[key]/page");
    expect((await thai.generateMetadata({ params: Promise.resolve({ key: "count-to-ten" }) })).alternates).toEqual({ canonical: "/resources/count-to-ten" });
  });

  it("an older address moves to the English canonical one", async () => {
    const lookup = await import("@/app/resources/data");
    vi.spyOn(lookup, "resolvePublicResource").mockResolvedValueOnce({ status: "found", resource: resources[0], canonicalPath: "/resources/count-to-ten", redirectTo: "/resources/count-to-ten" });
    const page = (await import("@/app/en/resources/[key]/page")).default;
    await expect(render(await page({ params: Promise.resolve({ key: id(1) }) }))).rejects.toThrow("redirect /en/resources/count-to-ten");
  });
});

describe("English buttons", () => {
  const viewers: PublicResourceViewer[] = [
    guest,
    member,
    { authenticated: true, role: "member", entitlements: { planId: "teacher", features: {} } },
    { authenticated: true, role: "member", entitlements: EMPTY_ENTITLEMENTS, pendingPlanIds: ["teacher"] },
  ];
  it("no Thai in any label or message, and each button does what the Thai one does", () => {
    for (const deliveryMode of ["web_app", "google_template", "google_form", "file_download"] as const) {
      for (const accessMode of ["public", "authenticated", "plans", "locked"] as const) {
        for (const planIds of [["teacher"], ["legacy"]]) {
          const item = { ...resources[0], deliveryMode, accessMode, requiredPlanIds: accessMode === "plans" ? planIds : [], requiredPlanNames: accessMode === "plans" ? ["Teacher Pro"] : [] };
          for (const who of viewers) {
            const thai = publicResourceAction(item, who);
            const english = englishResourceAction(thai, "/en/resources/count-to-ten");
            expect(english.label).not.toMatch(/[฀-๿]/);
            expect(english.canUse).toBe(thai.canUse);
            expect(english.opensNewTab).toBe(thai.opensNewTab);
            if (english.href.startsWith("/en/login")) expect(thai.href).not.toMatch(/^\/(api|download)\//);
            else if (english.href.startsWith("/en/download/")) expect(english.href).toBe(`/en${thai.href}`);
            // Membership buttons open the English membership page: the same wizard, plan and way back.
            else if (english.href.startsWith("/en/membership")) expect(english.href).toBe(`/en${thai.href}`);
            else expect(english.href).toBe(thai.href);
            const copy = resourceAccessCopyEn(item, who, thai);
            expect(`${copy.coverCaption}${copy.heading}${copy.description}`).not.toMatch(/[฀-๿]/);
          }
        }
      }
    }
  });
});

describe("Staying in English through sign-in", () => {
  it("signing in from an English resource page or download comes back to it, in English", () => {
    expect(englishAuthDestination("signin", "/en/resources/count-to-ten")).toBe("/en/resources/count-to-ten");
    expect(englishAuthDestination("signin", `/en/resources/${id(1)}`)).toBe(`/en/resources/${id(1)}`);
    expect(englishAuthDestination("signin", `/en/download/${id(2)}?name=a.pdf`)).toBe(`/en/download/${id(2)}?name=a.pdf`);
    expect(downloadLoginHref(id(2), "a.pdf", false, "en")).toBe(`/en/login?next=${encodeURIComponent(`/en/download/${id(2)}?name=a.pdf`)}`);
    expect(downloadLoginHref(id(2), "a.pdf")).toBe(`/login?next=${encodeURIComponent(`/download/${id(2)}?name=a.pdf`)}`);
  });

  it("does not send anyone off-site or to an unknown page", () => {
    for (const bad of ["https://evil.example/en/resources/x", "//evil.example", "/en/resources/x/y", "/en/download/not-a-uuid", "/en/resources/%2e%2e", "/en/anything"]) {
      expect(["/", "/en/app"]).toContain(englishAuthDestination("signin", bad));
      expect(safeAuthNext(bad)).toBe("/");
    }
  });

  it("the English sign-in button on a resource page asks to come back to it", () => {
    const legacy = { ...resources[0], accessMode: "plans" as const, requiredPlanIds: ["legacy"], requiredPlanNames: ["Old plan"] };
    const english = englishResourceAction(publicResourceAction(legacy, guest), "/en/resources/count-to-ten");
    expect(english.href).toBe(`/en/login?next=${encodeURIComponent("/en/resources/count-to-ten")}`);
  });
});
