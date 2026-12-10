import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listLiveQuizSets } from "@/lib/liveQuizData";
import { libraryPublished } from "@/lib/liveQuizLibrary";

// 090 (10 Dec 2026): the site owner may keep more than 200 sets, so lists are read page by page.

function fakeSets(total: number) {
  const calls: [number, number][] = [];
  const all = Array.from({ length: total }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    title: `ชุด ${i + 1}`,
    questions: [{ text: "1 + 1", choices: ["1", "2"], answer: 1, seconds: 20 }],
    updated_at: new Date(2026, 0, 1, 0, 0, total - i).toISOString(),
  }));
  const query = {
    select: () => query,
    order: () => query,
    range: async (from: number, to: number) => {
      calls.push([from, to]);
      return { data: all.slice(from, to + 1), error: null };
    },
  };
  return { client: { from: () => query } as unknown as SupabaseClient, calls };
}

describe("lists for the site owner", () => {
  it("reads every set, not just the first 200", async () => {
    const { client, calls } = fakeSets(450);
    const result = await listLiveQuizSets(client);
    expect(result.ok && result.value.length).toBe(450);
    expect(calls).toEqual([[0, 199], [200, 399], [400, 599]]);
  });

  it("stops after one call for a short list", async () => {
    const { client, calls } = fakeSets(3);
    const result = await listLiveQuizSets(client);
    expect(result.ok && result.value.length).toBe(3);
    expect(calls).toHaveLength(1);
  });

  it("reads the whole published library in pages of 500", async () => {
    const offsets: number[] = [];
    const rows = Array.from({ length: 730 }, (_, i) => ({
      set_id: `set-${i}`, code: "a1b2c3d4e5f6", title: `ชุด ${i}`, subject: "math", grade: "p6",
      question_count: 10, creator_name: "KruAorry", owner_email: null, hidden: false,
      play_count: 0, like_count: 0, open_reports: 0, published_at: "2026-12-10T00:00:00Z",
    }));
    const client = {
      rpc: async (_name: string, args: { p_limit: number; p_offset: number }) => {
        offsets.push(args.p_offset);
        return { data: rows.slice(args.p_offset, args.p_offset + args.p_limit), error: null };
      },
    } as unknown as SupabaseClient;
    const result = await libraryPublished(client);
    expect(offsets).toEqual([0, 500]);
    expect(result.ok && result.value.length).toBe(730);
  });
});
