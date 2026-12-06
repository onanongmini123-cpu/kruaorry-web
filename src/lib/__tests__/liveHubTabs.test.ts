import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HUB_TABS, SETS_PREVIEW, isHubTab, nextHubTab, previewSets } from "@/lib/liveHubTabs";
import { liveText } from "@/lib/liveQuizText";

const page = readFileSync(join(__dirname, "..", "..", "app", "app", "live", "page.tsx"), "utf8");

describe("สร้างเกมเอง hub tabs", () => {
  it("has three windows: sets, homework, tools", () => {
    expect(HUB_TABS).toEqual(["sets", "homework", "tools"]);
    expect(isHubTab("tools")).toBe(true);
    expect(isHubTab("games")).toBe(false);
    expect(isHubTab(null)).toBe(false);
  });

  it("folds the set list to the newest three until opened", () => {
    const sets = Array.from({ length: 12 }, (_, index) => index);
    expect(SETS_PREVIEW).toBe(3);
    expect(previewSets(sets, false)).toEqual([0, 1, 2]);
    expect(previewSets(sets, true)).toHaveLength(12);
    expect(previewSets([0, 1], false)).toEqual([0, 1]);
  });

  it("moves between tabs with the arrow keys, Home and End", () => {
    expect(nextHubTab("sets", "ArrowRight")).toBe("homework");
    expect(nextHubTab("tools", "ArrowRight")).toBe("sets");
    expect(nextHubTab("sets", "ArrowLeft")).toBe("tools");
    expect(nextHubTab("homework", "Home")).toBe("sets");
    expect(nextHubTab("homework", "End")).toBe("tools");
    expect(nextHubTab("homework", "Enter")).toBeNull();
  });

  it("labels the tabs in Thai and English", () => {
    const th = liveText("th");
    const en = liveText("en");
    expect(th.tabSets(12)).toBe("ชุดคำถาม (12)");
    expect(th.tabSets(null)).toBe("ชุดคำถาม");
    expect(th.tabHomework(3)).toBe("การบ้าน (3)");
    expect(th.tabHomework(0)).toBe("การบ้าน");
    expect(th.tabTools).toBe("เครื่องมือ");
    expect(th.showAllSets(12)).toBe("ดูทั้งหมด 12 ชุด");
    expect(en.tabSets(12)).toBe("Question sets (12)");
    expect(en.showAllSets(12)).toBe("Show all 12 sets");
  });

  it("wires the tabs as an accessible tab list with one panel each", () => {
    expect(page).toContain('role="tablist"');
    expect(page).toContain('role="tab"');
    expect(page).toContain("aria-selected={hubTab === id}");
    for (const id of HUB_TABS) {
      expect(page).toContain(`id="live-panel-${id}"`);
      expect(page).toContain(`hidden={hubTab !== "${id}"}`);
    }
    expect(page).toContain("previewSets(sets, showAllSets)");
    expect(page).toContain("aria-expanded={showAllSets}");
    expect(page).toContain("showEmpty onCount={setHomeworkCount}");
  });
});
