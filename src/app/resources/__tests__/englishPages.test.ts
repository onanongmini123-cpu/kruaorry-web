import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_ENTITLEMENTS } from "@/lib/entitlement";
import { safeAuthNext } from "@/lib/authReturnPath";
import { publicResourceAction, toPublicResource, type PublicResource, type PublicResourceViewer } from "../catalog";
import { englishResourceAction, resourceAccessCopyEn } from "../detailCopyEn";

// เว็บ 2 ภาษา (5 ธ.ค. 2569): /en/resources and /en/resources/<key>.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rows = [
  { id: id(1), slug: "count-to-ten", status: "published", title: "เกมนับเลข", meta: "เกมนับเลขสนุก ๆ", description: "รายละเอียด", category: "คณิตศาสตร์", delivery_mode: "web_app", cover_image_url: null, tags: ["นับเลข"], grade_levels: ["p1", "p2"], access_mode: "public", is_new: true, review_count: 2, review_average: 5, youtube_video_id: "dQw4w9WgXcQ", title_en: "Count to Ten", meta_en: "A fun counting game", description_en: "Count from one to ten.", category_en: "Maths", tags_en: ["counting"] },
  { id: id(2), slug: null, status: "published", title: "แม่แบบตารางสอน", meta: "", description: "ใช้ทำตารางสอน", category: "ธุรการครู", delivery_mode: "google_template", cover_image_url: null, tags: [], grade_levels: ["all"], access_mode: "authenticated", is_new: false, review_count: 0 },
  { id: id(3), slug: "pro-pack", status: "published", title: "ชุดใบงาน Pro", meta: "", description: "", category: "ภาษาอังกฤษ", delivery_mode: "file_download", cover_image_url: null, tags: [], grade_levels: ["p3"], access_mode: "plans", required_plan_ids: ["founder", "teacher"], required_plan_names: ["Founder 100", "Teacher Pro"], is_new: false, review_count: 0, title_en: "Phonics Pack", category_en: "English" },
];
const resources = rows.map((row) => {
  const resource = toPublicResource(row) as PublicResource;
  return row.id === id(3) ? { ...resource, previewImages: ["https://abc.supabase.co/storage/v1/object/public/resource-covers/previews/r/a.webp"], trialAvailable: true } : resource;
});
const guest: PublicResourceViewer = { authenticated: false, role: null, entitlements: EMPTY_ENTITLEMENTS };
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
}));

async function render(node: unknown): Promise<string> {
  let element = node as React.ReactElement;
  while (React.isValidElement(element) && typeof element.type === "function" && element.type.constructor.name === "AsyncFunction") {
    element = await (element.type as (props: unknown) => Promise<React.ReactElement>)(element.props);
  }
  return renderToStaticMarkup(element);
}
const thaiIn = (html: string) => [...new Set(html.replace(/<style[\s\S]*?<\/style>/g, "").match(/[฀-๿][฀-๿\s.]*/g) ?? [])].map((text) => text.trim());

