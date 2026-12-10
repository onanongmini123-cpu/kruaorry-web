import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Vercel Active CPU (10 ธ.ค. 2569): public pages are rebuilt hourly, not every 5 minutes, and staff
// saves clear them at once through /api/admin/refresh-public. These pin the timers in place.
const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("cache timers", () => {
  it("rebuilds the home pages, /membership and the shared data hourly", () => {
    expect(read("src/app/page.tsx")).toContain("export const revalidate = 3600;");
    expect(read("src/app/en/page.tsx")).toContain("export const revalidate = 3600;");
    expect(read("src/app/membership/layout.tsx")).toContain("export const revalidate = 3600;");
    expect(read("src/lib/landingData.ts")).toContain("LANDING_REVALIDATE_SECONDS = 3600");
    expect(read("src/app/resources/data.ts")).toContain("CATALOG_REVALIDATE_SECONDS = 3600");
    expect(read("src/lib/membershipIntro.ts")).toContain('{ revalidate: 3600, tags: ["plans"] }');
  });

  it("draws each game share picture once a day, not on every request", () => {
    for (const file of [
      "src/app/games/[code]/opengraph-image.tsx",
      "src/app/games/[code]/twitter-image.tsx",
      "src/app/en/games/[code]/opengraph-image.tsx",
      "src/app/en/games/[code]/twitter-image.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("export const revalidate = 86400;");
      expect(source, file).toContain("export function generateStaticParams()");
      expect(source, file).not.toMatch(/force-dynamic|cookies\(|headers\(/);
    }
  });

  it("reads the /games lists once an hour per filter, and never keeps a failed read", () => {
    const source = read("src/app/games/data.ts");
    expect(source).toContain('["library-list-v1"]');
    expect(source).toContain('{ revalidate: 3600, tags: ["library"] }');
    expect(source).toContain('if (result.state === "failed") throw');
  });
});
