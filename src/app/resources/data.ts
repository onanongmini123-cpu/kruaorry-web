import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAnonClient } from "@/lib/supabase/anon";
import { withTimeout } from "@/lib/asyncTimeout";
import { relatedResources } from "@/lib/relatedResources";
import { isResourceUuid, isValidSlug } from "@/lib/resourceSlug";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { EMPTY_ENTITLEMENTS, type EntitlementSnapshot } from "@/lib/entitlement";
import { PUBLIC_RESOURCE_SELECT, PUBLIC_RESOURCE_SELECT_WITH_SLUG, PUBLIC_RESOURCE_SELECT_WITH_VIDEO, resourceHref, toPublicResource, type PublicResource, type PublicResourceViewer } from "./catalog";
import { collectResourcePages } from "./pagination";
import { groupPreviewRows } from "@/lib/resourcePreviews";
import { worksheetAccessFor, type WorksheetAccess } from "@/lib/libraryWorksheetAccess";

type LoadResult = { status: "ready"; resources: PublicResource[] } | { status: "unavailable"; resources: [] };

const GUEST_VIEWER: PublicResourceViewer = {
  authenticated: false,
  role: null,
  entitlements: EMPTY_ENTITLEMENTS,
  pendingPlanIds: [],
};

type EntitlementRow = {
  plan_id: string;
  feature_id: string;
  enabled: boolean;
  limit_value: number | null;
};

function toEntitlements(value: unknown): EntitlementSnapshot {
  if (!Array.isArray(value)) return EMPTY_ENTITLEMENTS;
  const rows = value.filter((row): row is EntitlementRow => Boolean(
    row && typeof row === "object"
    && typeof (row as EntitlementRow).plan_id === "string"
    && typeof (row as EntitlementRow).feature_id === "string"
    && typeof (row as EntitlementRow).enabled === "boolean",
  ));
  if (rows.length === 0) return EMPTY_ENTITLEMENTS;
  return {
    planId: rows[0].plan_id,
    features: Object.fromEntries(rows.map((row) => [
      row.feature_id,
      { enabled: row.enabled, limit: typeof row.limit_value === "number" ? row.limit_value : null },
    ])),
  };
}

/** One hour; an admin save clears it at once through /api/admin/refresh-public (tag "catalog"). */
const CATALOG_REVALIDATE_SECONDS = 3600;

/**
 * Watermarked previews of published Pro resources (migration 059). The view only
 * has resource_id, position and image_url, so nothing here can reveal a real
 * destination. Never throws: before the migration (or on any failure) there are
 * simply no previews and no "ทดลองได้" badge.
 */
async function readPreviewImages(client: SupabaseClient): Promise<Map<string, string[]>> {
  try {
    const outcome = await withTimeout(
      Promise.resolve(client.from("resource_preview_catalog").select("resource_id, position, image_url").limit(2000)),
      "resource previews",
    );
    if (!outcome.ok || outcome.value.error) return new Map();
    return groupPreviewRows(outcome.value.data);
  } catch {
    return new Map();
  }
}

type CatalogRead = { resources: PublicResource[]; slugsLive: boolean };

function isMissingColumn(error: unknown, column: RegExp): boolean {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  const text = typeof message === "string" ? message : "";
  return (code === "42703" || code === "PGRST204" || code === "PGRST200") && column.test(text);
}

function isMissingSlugColumn(error: unknown): boolean {
  return isMissingColumn(error, /slug/i);
}

function isMissingVideoColumn(error: unknown): boolean {
  return isMissingColumn(error, /youtube_video_id/i);
}

/** Every published row, newest first. Resolves `{ error }` instead of throwing. */
async function readCatalogRows(client: SupabaseClient, select: string): Promise<{ rows: unknown[] | null; error: unknown }> {
  let failure: unknown = null;
  const rows = await collectResourcePages(async (from, to) => {
    const outcome = await withTimeout(
      Promise.resolve(client.from("resource_catalog").select(select)
        .order("published_at", { ascending: false, nullsFirst: false }).order("id", { ascending: true }).range(from, to)),
      "public resource listing",
    );
    if (!outcome.ok) {
      failure = outcome.reason;
      return { data: null, error: outcome.reason };
    }
    if (outcome.value.error) failure = outcome.value.error;
    return outcome.value as { data: unknown[] | null; error: unknown };
  });
  return { rows, error: rows ? null : failure };
}

/**
 * The public catalogue is the same for every visitor (the view is
 * viewer-independent), so it is read once with the anonymous client and shared
 * between the list, the detail page, related resources and the sitemap for a
 * few minutes. Failures throw so they are never cached.
 *
 * Deploy-safe slug support: the slug column is requested first; if the database
 * does not have it yet, the same read is repeated without it and every
 * resource simply keeps its UUID URL.
 */
async function readCatalog(): Promise<CatalogRead> {
  const client = createAnonClient();
  if (!client) throw new Error("catalog unavailable: no Supabase configuration");

  let slugsLive = true;
  let result = await readCatalogRows(client, PUBLIC_RESOURCE_SELECT_WITH_VIDEO);
  if (!result.rows && isMissingVideoColumn(result.error)) {
    result = await readCatalogRows(client, PUBLIC_RESOURCE_SELECT_WITH_SLUG);
  }
  if (!result.rows && isMissingSlugColumn(result.error)) {
    slugsLive = false;
    result = await readCatalogRows(client, PUBLIC_RESOURCE_SELECT);
  }
  if (!result.rows) throw new Error("catalog unavailable: read failed");
  const previews = await readPreviewImages(client);
  return {
    slugsLive,
    resources: result.rows
      .map(toPublicResource)
      .filter((item): item is PublicResource => item !== null)
      .map((item) => {
        // Previews are only ever attached to Pro resources, whatever the view returned.
        const previewImages = item.accessMode === "plans" ? previews.get(item.id) ?? [] : [];
        return previewImages.length > 0 ? { ...item, previewImages, trialAvailable: true } : item;
      }),
  };
}