describe("English library (/en/resources)", () => {
  it("shows English text, marks resources with no English yet, and stays in /en", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/page")).default;
    const html = await render(await page({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Count to Ten");
    expect(html).toContain("Phonics Pack");
    expect(html).toContain('action="/en/resources"');
    expect(html).toContain('href="/en/resources/count-to-ten"');
    expect(html).toContain(`href="/en/resources/${id(2)}"`);
    expect(html).toContain("In Thai");
    expect(html).toContain('href="/en/login?mode=signup"');
    // Thai left only where a resource has no English yet, and in the ไทย | English switch.
    expect(thaiIn(html).sort()).toEqual(["ธุรการครู", "แม่แบบตารางสอน", "ใช้ทำตารางสอน", "ไทย"].sort());
  });

  it("is not indexed when filtered", async () => {
    const { generateMetadata } = await import("@/app/en/resources/page");
    expect((await generateMetadata({ searchParams: Promise.resolve({ q: "x" }) })).robots).toEqual({ index: false, follow: true });
    expect((await generateMetadata({ searchParams: Promise.resolve({}) })).alternates?.languages).toEqual({ th: "/resources", en: "/en/resources", "x-default": "/resources" });
  });
});

describe("English resource page (/en/resources/<key>)", () => {
  it("a free game: English text and button, no reviews, no Thai structured data", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/[key]/page")).default;
    const html = await render(await page({ params: Promise.resolve({ key: "count-to-ten" }) }));
    expect(html).toContain("<h1>Count to Ten</h1>");
    expect(html).toContain("Play free");
    expect(html).toContain("Grade 1–2");
    expect(html).toContain("How to play (video)");
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain("kru-feedback");
    expect(thaiIn(html).filter((text) => !["ไทย", "แม่แบบตารางสอน", "ธุรการครู", "ใช้ทำตารางสอน"].includes(text))).toEqual([]);
  });

  it("a Pro resource: the membership page is in Thai, and the button says so", async () => {
    viewer = guest;
    const page = (await import("@/app/en/resources/[key]/page")).default;
    const html = await render(await page({ params: Promise.resolve({ key: "pro-pack" }) }));
    expect(html).toContain("Use with Teacher Pro (page in Thai)");
    expect(html).toContain("Membership details are in Thai for now.");
    expect(html).toContain('href="/membership');
  });

  it("a resource with no English yet is shown in Thai, marked, and kept out of search", async () => {
    const page = (await import("@/app/en/resources/[key]/page"));
    const html = await render(await page.default({ params: Promise.resolve({ key: id(2) }) }));
    expect(html).toContain("In Thai");
    expect(html).toContain("<h1>แม่แบบตารางสอน</h1>");
    expect(html).toContain('href="/en/login?mode=signup"');
    const meta = await page.generateMetadata({ params: Promise.resolve({ key: id(2) }) });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates?.languages).toBeUndefined();
  });

  it("an older address moves to the English canonical one", async () => {
    resources[0] = { ...resources[0] };
    const lookup = await import("@/app/resources/data");
    vi.spyOn(lookup, "resolvePublicResource").mockResolvedValueOnce({ status: "found", resource: resources[0], canonicalPath: "/resources/count-to-ten", redirectTo: "/resources/count-to-ten" });
    const page = (await import("@/app/en/resources/[key]/page")).default;
    await expect(render(await page({ params: Promise.resolve({ key: id(1) }) }))).rejects.toThrow("redirect /en/resources/count-to-ten");
  });
});

describe("English words for every button", () => {
  const viewers: PublicResourceViewer[] = [
    guest,
    { authenticated: true, role: "member", entitlements: EMPTY_ENTITLEMENTS },
    { authenticated: true, role: "member", entitlements: { planId: "teacher", features: {} } },
    { authenticated: true, role: "member", entitlements: EMPTY_ENTITLEMENTS, pendingPlanIds: ["teacher"] },
  ];
  it("no Thai is left in any label, and the button still goes where the Thai one goes", () => {
    for (const deliveryMode of ["web_app", "google_template", "google_form", "file_download"] as const) {
      for (const accessMode of ["public", "authenticated", "plans", "locked"] as const) {
        for (const planIds of [["teacher"], ["legacy"]]) {
          const item = { ...resources[0], deliveryMode, accessMode, requiredPlanIds: accessMode === "plans" ? planIds : [], requiredPlanNames: accessMode === "plans" ? ["Teacher Pro"] : [] };
          for (const who of viewers) {
            const thai = publicResourceAction(item, who);
            const english = englishResourceAction(thai);
            expect(english.label).not.toMatch(/[฀-๿]/);
            expect(english.canUse).toBe(thai.canUse);
            if (!english.href.startsWith("/en/login")) expect(english.href).toBe(thai.href);
            const copy = resourceAccessCopyEn(item, who, thai);
            expect(`${copy.coverCaption}${copy.heading}${copy.description}`).not.toMatch(/[฀-๿]/);
          }
        }
      }
    }
  });

  it("signing in from an English resource page comes back to it", () => {
    expect(safeAuthNext("/en/resources/count-to-ten")).toBe("/en/resources/count-to-ten");
    expect(safeAuthNext(`/en/resources/${id(1)}`)).toBe(`/en/resources/${id(1)}`);
    expect(safeAuthNext("/en/resources/count-to-ten/x")).not.toBe("/en/resources/count-to-ten/x");
  });
});
