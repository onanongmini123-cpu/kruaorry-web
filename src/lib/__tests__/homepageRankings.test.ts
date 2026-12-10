import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildRankingRows, parseHomepageRankings, RANKING_MIN_ITEMS } from "@/lib/homepageRankings";
import { HomepageRankings } from "@/app/landing/HomepageRankings";
import { ResourceCard } from "@/components/ui/ResourceCard";
import type { Resource } from "@/lib/data";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const resource = (n: number): Resource => ({
  id: uuid(n), title: `สื่อ ${n}`, meta: "", description: null, category: "ภาษาอังกฤษ", affordance: "web_app", coverImageUrl: null,
  tags: [], gradeLevels: ["p1"], accessMode: "public", requiredPlanIds: [], requiredPlanNames: [], free: true, isNew: false,
  fileSize: null, featuredRank: null, reviewAverage: null, reviewCount: 0,
});
const catalogue = Array.from({ length: 12 }, (_, i) => resource(i + 1));
const entries = (...ns: number[]) => ns.map((n) => ({ id: uuid(n) }));

describe("homepage rankings data", () => {
  it("validates the database answer and keeps ids and counts only", () => {
    const parsed = parseHomepageRankings({
      hearts: [{ id: uuid(1), count: 5 }, { id: "not-a-uuid" }, null, { id: uuid(1) }],
      popular: { basis: "30d", items: entries(2, 3) },
      newest: entries(4),
      heart_counts: { [uuid(1)]: 5, [uuid(2)]: 0, [uuid(3)]: -1, "bad": 2, [uuid(4)]: 1.5, [uuid(5)]: 3 },
      user_id: "secret", email: "secret@example.com",
    });
    expect(parsed).toEqual({
      hearts: [uuid(1)], popular: [uuid(2), uuid(3)], popularBasis: "30d", newest: [uuid(4)],
      heartCounts: { [uuid(1)]: 5, [uuid(5)]: 3 },
    });
    expect(JSON.stringify(parsed)).not.toMatch(/secret|user_id|email/);
    for (const bad of [null, undefined, "x", 3, []]) expect(parseHomepageRankings(bad)).toBeNull();
    expect(parseHomepageRankings({ popular: { basis: "weird", items: [] } })?.popularBasis).toBe("all_time");
  });

  it("builds a row only when it has at least three published items, skips ids missing from the catalogue, keeps order", () => {
    const rows = buildRankingRows({
      hearts: [uuid(10), uuid(11), uuid(12)],
      popular: [uuid(3), uuid(99), uuid(1), uuid(2)],
      popularBasis: "30d",
      newest: [uuid(6), uuid(7)],
      heartCounts: {},
    }, catalogue);
    expect(RANKING_MIN_ITEMS).toBe(3);
    expect(rows.map((row) => row.key)).toEqual(["popular"]);
    expect(rows[0].items.map((item) => item.id)).toEqual([uuid(3), uuid(1), uuid(2)]);
  });

  it("caps a row at ten and returns no rows without rankings", () => {
    const rows = buildRankingRows({ hearts: [], popular: catalogue.map((item) => item.id), popularBasis: "all_time", newest: [], heartCounts: {} }, catalogue);
    expect(rows[0].items).toHaveLength(10);
    expect(buildRankingRows(null, catalogue)).toEqual([]);
  });

  it("shows a card in one row only: popular skips what newest shows and fills from its own next ids", () => {
    const rows = buildRankingRows({
      hearts: [], popularBasis: "all_time", heartCounts: {},
      newest: [uuid(1), uuid(2), uuid(3)],
      popular: [uuid(2), uuid(4), uuid(1), uuid(5), uuid(6)],
    }, catalogue);
    expect(rows.map((row) => row.key)).toEqual(["newest", "popular"]);
    expect(rows[1].items.map((item) => item.id)).toEqual([uuid(4), uuid(5), uuid(6)]);
  });

  it("keeps a row with its repeats when skipping them would leave fewer than three cards", () => {
    const rows = buildRankingRows({
      hearts: [], popularBasis: "all_time", heartCounts: {},
      newest: [uuid(1), uuid(2), uuid(3)],
      popular: [uuid(1), uuid(2), uuid(3), uuid(4)],
    }, catalogue);
    // Without repeats popular would have only uuid(4): it is shown as its own full list instead of hidden.
    expect(rows.map((row) => row.key)).toEqual(["newest", "popular"]);
    expect(rows[1].items.map((item) => item.id)).toEqual([uuid(1), uuid(2), uuid(3), uuid(4)]);
  });

  it("a row too short to show does not take cards away from the next row", () => {
    const rows = buildRankingRows({
      hearts: [], popularBasis: "all_time", heartCounts: {},
      newest: [uuid(1), uuid(2)],
      popular: [uuid(1), uuid(2), uuid(3)],
    }, catalogue);
    expect(rows.map((row) => row.key)).toEqual(["popular"]);
    expect(rows[0].items.map((item) => item.id)).toEqual([uuid(1), uuid(2), uuid(3)]);
  });

  it("never lists an item that is not in the (published-only) catalogue, so a draft id is dropped", () => {
    const rows = buildRankingRows({ hearts: [], popular: [uuid(100), uuid(101), uuid(102)], popularBasis: "all_time", newest: [], heartCounts: {} }, catalogue);
    expect(rows).toEqual([]);
  });
});

describe("homepage rankings view", () => {
  it("renders nothing when no row qualifies (the section stays hidden)", () => {
    expect(renderToStaticMarkup(React.createElement(HomepageRankings, { rows: [], heartCounts: {} }))).toBe("");
  });

  it("renders the two Thai headings (newest, popular) with cards, tier badge and tags", () => {
    const rows = buildRankingRows({
      hearts: [uuid(1), uuid(2), uuid(3)], popular: [uuid(4), uuid(5), uuid(6)], popularBasis: "30d", newest: [uuid(7), uuid(8), uuid(9)], heartCounts: { [uuid(1)]: 12 },
    }, catalogue);
    const html = renderToStaticMarkup(React.createElement(HomepageRankings, { rows, heartCounts: { [uuid(1)]: 12 } }));
    for (const heading of ["🔥 ยอดนิยม", "🆕 ใหม่ล่าสุด"]) expect(html).toContain(heading);
    // The most-hearted row was removed (it duplicated popular).
    expect(html).not.toContain("ครูกดหัวใจมากที่สุด");
    // Order on the page: newest, then popular.
    expect(html.indexOf("🆕 ใหม่ล่าสุด")).toBeLessThan(html.indexOf("🔥 ยอดนิยม"));
    expect(html).toContain("ใช้ฟรี");
    expect(html.match(/<article/g)).toHaveLength(6);
    expect(html).toContain("tabindex=\"0\"");
  });

  it("shows the heart chip only above zero", () => {
    const card = (heartCount?: number) => renderToStaticMarkup(React.createElement(ResourceCard, { title: "x", deliveryMode: "web_app", accessTier: "free", href: "/x", heartCount }));
    expect(card(3)).toContain("ครูกดหัวใจ 3 คน");
    expect(card(0)).not.toContain("ครูกดหัวใจ");
    expect(card(undefined)).not.toContain("ครูกดหัวใจ");
  });
});
