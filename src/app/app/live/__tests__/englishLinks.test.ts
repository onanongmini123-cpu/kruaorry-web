import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// เว็บ 2 ภาษา: an English teacher in "Make your own" (/app/live) is not sent back to the Thai site.
const source = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");

describe("Make your own: links follow the teacher's language", () => {
  it("home and the games library go to the English site in English", () => {
    expect(source.match(/href=\{lang === "en" \? "\/en" : "\/"\}/g)).toHaveLength(2);
    expect(source).toContain('href={lang === "en" ? "/en/games" : "/games"}');
    expect(source).toContain('router.push(`${lang === "en" ? "/en" : ""}/games/${libraryCode}`)');
    expect(source).not.toMatch(/href="\/(games)?"/);
  });
});
