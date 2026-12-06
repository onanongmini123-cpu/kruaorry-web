import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { liveText } from "@/lib/liveQuizText";
import { customerBenefitCopy } from "@/lib/benefitCopy";

const page = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

describe("บันไดดาว on สร้างเกมเอง (/app/live)", () => {
  it("offers the star ladder card next to the play modes", () => {
    expect(page).toContain('mode: "ladder", round: 0');
    expect(page).toContain("ladderText(lang).modeName");
    expect(page).toContain("t.onScreen");
  });

  it("plays own sets with their own spare questions only (no borrowing)", () => {
    expect(page).toContain('{screen.mode === "ladder" && <LadderMode {...common} />}');
    expect(page).not.toContain("borrowSpares");
    expect(page).not.toMatch(/<LadderMode[^>]*loadSpares/);
  });

  it("counts six ways to play in the Thai and English copy", () => {
    expect(liveText("th").hubIntro).toContain("เล่นได้ 6 แบบ");
    expect(liveText("th").hubIntro).toContain("บันไดดาว");
    expect(liveText("en").hubIntro).toContain("play it 6 ways");
    expect(liveText("en").hubIntro).toContain("star ladder");
    const benefit = customerBenefitCopy({ featureId: "live_quiz.max_sets", name: "", description: null });
    expect(benefit.description).toContain("เล่นได้ 6 แบบ");
  });
});
