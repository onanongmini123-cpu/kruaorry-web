import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const layout = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
const searchTitle = layout.match(/SEARCH_TITLE = "([^"]+)"/)?.[1] ?? "";

describe("home page search title (SEO review 6 Dec 2026)", () => {
  it("has the words teachers search for and the brand", () => {
    for (const word of ["KruAorry", "ครูอรรี่", "สื่อการสอน", "เกมการศึกษา", "เทมเพลตเอกสาร", "เครื่องมือในห้องเรียน"]) expect(searchTitle).toContain(word);
  });
  it("says it is for everyone, not only teachers", () => {
    expect(layout).toContain("ทั้งครู ผู้ปกครอง และนักเรียน");
  });
  it("is the default <title>, while share cards keep the brand line", () => {
    expect(layout).toContain('title: { default: SEARCH_TITLE, template: "%s | KruAorry" }');
    expect(layout).toContain('SHARE_TITLE = "KruAorry — ครูมีงานเยอะพออยู่แล้ว ให้ครูอรรี่ช่วย"');
    expect(layout).toMatch(/openGraph: \{\s*title,/);
  });
});