const readCatalogCached = unstable_cache(readCatalog, ["public-catalog-v2"], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: ["catalog"],
});

export async function loadPublicResources(): Promise<LoadResult> {
  try {
    const { resources } = await readCatalogCached();
    return { status: "ready", resources };
  } catch {
    console.error("Public resource listing is unavailable");
    return { status: "unavailable", resources: [] };
  }
}

export type ResourceLookup =
  | { status: "found"; resource: PublicResource; canonicalPath: string; redirectTo: string | null }
  | { status: "not_found" }
  | { status: "unavailable" };

/**
 * Finds a resource by its URL key, which is either a UUID (every link made
 * before slugs existed) or a slug. `canonicalPath` is the one URL search
 * engines should keep; `redirectTo` is set when the request used a different
 * form of the same address (UUID where a slug exists, or a differently cased
 * slug) so the page can send a permanent redirect.
 */
export async function resolvePublicResource(key: string): Promise<ResourceLookup> {
  const isUuid = isResourceUuid(key);
  const lowered = key.toLowerCase();
  if (!isUuid && !isValidSlug(lowered)) return { status: "not_found" };

  let resources: PublicResource[];
  try {
    ({ resources } = await readCatalogCached());
  } catch {
    console.error("Public resource detail is unavailable");
    return { status: "unavailable" };
  }

  const resource = isUuid
    ? resources.find((item) => item.id === lowered)
    : resources.find((item) => item.slug === lowered);
  if (!resource) return { status: "not_found" };

  const canonicalPath = resourceHref(resource);
  const requestedPath = `/resources/${key}`;
  return {
    status: "found",
    resource,
    canonicalPath,
    redirectTo: canonicalPath !== requestedPath ? canonicalPath : null,
  };
}

/** Nearby published resources, from the same shared catalogue read. */
export async function loadRelatedResources(resource: PublicResource, limit = 6): Promise<PublicResource[]> {
  try {
    const { resources } = await readCatalogCached();
    return relatedResources(resource, resources.filter((item) => item.accessMode !== "locked"), limit);
  } catch {
    return [];
  }
}

/**
 * The visitor's session, read once per page render (React cache): the member state the resource
 * and game pages show, and whether the visitor may open a library worksheet. /games/<code> needs
 * both; before, each was read on its own, so the sign-in, profile and plan were asked twice.
 */
export type ViewerSession = { viewer: PublicResourceViewer; worksheet: WorksheetAccess };

const readViewerSession = cache(async (): Promise<ViewerSession> => {
  const guest: ViewerSession = { viewer: GUEST_VIEWER, worksheet: "guest" };
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return guest;
  try {
    const client = await createClient();
    const auth = await withTimeout(client.auth.getUser(), "public resource viewer auth");
    // A sign-in check that timed out is not "no one is signed in" for the worksheet: try again.
    if (!auth.ok) return { viewer: GUEST_VIEWER, worksheet: "unknown" };
    const user = auth.value.error ? null : auth.value.data.user;
    // Supabase anonymous sign-ins have a user id, but are still guests for
    // review/report and member entitlement purposes. Never query a profile or
    // capabilities for that temporary identity.
    if (!isPermanentAuthUser(user)) return guest;

    const [profileResult, entitlementResult, pendingResult] = await Promise.all([
      withTimeout(
        Promise.resolve(client.from("profiles").select("role").eq("id", user.id).maybeSingle()),
        "public resource viewer profile",
      ),
      withTimeout(Promise.resolve(client.rpc("get_my_entitlements")), "public resource viewer entitlements"),
      withTimeout(
        Promise.resolve(client.from("upgrade_requests").select("plan_id").eq("user_id", user.id).eq("status", "pending").limit(5)),
        "public resource viewer pending upgrade",
      ),
    ]);

    const roleValue = profileResult.ok && !profileResult.value.error ? profileResult.value.data?.role : null;
    const role = roleValue === "member" || roleValue === "admin" || roleValue === "owner" ? roleValue : null;
    const entitlementsRead = entitlementResult.ok && !entitlementResult.value.error;
    const entitlements = entitlementsRead ? toEntitlements(entitlementResult.value.data) : EMPTY_ENTITLEMENTS;
    const pendingPlanIds = pendingResult.ok && !pendingResult.value.error && Array.isArray(pendingResult.value.data)
      ? [...new Set(pendingResult.value.data
          .map((row) => row && typeof row === "object" ? (row as { plan_id?: unknown }).plan_id : null)
          .filter((planId): planId is string => typeof planId === "string" && planId.length > 0))]
      : [];

    // Worksheets (libraryWorksheetAccess.ts): staff always; otherwise only a plan that was read.
    const worksheet: WorksheetAccess = role === "admin" || role === "owner"
      ? "allowed"
      : entitlementsRead ? worksheetAccessFor({ authenticated: true, role, planId: entitlements.planId }) : "unknown";

    return { viewer: { authenticated: true, role, entitlements, pendingPlanIds }, worksheet };
  } catch {
    // Fail closed: a temporary session lookup failure must never turn into
    // premium access or reveal a protected destination.
    return { viewer: GUEST_VIEWER, worksheet: "unknown" };
  }
});

export async function loadPublicResourceViewer(): Promise<PublicResourceViewer> {
  return (await readViewerSession()).viewer;
}

/** May this visitor open a library worksheet? Shares the one session read above. */
export async function loadViewerWorksheetAccess(): Promise<WorksheetAccess> {
  return (await readViewerSession()).worksheet;
}
