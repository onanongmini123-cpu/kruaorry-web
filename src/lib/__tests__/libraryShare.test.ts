import { describe, expect, it } from "vitest";
import { clipText, facebookShareUrl, libraryShareText, libraryShareUrl, librarySignupHref, lineShareUrl, shareTitleSize } from "../libraryShare";

describe("library share links", () => {
  it("builds the set address on the current site", () => {
    expect(libraryShareUrl("https://kruaorry.com", "a95dc99ad9d0")).toBe("https://kruaorry.com/games/a95dc99ad9d0");
    expect(libraryShareUrl("https://kruaorry.com/", "abc")).toBe("https://kruaorry.com/games/abc");
  });

  it("sends the encoded address to LINE and Facebook", () => {
    const url = "https://kruaorry.com/games/a95dc99ad9d0";
    expect(lineShareUrl(url)).toBe("https://social-plugins.line.me/lineit/share?url=https%3A%2F%2Fkruaorry.com%2Fgames%2Fa95dc99ad9d0");
    expect(facebookShareUrl(url)).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fkruaorry.com%2Fgames%2Fa95dc99ad9d0");
  });

  it("comes back to the same set after signing up", () => {
    expect(librarySignupHref("abc123")).toBe("/login?mode=signup&next=%2Fgames%2Fabc123");
  });

  it("writes a short line for the phone's share menu", () => {
    expect(libraryShareText("  สัตว์น่ารัก ")).toBe('เกม "สัตว์น่ารัก" เปิดเล่นบนจอได้เลย ไม่ต้องสมัคร');
  });
});

describe("share picture text", () => {
  it("keeps short text and clips long text with …", () => {
    expect(clipText(" แม่สี ", 10)).toBe("แม่สี");
    expect(clipText("abcdefghij", 4)).toBe("abcd…");
  });

  it("never cuts a Thai mark away from its consonant", () => {
    expect(clipText("ที่นี่", 2)).toBe("…");
    expect(clipText("กินที่บ้าน", 4)).toBe("กิน…");
  });

  it("does not leave เ แ โ ใ ไ hanging", () => {
    expect(clipText("กเก", 2)).toBe("ก…");
  });

  it("uses bigger letters for shorter names", () => {
    expect(shareTitleSize("แม่สี")).toBe(66);
    expect(shareTitleSize("a".repeat(20))).toBe(56);
    expect(shareTitleSize("a".repeat(30))).toBe(48);
    expect(shareTitleSize("a".repeat(45))).toBe(42);
  });
});
