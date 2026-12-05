import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./LandingExperience.tsx", import.meta.url), "utf8");

// ครูเลือก 5 ธ.ค.: ปุ่ม English เล็ก ๆ บนหน้าแรก ไปคลังเกมภาษาอังกฤษ ส่วนอื่นของหน้าแรกเหมือนเดิม
describe("homepage English link", () => {
  it("links the English games library, marked English, and remembers the choice", () => {
    expect(source).toContain('<Link href="/en/games" lang="en" hrefLang="en" className="kru-home-englishlink" onClick={() => rememberLiveLang("en")}>');
  });

  it("sits in the header just before the Thai games link", () => {
    const english = source.indexOf('className="kru-home-englishlink"');
    const games = source.indexOf('<Link href="/games" className="kru-home-gameslink">');
    expect(english).toBeGreaterThan(source.indexOf('className="kru-public-header__inner"'));
    expect(english).toBeLessThan(games);
  });
});
