import { describe, expect, it } from "vitest";
import { parseEmailPrefToken } from "../emailPrefs";

describe("parseEmailPrefToken", () => {
  it("accepts a uuid and lowercases it", () => {
    expect(parseEmailPrefToken("0F8FAD5B-D9CB-469F-A165-70867728950E")).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
  });
  it("rejects anything else", () => {
    for (const bad of [null, undefined, "", "abc", "0f8fad5b-d9cb-469f-a165-70867728950e'; drop"]) expect(parseEmailPrefToken(bad)).toBeNull();
  });
});
