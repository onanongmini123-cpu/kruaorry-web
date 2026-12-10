import { describe, expect, it } from "vitest";
import { lineLinkMessage, lineLinkSendHref, parseLineLink } from "@/lib/lineLink";

describe("LINE link (087)", () => {
  it("parses the RPC answer and rejects anything odd", () => {
    expect(parseLineLink({ linked: true })).toEqual({ linked: true });
    expect(parseLineLink({ linked: false, code: "KL-7Q4M2X9P", expires_at: "2026-12-17T00:00:00Z" }))
      .toEqual({ linked: false, code: "KL-7Q4M2X9P", expiresAt: "2026-12-17T00:00:00Z" });
    for (const bad of [null, "x", { linked: false, code: "KL-0OI1AAAA", expires_at: "x" }, { linked: false, code: "<script>", expires_at: "x" }]) {
      expect(parseLineLink(bad)).toBeNull();
    }
  });
  it("opens the OA chat with the code typed, or falls back to add-friend + copy", () => {
    const withId = lineLinkSendHref("@202btsbl", "KL-7Q4M2X9P", "th");
    expect(withId.copyFirst).toBe(false);
    expect(withId.href.startsWith("https://line.me/R/oaMessage/@202btsbl/?")).toBe(true);
    expect(decodeURIComponent(withId.href.split("?")[1])).toBe(lineLinkMessage("KL-7Q4M2X9P", "th"));
    expect(lineLinkSendHref(undefined, "KL-7Q4M2X9P", "th")).toEqual({ href: "https://lin.ee/wDZy0GhC", copyFirst: true });
    expect(lineLinkSendHref("https://evil.example", "KL-7Q4M2X9P", "th").copyFirst).toBe(true);
  });
  it("the typed message matches what the LINE bot reads", () => {
    const re = /KL-?\s?([A-HJ-NP-Z2-9]{8})/i;
    expect(lineLinkMessage("KL-7Q4M2X9P", "th").match(re)?.[1]).toBe("7Q4M2X9P");
    expect(lineLinkMessage("KL-7Q4M2X9P", "en").match(re)?.[1]).toBe("7Q4M2X9P");
  });
});
