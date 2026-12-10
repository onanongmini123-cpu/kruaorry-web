import { describe, expect, it } from "vitest";
import { siteJsonLd } from "@/lib/siteJsonLd";

describe("home page brand structured data", () => {
  const graph = siteJsonLd()["@graph"] as Record<string, unknown>[];
  const org = graph.find((n) => n["@type"] === "Organization")!;
  const site = graph.find((n) => n["@type"] === "WebSite")!;

  it("names the brand and the names people search for", () => {
    for (const node of [org, site]) {
      expect(node.name).toBe("KruAorry");
      expect(node.alternateName).toEqual(["ครูอรรี่", "Kru Aorry"]);
      expect(node.url).toBe("https://kruaorry.com/");
    }
  });
  it("links the four official accounts (the footer's links) and an absolute logo", () => {
    expect(org.logo).toBe("https://kruaorry.com/mascot.png");
    expect(org.sameAs).toEqual([
      "https://www.facebook.com/profile.php?id=100089318252854",
      "https://www.youtube.com/@kruaorry",
      "https://www.tiktok.com/@kruornly0312",
      "https://line.me/R/ti/p/@202btsbl",
    ]);
    expect(site.publisher).toEqual({ "@id": org["@id"] });
  });
});
