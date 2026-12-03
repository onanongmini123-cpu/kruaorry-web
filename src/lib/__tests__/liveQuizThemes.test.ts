import { describe, expect, it } from "vitest";
import { AVATARS, LIVE_THEME_IDS, LIVE_THEMES, answerVars, avatar, decorSpot, isLiveThemeId, liveTheme, themeStyle } from "../liveQuizThemes";

describe("live quiz themes", () => {
  it("has five complete themes with Thai and English names", () => {
    expect(LIVE_THEME_IDS).toEqual(["candy", "space", "ocean", "jungle", "classroom"]);
    for (const id of LIVE_THEME_IDS) {
      const theme = LIVE_THEMES[id];
      expect(theme.name.th && theme.name.en, id).toBeTruthy();
      expect(theme.answers, id).toHaveLength(4);
      expect(theme.decor.length, id).toBeGreaterThanOrEqual(6);
      for (const key of ["--t-bg", "--t-surface", "--t-text", "--t-accent", "--t-bar"]) expect(theme.vars[key], `${id} ${key}`).toBeTruthy();
    }
  });

  it("falls back to the default theme for unknown ids", () => {
    expect(liveTheme("nope" as never).id).toBe("candy");
    expect(isLiveThemeId("ocean")).toBe(true);
    expect(isLiveThemeId("OCEAN")).toBe(false);
  });

  it("exposes answer palettes as CSS variables", () => {
    const style = themeStyle(LIVE_THEMES.space);
    expect(style["--a0"]).toBe(LIVE_THEMES.space.answers[0].color);
    expect(style["--a3-edge"]).toBe(LIVE_THEMES.space.answers[3].edge);
    expect(answerVars(LIVE_THEMES.ocean, 5)["--choice"]).toBe(LIVE_THEMES.ocean.answers[1].color);
  });

  it("offers 16 animal avatars and never fails on a bad index", () => {
    expect(AVATARS).toHaveLength(16);
    expect(new Set(AVATARS).size).toBe(16);
    expect(avatar(3)).toBe(AVATARS[3]);
    expect(avatar(-1)).toBe(AVATARS[0]);
    expect(avatar("x")).toBe(AVATARS[0]);
  });

  it("places decorations the same way every time, inside the screen", () => {
    for (let i = 0; i < 16; i += 1) {
      const spot = decorSpot(i, 16);
      expect(spot).toEqual(decorSpot(i, 16));
      expect(spot.left).toBeGreaterThanOrEqual(0);
      expect(spot.left).toBeLessThanOrEqual(95);
      expect(spot.top).toBeGreaterThanOrEqual(0);
      expect(spot.top).toBeLessThanOrEqual(95);
    }
  });
});
