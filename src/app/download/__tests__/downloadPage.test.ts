import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The screen is shared by /download/<id> and its English copy /en/download/<id> (เว็บ 2 ภาษา).
const source = readFileSync(new URL("../DownloadScreen.tsx", import.meta.url), "utf8");

describe("download page route parameter", () => {
  it("only fetches a real resource id and never an arbitrary same-origin path", () => {
    expect(source).toContain("const RESOURCE_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;");
    expect(source).toContain("if (!validId) return;");
    expect(source).toContain("/api/resources/${encodeURIComponent(params.id)}/download");
    expect(source).not.toContain("/api/resources/${params.id}/download");
  });

  it("shows a friendly Thai message for an invalid id, and an English one on the English page", () => {
    expect(source).toContain("ไม่พบไฟล์นี้ หรือรหัสสื่อไม่ถูกต้อง");
    expect(source).toContain("en ? T.invalid :");
  });

  it("both pages use the same screen", () => {
    expect(readFileSync(new URL("../[id]/page.tsx", import.meta.url), "utf8")).toContain('<DownloadScreen lang="th" />');
    expect(readFileSync(new URL("../../en/download/[id]/page.tsx", import.meta.url), "utf8")).toContain('<DownloadScreen lang="en" />');
  });
});
