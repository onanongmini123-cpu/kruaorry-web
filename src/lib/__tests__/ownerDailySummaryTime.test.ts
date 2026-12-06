import { describe, expect, it } from "vitest";
import { isSummaryTime } from "../../../supabase/functions/owner-daily-summary/time";

const bkk = (h: number, m = 0) => Date.UTC(2026, 11, 6, h - 7, m);

describe("owner daily summary only sends from 21:00 Bangkok time", () => {
  it("refuses earlier calls the same day", () => {
    for (const [h, m] of [[0, 0], [8, 0], [12, 30], [20, 59]]) expect(isSummaryTime(bkk(h, m)), `${h}:${m}`).toBe(false);
  });
  it("accepts the 21:00 cron run and later that evening", () => {
    for (const [h, m] of [[21, 0], [21, 1], [23, 59]]) expect(isSummaryTime(bkk(h, m)), `${h}:${m}`).toBe(true);
  });
});
