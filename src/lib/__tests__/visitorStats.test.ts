import { describe, expect, it } from "vitest";
import { lastDays, monthGrid, monthTotal, parseUsage, peakDay, shadeLevel, shiftMonth, thaiMonthLabel } from "@/lib/visitorStats";

const days = [
  { date: "2026-11-30", visitors: 31 }, { date: "2026-12-01", visitors: 48 },
  { date: "2026-12-07", visitors: 412 }, { date: "2026-12-08", visitors: 692 }, { date: "2026-12-10", visitors: 30 },
];

describe("visitor stats helpers", () => {
  it("slices, finds the peak and totals a month", () => {
    expect(lastDays(days, 2).map((d) => d.date)).toEqual(["2026-12-08", "2026-12-10"]);
    expect(peakDay(days)).toEqual({ date: "2026-12-08", visitors: 692 });
    expect(peakDay([{ date: "2026-12-01", visitors: 0 }])).toBeNull();
    expect(monthTotal(days, "2026-12")).toBe(1182);
  });
  it("builds a Sunday-first month grid with future days empty", () => {
    const grid = monthGrid(days, "2026-12", "2026-12-10");
    expect(grid.slice(0, 2)).toEqual([null, null]); // 1 Dec 2026 is a Tuesday
    expect(grid[2]).toEqual({ date: "2026-12-01", day: 1, visitors: 48, future: false });
    expect(grid.filter(Boolean)).toHaveLength(31);
    expect(grid.find((c) => c?.date === "2026-12-09")?.visitors).toBe(0);
    expect(grid.find((c) => c?.date === "2026-12-11")).toEqual({ date: "2026-12-11", day: 11, visitors: null, future: true });
  });
  it("shades, moves months and names them in Thai", () => {
    expect([0, 10, 100, 300, 500, 692].map((v) => shadeLevel(v, 692))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(thaiMonthLabel("2026-12")).toBe("ธันวาคม 2569");
  });
  it("parses usage and drops malformed rows", () => {
    expect(parseUsage({ since: "2026-12-10", items: [{ id: "a", slug: "x", title: "T", access_mode: "plans", users: 3 }, { id: 1 }] }))
      .toEqual({ since: "2026-12-10", items: [{ id: "a", slug: "x", title: "T", access_mode: "plans", users: 3 }] });
    expect(parseUsage(null)).toBeNull();
  });
});
