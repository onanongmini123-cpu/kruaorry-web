import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PREVIEW_CHOICE_MAX, PREVIEW_TEXT_MAX, libraryPreviews, toLibraryPreview } from "@/lib/liveQuizLibrary";

describe("toLibraryPreview", () => {
  it("keeps the first question, its choices and picture", () => {
    expect(toLibraryPreview({ question: " ตัวนี้คืออะไร? ", choices: ["dog", "cat", "bird", "fish"], pic: "🐶" })).toEqual({
      text: "ตัวนี้คืออะไร?",
      choices: ["dog", "cat", "bird", "fish"],
      pic: "🐶",
    });
  });

  it("drops a picture that is not an emoji and empty choices; keeps at most four", () => {
    expect(toLibraryPreview({ question: "1 + 1", choices: [" ", 2, "3", "4", "5", "6"], pic: "<img>" })).toEqual({
      text: "1 + 1",
      choices: ["2", "3", "4", "5"],
      pic: null,
    });
  });

  it("shortens long text with an ellipsis", () => {
    const preview = toLibraryPreview({ question: "ก".repeat(300), choices: ["ข".repeat(100), "ค"] });
    expect(preview?.text).toHaveLength(PREVIEW_TEXT_MAX);
    expect(preview?.text.endsWith("…")).toBe(true);
    expect(preview?.choices[0]).toHaveLength(PREVIEW_CHOICE_MAX);
  });

  it("refuses rows that cannot be drawn", () => {
    expect(toLibraryPreview(null)).toBeNull();
    expect(toLibraryPreview({ question: "", choices: ["a", "b"] })).toBeNull();
    expect(toLibraryPreview({ question: "ข้อ", choices: ["a"] })).toBeNull();
    expect(toLibraryPreview({ question: 3, choices: ["a", "b"] })).toBeNull();
  });
});

describe("libraryPreviews", () => {
  const client = (result: { data: unknown; error: unknown }) => {
    const rpc = vi.fn().mockResolvedValue(result);
    return { rpc, supabase: { rpc } as unknown as SupabaseClient };
  };

  it("asks once for valid, unique codes and maps rows by code", async () => {
    const { rpc, supabase } = client({
      data: [
        { code: "aaaaaaaaaaaa", question: "Q1", choices: ["a", "b"], pic: "⭐" },
        { code: "not-a-code", question: "Q2", choices: ["a", "b"], pic: null },
      ],
      error: null,
    });
    const previews = await libraryPreviews(supabase, ["aaaaaaaaaaaa", "aaaaaaaaaaaa", "bad", "bbbbbbbbbbbb"]);
    expect(rpc).toHaveBeenCalledWith("live_quiz_library_previews", { p_codes: ["aaaaaaaaaaaa", "bbbbbbbbbbbb"] });
    expect([...previews.keys()]).toEqual(["aaaaaaaaaaaa"]);
  });

  it("is empty (emoji covers stay) when the function is missing or fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { supabase } = client({ data: null, error: { code: "PGRST202", message: "not found" } });
    expect((await libraryPreviews(supabase, ["aaaaaaaaaaaa"])).size).toBe(0);
    spy.mockRestore();
  });

  it("does not call the database without codes", async () => {
    const { rpc, supabase } = client({ data: [], error: null });
    expect((await libraryPreviews(supabase, [])).size).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });
});
