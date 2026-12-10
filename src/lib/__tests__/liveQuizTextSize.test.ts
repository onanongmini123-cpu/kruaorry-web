import { describe, expect, it } from "vitest";
import { textSize } from "@/lib/liveQuizModes";

describe("textSize (phone-friendly card and tile text)", () => {
  it("keeps short words big and shrinks long passages", () => {
    expect(textSize("dog")).toBe("s");
    expect(textSize("What must you NOT do when you see this sign?")).toBe("s");
    expect(textSize("ก".repeat(61))).toBe("m");
    expect(textSize("ก".repeat(141))).toBe("l");
    expect(textSize("")).toBe("s");
  });
});
