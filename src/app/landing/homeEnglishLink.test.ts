import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./LandingExperience.tsx", import.meta.url), "utf8");
const myHome = readFileSync(new URL("./MyHome.tsx", import.meta.url), "utf8");
const header = source.slice(source.indexOf("<header"), source.indexOf("</header>"));

// ครูเลือก 5 ธ.ค.: ปุ่ม English เล็ก ๆ บนหน้าแรก ไปหน้าแรกภาษาอังกฤษ (/en, เว็บ 2 ภาษา) ส่วนอื่นของหน้าแรกเหมือนเดิม
// และเอา "เกมจากเพื่อนครู" ออกจากแถบบน ให้อยู่ในเมนูพอ
describe("homepage header", () => {
  it("translates the home page where it is (no other page opens), marked English; the choice is remembered", () => {
    // เว็บ 2 ภาษา แบบ Kahoot (6 ธ.ค.): the button changes the language at the same address (LangButton → chooseSiteLang).
    expect(header).toContain('<LangButton to="en" label="English" className="kru-home-englishlink">');
    expect(header).not.toContain('href="/en"');
  });

  it("no longer has the เกมจากเพื่อนครู link; the menus below still do", () => {
    expect(header).not.toContain('href="/games"');
    expect(source).toContain('title: "เกมจากเพื่อนครู", desc: "เกมพร้อมเล่น เปิดบนจอได้ทันที", href: "/games"');
    expect(myHome).toContain('label: "เกมจากเพื่อนครู", href: "/games"');
  });

  it("shows EN in the same row as the sign-in buttons on phones (not on a row of its own)", () => {
    const css = readFileSync(new URL("../globals.css", import.meta.url), "utf8");
    const phones = css.slice(css.indexOf("@media (max-width: 480px) {\n  .kru-public-header__inner { column-gap"));
    expect(phones).toContain(".kru-public-header__spacer { display: none; }");
    expect(phones).toContain(".kru-home-englishlink { margin-left: auto;");
    expect(phones).toContain(".kru-home-englishlink__short { display: inline; }");
    expect(phones).not.toMatch(/\.kru-home-englishlink \{[^}]*order:/);
    expect(header).toContain('<span className="kru-home-englishlink__short" aria-hidden="true">EN</span>');
  });
});
