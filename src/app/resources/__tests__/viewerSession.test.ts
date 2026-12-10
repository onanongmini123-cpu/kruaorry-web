import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// /games/<code> used to read the sign-in, profile and plan twice (member state + worksheet access).
// Both now come from one session read; the worksheet rule must stay exactly as before.

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/anon", () => ({ createAnonClient: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn }));

import { createClient } from "@/lib/supabase/server";
import { loadPublicResourceViewer, loadViewerWorksheetAccess } from "../data";

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

type Setup = { user?: { id: string; is_anonymous?: boolean } | null; role?: string | null; planId?: string | null; entitlementsError?: boolean; authHangs?: boolean };

function client({ user = { id: "u1" }, role = "member", planId = "free", entitlementsError = false, authHangs = false }: Setup) {
  const chain = (data: unknown) => {
    const node: Record<string, unknown> = {};
    for (const key of ["select", "eq"]) node[key] = vi.fn(() => node);
    node.maybeSingle = vi.fn(async () => ({ data, error: null }));
    node.limit = vi.fn(async () => ({ data: [], error: null }));
    return node;
  };
  return {
    auth: { getUser: vi.fn(() => (authHangs ? new Promise(() => {}) : Promise.resolve({ data: { user }, error: null }))) },
    from: vi.fn((table: string) => chain(table === "profiles" && role ? { role } : null)),
    rpc: vi.fn(async () => (entitlementsError
      ? { data: null, error: { message: "down" } }
      : { data: planId ? [{ plan_id: planId, feature_id: "x", enabled: true, limit_value: null }] : [], error: null })),
  };
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "publishable-test-key";
});

afterEach(() => {
  vi.useRealTimers();
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalAnonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnonKey;
});

async function worksheetFor(setup: Setup) {
  vi.mocked(createClient).mockResolvedValue(client(setup) as never);
  return loadViewerWorksheetAccess();
}

describe("worksheet access from the shared session read", () => {
  it("opens for Teacher Pro, Founder and staff only", async () => {
    expect(await worksheetFor({ planId: "teacher" })).toBe("allowed");
    expect(await worksheetFor({ planId: "founder" })).toBe("allowed");
    expect(await worksheetFor({ planId: "free", role: "admin" })).toBe("allowed");
    expect(await worksheetFor({ planId: "free", role: "owner", entitlementsError: true })).toBe("allowed");
    expect(await worksheetFor({ planId: "free" })).toBe("member");
    expect(await worksheetFor({ planId: "teacher_pro" })).toBe("member");
    expect(await worksheetFor({ planId: null })).toBe("member");
  });

  it("is a guest when no one (or only an anonymous sign-in) is signed in", async () => {
    expect(await worksheetFor({ user: null })).toBe("guest");
    expect(await worksheetFor({ user: { id: "a1", is_anonymous: true } })).toBe("guest");
  });

  it("never opens when the plan or the sign-in cannot be read", async () => {
    expect(await worksheetFor({ planId: "teacher", entitlementsError: true })).toBe("unknown");
    vi.useFakeTimers();
    vi.mocked(createClient).mockResolvedValue(client({ planId: "teacher", authHangs: true }) as never);
    const pending = loadViewerWorksheetAccess();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await pending).toBe("unknown");
  });

  it("gives the same member state as before for a Teacher Pro member", async () => {
    vi.mocked(createClient).mockResolvedValue(client({ planId: "teacher" }) as never);
    await expect(loadPublicResourceViewer()).resolves.toMatchObject({ authenticated: true, role: "member", entitlements: { planId: "teacher" } });
  });

  it("the game page and its worksheet use this one read", () => {
    const games = readFileSync(join(process.cwd(), "src/app/games/data.ts"), "utf8");
    expect(games).toContain("loadViewerWorksheetAccess()");
    expect(games).not.toContain("get_my_entitlements");
    expect(games).not.toContain("auth.getUser");
  });
});
