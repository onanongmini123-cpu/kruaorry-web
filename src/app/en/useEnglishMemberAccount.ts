"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { classifySignInCheck } from "@/lib/englishMemberAuth";
import {
  fetchEntitlementsResult,
  fetchPlans,
  fetchProfile,
  fetchPublishedResources,
  fetchSavedResourceIds,
  fetchUpgradeRequestsResult,
  type Plan,
  type Resource,
  type UpgradeRequest,
} from "@/lib/data";
import {
  INITIAL_MEMBER_ENTITLEMENTS_STATE,
  beginMemberEntitlementsRefresh,
  completeMemberEntitlementsRefresh,
  fetchMemberSubscription,
  memberPlanIdForDisplay,
  type MemberEntitlementsState,
  type MemberSubscription,
} from "@/lib/memberAccount";
import { canAccessMemberExperience } from "@/lib/routeAccess";

/*
 * What the English member pages (/en/app, /en/membership; เว็บ 2 ภาษา) read: the same rows the Thai
 * member area reads, with the same helpers, and nothing is written. Favourites are only loaded on
 * /en/app; saving them stays in the Thai member area.
 */

export interface EnglishMemberAccount {
  userId: string;
  role: string;
  /** The member's own display name, or null (the e-mail address is not shown). */
  name: string | null;
  canUseMemberArea: boolean;
  plans: Plan[];
  entitlementState: MemberEntitlementsState;
  currentPlanId: string | null;
  subscription: MemberSubscription | null;
  subscriptionError: boolean;
  applications: UpgradeRequest[];
  applicationsError: boolean;
  /** Saved resources, newest catalogue order; empty unless asked for. */
  favourites: Resource[];
}

export type EnglishMemberState =
  | { status: "loading" }
  | { status: "guest" }
  /** The sign-in check itself failed: not the same as signed out, so nothing redirects. */
  | { status: "authError" }
  | { status: "error" }
  | { status: "ready"; account: EnglishMemberAccount };

export function useEnglishMemberAccount({ withFavourites = false }: { withFavourites?: boolean } = {}) {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<EnglishMemberState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    (async () => {
      const authResult = await supabase.auth.getUser().catch(() => null);
      if (!active) return;
      const check = classifySignInCheck(authResult);
      if (check !== "signedIn" || !authResult?.data.user) {
        setState({ status: check === "checkFailed" ? "authError" : "guest" });
        return;
      }
      const user = authResult.data.user;
      const [profile, plans, entitlementResult, subscriptionResult, applicationData, savedIds, resources] = await Promise.all([
        fetchProfile(supabase, user.id),
        fetchPlans(supabase),
        fetchEntitlementsResult(supabase),
        fetchMemberSubscription(supabase, user.id),
        fetchUpgradeRequestsResult(supabase, user.id),
        withFavourites ? fetchSavedResourceIds(supabase, user.id) : Promise.resolve([] as string[]),
        withFavourites ? fetchPublishedResources(supabase) : Promise.resolve([] as Resource[]),
      ]);
      if (!active) return;
      if (!profile) {
        setState({ status: "error" });
        return;
      }
      const entitlementState = completeMemberEntitlementsRefresh(INITIAL_MEMBER_ENTITLEMENTS_STATE, entitlementResult);
      const saved = new Set(savedIds);
      setState({
        status: "ready",
        account: {
          userId: user.id,
          role: profile.role,
          name: profile.fullName?.trim() || null,
          canUseMemberArea: canAccessMemberExperience(profile.role),
          plans,
          entitlementState,
          currentPlanId: memberPlanIdForDisplay(entitlementState.entitlements, subscriptionResult.subscription),
          subscription: subscriptionResult.subscription,
          subscriptionError: subscriptionResult.error,
          applications: applicationData.applications,
          applicationsError: applicationData.error,
          favourites: resources.filter((resource) => saved.has(resource.id)),
        },
      });
    })();
    return () => {
      active = false;
    };
  }, [supabase, withFavourites]);

  const retryEntitlements = useCallback(() => {
    setState((current) => current.status !== "ready" ? current : {
      status: "ready",
      account: { ...current.account, entitlementState: beginMemberEntitlementsRefresh(current.account.entitlementState) },
    });
    void fetchEntitlementsResult(supabase).then((result) => {
      setState((current) => {
        if (current.status !== "ready") return current;
        const entitlementState = completeMemberEntitlementsRefresh(current.account.entitlementState, result);
        return {
          status: "ready",
          account: {
            ...current.account,
            entitlementState,
            currentPlanId: memberPlanIdForDisplay(entitlementState.entitlements, current.account.subscription),
          },
        };
      });
    });
  }, [supabase]);

  return { state, retryEntitlements, supabase };
}
