"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { House, FolderOpen, IdCard, LogOut, ArrowLeft, ArrowRight, Heart, ShieldCheck, MessageSquareText, Sparkles, UserRound, CheckCircle2, Zap, Users } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Mascot } from "@/components/Mascot";
import { MemberAccountStatus } from "@/components/MemberAccountStatus";
import { MemberContactMenu } from "@/components/MemberContactMenu";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { ProfileSettings } from "@/components/ProfileSettings";
import { MySchoolSection, SchoolPromptCard } from "@/components/MemberSchool";
import { ResourceFeedback } from "@/components/ResourceFeedback";
import { PublicResourceCover } from "@/app/resources/PublicResourceCover";
import { Button, FilterSheet, Input, SearchField, SideNav, ResourceCard, EmptyState, Badge, type SideNavGroup } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  fetchPublishedResources,
  fetchPlans,
  fetchFounderCapacity,
  fetchEntitlementsResult,
  fetchUpgradeRequestsResult,
  fetchProfile,
  fetchRequests,
  submitRequest,
  fetchSavedResourceIds,
  setResourceSaved,
  type Resource,
  type Plan,
  type PlanBenefit,
  type Profile,
  type TeacherRequest,
  type UpgradeRequest,
} from "@/lib/data";
import { canAccessResource } from "@/lib/entitlement";
import { founderPublicNotice, type FounderCapacity } from "@/lib/founderCapacity";
import {
  fetchMembershipSchemaReadiness,
  type MembershipSchemaReadiness,
} from "@/lib/membershipSchemaReadiness";
import { canAccessMemberExperience } from "@/lib/routeAccess";
import { openDownloadInNewTab } from "@/lib/downloadWindow";
import { recordRecentResource } from "@/lib/myHome";
import { appDiscoveryStateFromSearch, resourceIdFromSearch, type AppView } from "@/lib/resourceDeepLink";
import { ACCESS_FILTER_OPTIONS, activeFilterCount, filterDiscoveredResources, type ResourceAccessFilter } from "@/lib/resourceDiscovery";
import { RESOURCE_TYPE_OPTIONS, type ResourceTypeFilter } from "@/lib/resourceMeta";
import { RESOURCE_GRADE_OPTIONS, formatResourceGrades } from "@/lib/resourceGrades";
import { createFavoriteRefreshGuard, persistFavoriteOptimistically } from "@/lib/favoriteState";
import { signOutCurrentSession } from "@/lib/currentSessionLogout";
import { navigateAfterAuthChange } from "@/lib/authNavigation";
import {
  beginMemberEntitlementsRefresh,
  completeMemberEntitlementsRefresh,
  fetchMemberSubscription,
  INITIAL_MEMBER_ENTITLEMENTS_STATE,
  memberPlanIdForDisplay,
  type MemberEntitlementsState,
  type MemberSubscription,
} from "@/lib/memberAccount";
import { membershipUpgradeHref } from "@/app/resources/catalog";
import { createLatestRefreshController, createLatestRefreshRunner } from "@/lib/latestRefresh";
import { planAudienceLabel, planDisplayName } from "@/lib/planDisplay";
import { accessTier } from "@/lib/resourceAccess";
import { trackEvent } from "@/lib/analytics";
import { proUpgradeHref, type UpgradePlanId } from "@/lib/upgradeFlow";
import { passwordEmailForUser } from "@/lib/accountPassword";
import { MEMBER_HOME } from "@/lib/authReturnPath";
import { memberAreaText, memberAreaWords, planPriceTextEn, type MemberAreaText, type MemberAreaWords } from "@/lib/memberAreaText";
import { classifySignInCheck, loginRedirectAllowed, readLoginRedirectAt, writeLoginRedirectAt } from "@/lib/englishMemberAuth";
import { customerBenefitNameEn } from "@/lib/benefitCopy";
import { planDisplayNameEn } from "@/lib/planDisplay";
import { formatResourceGradesEn } from "@/lib/resourceGrades";
import { rememberLiveLang } from "@/lib/useLiveLang";
import { LangSwitch } from "@/components/LangSwitch";
import { currentSiteLang, useSiteLang } from "@/components/SiteLang";
import { hrefInLang } from "@/lib/siteLang";
import { ACCESS_FILTER_OPTIONS_EN, RESOURCE_TYPE_OPTIONS_EN, gradeOptionEn } from "@/lib/resourceFilterOptionsEn";
import { SITE_EN } from "@/lib/siteText";

type View = AppView | "detail";

function memberNavGroups(t: MemberAreaText): SideNavGroup[] {
  return [
    {
      items: [
        { key: "home", label: t.nav.home, icon: House },
        { key: "library", label: t.nav.library, icon: FolderOpen },
        { key: "favorites", label: t.nav.favorites, icon: Heart },
        { key: "requests", label: t.nav.requests, icon: MessageSquareText },
        { key: "plans", label: t.nav.plans, icon: IdCard },
        { key: "account", label: t.nav.account, icon: UserRound },
      ],
    },
    {
      // Desktop sidebar only: the mobile tab bar shows the first group.
      label: t.nav.tools,
      items: [
        { key: "live", label: t.nav.live, icon: Zap },
        { key: "games", label: t.nav.games, icon: Users },
      ],
    },
  ];
}

const REQUEST_STATUS_TONE: Record<TeacherRequest["status"], "warning" | "info" | "success"> = { pending: "warning", in_progress: "info", done: "success" };

function benefitLabel(benefit: PlanBenefit, lang: "th" | "en", t: MemberAreaText): string {
  // English pages use English names for the known benefits; the Thai name comes from the plans table.
  const name = lang === "en" ? customerBenefitNameEn(benefit.featureId) : benefit.name;
  if (benefit.valueType === "integer") {
    return `${name}: ${benefit.limitValue === null ? t.unlimited : benefit.limitValue.toLocaleString(t.numberLocale)}`;
  }
  return name;
}

/** Grade choices for the English filter: the same values, with English names. */
const RESOURCE_GRADE_OPTIONS_EN = RESOURCE_GRADE_OPTIONS.map((option) => ({ ...option, label: gradeOptionEn(option.value) || option.label }));

/**
 * พื้นที่สมาชิก: /app in Thai, /en/app in English (ครูเลือก 6 ธ.ค.: แปลหน้าเดิม หน้าตาเหมือนเดิม).
 * The same page in both languages; only the words, and the links that have an English page, change.
 */
export function MemberArea({ lang: routeLang = "th" }: { lang?: "th" | "en" }) {
  // ไทย | English on this page itself: the view, search, filters and anything typed stay put.
  const lang = useSiteLang(routeLang);
  const en = lang === "en";
  const t = memberAreaText(lang);
  const NAV_GROUPS = useMemo(() => memberNavGroups(t), [t]);
  const nameOf = en ? planDisplayNameEn : planDisplayName;
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const accountRefreshController = useMemo(() => createLatestRefreshController(), []);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resources, setResources] = useState<Resource[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [entitlementState, setEntitlementState] = useState<MemberEntitlementsState>(INITIAL_MEMBER_ENTITLEMENTS_STATE);
  const [view, setView] = useState<View>("home");
  // "หน้าแรก" in the member menu opens the shared homepage (the same page guests see,
  // plus the member section), so a member never meets two different home pages.
  const selectNav = (key: View | "live" | "games") => {
    if (key === "home") {
      router.push(en ? "/en" : MEMBER_HOME);
      return;
    }
    if (key === "live") {
      // "Make your own" follows the language this page is in.
      if (en) rememberLiveLang("en");
      router.push("/app/live");
      return;
    }
    if (key === "games") {
      router.push(en ? "/en/games" : "/games");
      return;
    }
    setView(key);
  };
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailReturnView, setDetailReturnView] = useState<"library" | "favorites">("library");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [grade, setGrade] = useState("");
  const [accessFilter, setAccessFilter] = useState<ResourceAccessFilter>("all");
  const [typeFilter, setTypeFilter] = useState<ResourceTypeFilter>("all");
  const [saved, setSaved] = useState<string[]>([]);
  // Lets a saved-list refresh that began before a heart was pressed be ignored.
  const [favoriteGuard] = useState(createFavoriteRefreshGuard);
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [saveError, setSaveError] = useState<MemberAreaWords | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [requests, setRequests] = useState<TeacherRequest[]>([]);
  const [newRequestTitle, setNewRequestTitle] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<MemberAreaWords | null>(null);
  const [founderCapacity, setFounderCapacity] = useState<FounderCapacity | null>(null);
  const [membershipSchemaReadiness, setMembershipSchemaReadiness] = useState<MembershipSchemaReadiness>("checking");
  const [subscription, setSubscription] = useState<MemberSubscription | null>(null);
  const [subscriptionError, setSubscriptionError] = useState(false);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequest[]>([]);
  const [upgradeRequestsError, setUpgradeRequestsError] = useState(false);
  const [loadError, setLoadError] = useState<MemberAreaWords | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<MemberAreaWords | null>(null);
  const [passwordAuthEmail, setPasswordAuthEmail] = useState<string | null>(null);
  const entitlements = entitlementState.entitlements;

  useEffect(() => {
    let active = true;
    (async () => {
      const authResult = await supabase.auth.getUser().catch(() => null);
      if (!active) return;
      // A failed sign-in check is not "signed out": the proxy may still see the session and send
      // the sign-in page straight back here, so it shows an error instead of redirecting. A real
      // "signed out" goes to the sign-in page at most once per 15 seconds (englishMemberAuth.ts).
      const check = classifySignInCheck(authResult);
      const user = check === "signedIn" ? authResult?.data.user ?? null : null;
      if (!user) {
        const storage = window.sessionStorage;
        const now = Date.now();
        if (check === "checkFailed" || !loginRedirectAllowed(readLoginRedirectAt(storage), now)) {
          setLoadError(memberAreaWords((words) => words.signInCheckFailed));
          setLoading(false);
          return;
        }
        writeLoginRedirectAt(storage, now);
        const requestedPath = `${window.location.pathname}${window.location.search}`;
        router.replace(`${currentSiteLang() === "en" ? "/en/login" : "/login"}?next=${encodeURIComponent(requestedPath)}`);
        return;
      }
      writeLoginRedirectAt(window.sessionStorage, null);
      const [profileData, resourceData, planData, entitlementResult, requestData, savedIds, schemaReadiness, founderCapacityData, subscriptionResult, applicationData] = await Promise.all([
        fetchProfile(supabase, user.id),
        fetchPublishedResources(supabase),
        fetchPlans(supabase),
        fetchEntitlementsResult(supabase),
        fetchRequests(supabase),
        fetchSavedResourceIds(supabase, user.id),
        fetchMembershipSchemaReadiness(supabase),
        fetchFounderCapacity(supabase),
        fetchMemberSubscription(supabase, user.id),
        fetchUpgradeRequestsResult(supabase, user.id),
      ]);
      if (!active) return;
      if (!profileData) {
        setLoadError(memberAreaWords((words) => words.loadProfileFailed));
        setLoading(false);
        return;
      }
      if (!canAccessMemberExperience(profileData.role)) {
        router.replace(currentSiteLang() === "en" ? "/en" : "/");
        return;
      }
      setUserId(user.id);
      setPasswordAuthEmail(passwordEmailForUser(user));
      setProfile(profileData);
      setResources(resourceData);
      setPlans(planData);
      setEntitlementState((current) => completeMemberEntitlementsRefresh(current, entitlementResult));
      setRequests(requestData);
      setSaved(savedIds);
      setMembershipSchemaReadiness(schemaReadiness);
      setFounderCapacity(schemaReadiness === "ready" ? founderCapacityData : null);
      setSubscription(subscriptionResult.subscription);
      setSubscriptionError(subscriptionResult.error);
      setUpgradeRequests(applicationData.applications);
      setUpgradeRequestsError(applicationData.error);
      const discoveryState = appDiscoveryStateFromSearch(window.location.search);
      setQuery(discoveryState.query);
      setCategory(discoveryState.category);
      setGrade(discoveryState.grade);
      const requestedResourceId = resourceIdFromSearch(window.location.search, resourceData);
      if (requestedResourceId) {
        setDetailId(requestedResourceId);
        setView("detail");
      } else {
        setView(discoveryState.view);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [supabase, router]);

  useEffect(() => {
    if (!userId) return;
    const runner = createLatestRefreshRunner(
      () => Promise.all([
        fetchMemberSubscription(supabase, userId),
        fetchUpgradeRequestsResult(supabase, userId),
        fetchEntitlementsResult(supabase),
      ]),
      ([subscriptionResult, applicationData, entitlementResult]) => {
        if (!subscriptionResult.error) setSubscription(subscriptionResult.subscription);
        setSubscriptionError(subscriptionResult.error);
        if (!applicationData.error) setUpgradeRequests(applicationData.applications);
        setUpgradeRequestsError(applicationData.error);
        setEntitlementState((current) => completeMemberEntitlementsRefresh(current, entitlementResult));
      },
    );
    accountRefreshController.attach(runner);
    const refreshAccountStatus = () => { void runner.request(); };
    const timer = window.setInterval(refreshAccountStatus, 60_000);
    window.addEventListener("focus", refreshAccountStatus);
    return () => {
      accountRefreshController.detach(runner);
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshAccountStatus);
    };
  }, [accountRefreshController, supabase, userId]);

  useEffect(() => {
    let active = true;
    const refreshFounderCapacity = () => {
      void fetchMembershipSchemaReadiness(supabase).then(async (readiness) => {
        if (!active) return;
        setMembershipSchemaReadiness(readiness);
        const capacity = readiness === "ready" ? await fetchFounderCapacity(supabase) : null;
        if (active) setFounderCapacity(capacity);
      });
    };
    const timer = window.setInterval(refreshFounderCapacity, 60_000);
    window.addEventListener("focus", refreshFounderCapacity);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshFounderCapacity);
    };
  }, [supabase]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const refreshSaved = () => {
      const stillCurrent = favoriteGuard.beginRefresh();
      void fetchSavedResourceIds(supabase, userId).then((ids) => {
        if (active && stillCurrent()) setSaved(ids);
      });
    };
    window.addEventListener("focus", refreshSaved);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshSaved);
    };
  }, [supabase, userId, favoriteGuard]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);
    if (!newRequestTitle.trim() || !userId) return;
    setSubmittingRequest(true);
    const errorMessage = await submitRequest(supabase, newRequestTitle);
    setSubmittingRequest(false);
    if (errorMessage) {
      setRequestError({ th: errorMessage, en: memberAreaText("en").requestFailed });
      return;
    }
    setNewRequestTitle("");
    setRequests(await fetchRequests(supabase));
  };

  const categoryOptions = useMemo(() => {
    const seen = new Map<string, string>();
    resources.forEach((r) => {
      if (r.category) seen.set(r.category, r.category);
    });
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  }, [resources]);

  const toggleSaved = async (id: string) => {
    if (!userId || savingIds.includes(id)) return;
    setSavingIds((current) => [...current, id]);
    setSaveError(null);
    const settleWrite = favoriteGuard.beginWrite();
    const wasSaved = saved.includes(id);
    const nowSaved = !wasSaved;
    const error = await persistFavoriteOptimistically(
      id,
      nowSaved,
      setSaved,
      () => setResourceSaved(supabase, id, nowSaved),
    ).finally(settleWrite);
    if (!error && nowSaved) trackEvent("favorite_add", { resource_id: id, source: "member_app" });
    if (error) {
      setSaveError(memberAreaWords((words) => nowSaved ? words.saveFailed : words.unsaveFailed));
    }
    setSavingIds((current) => current.filter((savedId) => savedId !== id));
  };

  const openDetail = (r: Resource) => {
    setDetailReturnView(view === "favorites" ? "favorites" : "library");
    setDetailId(r.id);
    setView("detail");
  };

  const retryEntitlements = () => {
    setEntitlementState((current) => beginMemberEntitlementsRefresh(current));
    void accountRefreshController.request();
  };

  // Every published resource fetched by fetchPublishedResources already has
  // status "published", so it's hardcoded here rather than carried on Resource.
  const canAccess = (r: Resource) => canAccessResource(
    { status: "published", accessMode: r.accessMode, requiredPlanIds: r.requiredPlanIds },
    { authenticated: Boolean(profile), role: profile?.role ?? null, planId: entitlements?.planId ?? null },
  );

  const openResource = (r: Resource) => {
    if (!canAccess(r)) {
      if (r.accessMode === "plans" && entitlementState.status !== "loaded") {
        retryEntitlements();
        return;
      }
      // Premium discovery stays visible to Free members, but the action is an
      // explicit upgrade journey. The remembered destination is a validated
      // same-origin app detail, never a private target URL.
      trackEvent("upgrade_click", { resource_id: r.id, access_tier: accessTier(r.accessMode), source: "member_app_resource" });
      // The same wizard in either language (with the plan and the way back), at this language's address.
      router.push(hrefInLang(membershipUpgradeHref(r, `/app?resource=${r.id}`), lang));
      return;
    }
    // Access is confirmed on this device; the server still re-checks on open.
    if (profile?.id) recordRecentResource(profile.id, r.id);
    trackEvent("resource_start", {
      resource_id: r.id,
      access_tier: accessTier(r.accessMode),
      delivery_mode: r.affordance,
      source: "member_app",
    });
    if (r.affordance === "web_app") {
      trackEvent("outbound_game_open", { resource_id: r.id, source: "member_app" });
    }
    if (r.affordance === "file_download") {
      // The URL is same-origin and known synchronously, so window.open()
      // happens immediately inside this click handler — no async gap, so
      // no risk of a blank tab left hanging (see downloadWindow.ts for why
      // that used to happen). This targets /download/[id] rather than the
      // API route directly: that page fetches the file as a Blob (the API
      // route itself is unchanged, still doing all the async entitlement
      // + signing work and redirecting) and closes its own tab once the
      // whole file is in hand — see triggerBlobDownload.ts for why that's
      // the deterministic point to do it from, and why a plain redirect
      // straight to the file can't reliably self-close a tab at all.
      const target = `${en ? "/en" : ""}/download/${r.id}`;
      const result = openDownloadInNewTab(target, {
        open: (url, tab) => window.open(url, tab),
        assign: (url) => window.location.assign(url),
      });
      if (result.outcome === "failed") {
        // The real cause (never the URL itself — it's our own same-origin
        // route, not a signed URL) is logged structured, not swallowed.
        console.error("[download] could not open or navigate to the download route", { openError: result.openError, assignError: result.assignError });
        window.alert(t.downloadFailed);
      }
      return;
    }
    // The server resolves the private destination only after rechecking the
    // session and current entitlement. No external URL reaches the catalog.
    window.open(`/api/resources/${r.id}/open`, "_blank", "noopener,noreferrer");
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    const logoutError = await signOutCurrentSession(supabase.auth);
    if (logoutError) {
      setSignOutError({ th: logoutError, en: memberAreaText("en").signOutFailed });
      setSigningOut(false);
      return;
    }
    accountRefreshController.dispose();
    setProfile(null);
    setUserId(null);
    setPasswordAuthEmail(null);
    setResources([]);
    setPlans([]);
    setRequests([]);
    setSaved([]);
    setEntitlementState(INITIAL_MEMBER_ENTITLEMENTS_STATE);
    setSubscription(null);
    setSubscriptionError(false);
    setUpgradeRequests([]);
    setUpgradeRequestsError(false);
    setLoading(true);
    navigateAfterAuthChange(en ? "/en/login" : "/login");
  };

  const detail = resources.find((r) => r.id === detailId) || null;

  const filtered = filterDiscoveredResources(
    resources.map((resource) => ({ ...resource, isFree: resource.free })),
    { query, category, grade, access: accessFilter, type: typeFilter },
  );
  const favoriteResources = filtered.filter((resource) => saved.includes(resource.id));
  const narrowingFilters = activeFilterCount({ category, grade, access: accessFilter, type: typeFilter });
  const hasActiveFilters = Boolean(query.trim()) || narrowingFilters > 0;
  const currentPlanId = memberPlanIdForDisplay(entitlements, subscription);
  const currentPlanDisplayName = entitlementState.status !== "loaded" && currentPlanId === "free"
    ? entitlementState.status === "loading" ? t.checkingPlan : t.cantCheckYet
    : currentPlanId
    ? nameOf(
      currentPlanId,
      plans.find((plan) => plan.id === currentPlanId)?.name
        ?? (subscription?.planId === currentPlanId ? subscription.planName : null),
    )
    : entitlementState.status === "loading"
      ? t.checkingPlan
      : t.cantCheckYet;

  const clearFilters = () => {
    setQuery("");
    setCategory("");
    setGrade("");
    setAccessFilter("all");
    setTypeFilter("all");
  };

  const hasPendingUpgradeFor = (resource: Resource) => (
    !canAccess(resource)
    && resource.accessMode === "plans"
    && upgradeRequests.some((application) => (
      application.status === "pending" && resource.requiredPlanIds.includes(application.planId)
    ))
  );

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <span className="kru-spin" aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 999, border: "3px solid var(--border-subtle)", borderTopColor: "var(--brand)" }} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "var(--sp-6)" }}>
        <div className="kru-card" role="alert" style={{ width: "min(480px, 100%)", padding: "var(--sp-8)", textAlign: "center" }}>
          <h1 style={{ fontSize: "var(--fs-24)" }}>{t.connectionFailed}</h1>
          <p style={{ margin: "var(--sp-3) 0 var(--sp-6)", color: "var(--text-muted)" }}>{loadError[lang]}</p>
          <Button onClick={() => window.location.reload()}>{t.retry}</Button>
        </div>
      </div>
    );
  }

  // Cards under a section heading (home) are third level; in the library and
  // favourites they follow the page title directly, so they are second level.
  const renderResourceGrid = (items: Resource[], headingLevel: 2 | 3 = 3) => (
    <div className="kru-resource-grid">
      {items.map((resource, index) => (
        <ResourceCard
          headingLevel={headingLevel}
          key={resource.id}
          title={resource.title}
          description={resource.description}
          meta={resource.meta}
          category={resource.category}
          deliveryMode={resource.affordance}
          gradeLevels={resource.gradeLevels}
          requiredPlanNames={resource.requiredPlanNames}
          accessTier={accessTier(resource.accessMode)}
          coverImageUrl={resource.coverImageUrl}
          isNew={resource.isNew}
          trialAvailable={resource.trialAvailable}
          locked={!canAccess(resource)}
          saved={saved.includes(resource.id)}
          savePending={savingIds.includes(resource.id)}
          onSave={() => toggleSaved(resource.id)}
          onSelect={() => openDetail(resource)}
          priority={index < 4}
          lang={lang}
          inThai={en}
        />
      ))}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh" }}>
      <div className="kru-app-shell">
        <aside className="kru-app-sidebar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 6px var(--sp-6)" }}>
            <Mascot size={36} />
            <span style={{ fontFamily: "var(--font-display)", fontWeight: "var(--fw-bold)", fontSize: "var(--fs-20)", color: "var(--text-strong)" }}>KruAorry</span>
          </div>
          <div style={{ flex: 1, overflowY: "auto" }}>
            <SideNav groups={NAV_GROUPS} value={view === "detail" ? detailReturnView : view} ariaLabel={t.nav.menu} onChange={(k) => selectNav(k as View | "live")} />
          </div>
          {(profile?.role === "admin" || profile?.role === "owner") && (
            <Button size="sm" block variant="soft" icon={ShieldCheck} onClick={() => router.push("/admin")} style={{ marginTop: "var(--sp-4)" }}>
              {t.adminFull}
            </Button>
          )}
          <Button size="sm" block variant="ghost" icon={LogOut} onClick={() => void handleSignOut()} loading={signingOut} style={{ marginTop: "var(--sp-4)" }}>
            {t.signOut}
          </Button>
        </aside>

        <div className="kru-app-main">
          <header className="kru-app-header">
            <SearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                if (view !== "library" && view !== "favorites") setView("library");
              }}
              placeholder={t.searchPlaceholder}
              ariaLabel={t.searchAria}
              clearLabel={t.clearSearch}
              style={{ flex: 1, maxWidth: 560 }}
            />
            <div style={{ flex: 1 }} />
            <LangSwitch label={en ? "Language" : "ภาษา"} shortOnPhones inPlace />
            {(profile?.role === "admin" || profile?.role === "owner") && (
              <Button
                size="sm"
                variant="soft"
                icon={ShieldCheck}
                className="kru-admin-return-mobile"
                aria-label={t.adminFull}
                title={t.adminFull}
                onClick={() => router.push("/admin")}
              >
                {t.adminShort}
              </Button>
            )}
            {profile && (
              <button type="button" className="kru-app-header-account" onClick={() => setView("account")} title={t.openAccount}>
                <ProfileAvatar supabase={supabase} avatarPath={profile.avatarPath} name={profile.fullName || profile.email} size={36} lang={lang} />
                <span className="kru-app-header-account__copy">
                  <strong>{profile.fullName || profile.email}</strong>
                  <small>{t.planPrefix}{currentPlanDisplayName}</small>
                </span>
              </button>
            )}
          </header>

          <main style={{ padding: "var(--sp-6) var(--sp-5)", flex: 1 }} className="kru-app-content">
            {view !== "account" && entitlementState.status === "error" && (
              <div role="alert" className="kru-entitlement-alert">
                <span>{subscription && currentPlanId !== null
                  ? t.entitlementFromPeriod
                  : entitlements
                    ? t.entitlementFromEarlier
                  : t.entitlementUnknown}</span>
                <Button size="sm" variant="soft" onClick={retryEntitlements}>{t.retryEntitlements}</Button>
              </div>
            )}
            {view !== "account" && entitlementState.status === "loading" && (
              <div role="status" className="kru-entitlement-alert">
                <span>{entitlements ? t.recheckingLatest : t.recheckingPlan}</span>
              </div>
            )}
            {saveError && (
              <div role="alert" className="kru-save-alert">
                <span>{saveError[lang]}</span>
                <button type="button" onClick={() => setSaveError(null)} aria-label={t.closeAlert}>×</button>
              </div>
            )}
            {signOutError && (
              <div role="alert" className="kru-save-alert">
                <span>{signOutError[lang]}</span>
                <button type="button" onClick={() => setSignOutError(null)} aria-label={t.closeSignOutAlert}>×</button>
              </div>
            )}
            {view === "home" && (
              <div className="kru-member-home">
                <section className="kru-member-hero">
                  <div className="kru-member-hero__copy">
                    <div className="kru-member-hero__eyebrow"><Sparkles size={15} aria-hidden="true" />{t.home.eyebrow}</div>
                    <h1>{t.home.hello}{profile?.fullName ? ` ${profile.fullName}` : ""}</h1>
                    <p>{t.home.lead}</p>
                    <div className="kru-member-hero__actions">
                      <Button size="lg" icon={FolderOpen} onClick={() => setView("library")}>
                        {t.home.enterLibrary}
                      </Button>
                      <button type="button" className="kru-member-hero__link" onClick={() => setView("requests")}>
                        {t.home.suggest}<ArrowRight size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="kru-member-hero__mascot">
                    <div className="kru-member-hero__glow" aria-hidden="true" />
                    <BrandLogo href={en ? "/en" : "/"} mascotSize="clamp(96px, 24vw, 144px)" layout="stacked" className="kru-member-hero__logo" />
                  </div>
                </section>
                {!en && profile && <SchoolPromptCard supabase={supabase} userId={profile.id} />}
                <div className="kru-member-section-heading">
                  <div>
                    <span>{t.home.latestEyebrow}</span>
                    <h2>{t.home.latestTitle}</h2>
                  </div>
                  <button type="button" onClick={() => setView("library")}>{t.home.seeAll}<ArrowRight size={16} aria-hidden="true" /></button>
                </div>
                {resources.length === 0 ? (
                  <EmptyState icon={FolderOpen} title={t.home.emptyTitle} description={t.home.emptyText} />
                ) : renderResourceGrid(resources.slice(0, 3))}
              </div>
            )}

            {view === "library" && (
              <div>
                <h1 style={{ fontSize: "var(--fs-30)" }}>{t.library.title}</h1>
                <p style={{ margin: "var(--sp-3) 0 var(--sp-6)", fontSize: "var(--fs-16)", color: "var(--text-muted)" }}>{t.library.lead}</p>
                <div className="kru-discovery">
                <div className="kru-discovery-controls" role="search" aria-label={t.library.searchArea}>
                  <label className="kru-filter-field kru-filter-field--search">
                    <span>{t.library.keyword}</span>
                    <SearchField value={query} onChange={setQuery} placeholder={t.library.keywordPlaceholder} clearLabel={t.clearSearch} />
                  </label>
                  <FilterSheet id="member-library-filters" activeCount={narrowingFilters} lang={lang}>
                    <label className="kru-filter-field">
                      <span>{t.library.grade}</span>
                      <select value={grade} onChange={(event) => setGrade(event.target.value)}>
                        <option value="">{t.library.allGrades}</option>
                        {(en ? RESOURCE_GRADE_OPTIONS_EN : RESOURCE_GRADE_OPTIONS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                    <label className="kru-filter-field">
                      <span>{t.library.subject}</span>
                      <select value={category} onChange={(event) => setCategory(event.target.value)}>
                        <option value="">{t.library.allSubjects}</option>
                        {categoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                    <label className="kru-filter-field">
                      <span>{t.library.type}</span>
                      <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as ResourceTypeFilter)}>
                        {(en ? RESOURCE_TYPE_OPTIONS_EN : RESOURCE_TYPE_OPTIONS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                    <label className="kru-filter-field">
                      <span>{t.library.access}</span>
                      <select value={accessFilter} onChange={(event) => setAccessFilter(event.target.value as ResourceAccessFilter)}>
                        {(en ? ACCESS_FILTER_OPTIONS_EN : ACCESS_FILTER_OPTIONS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                  </FilterSheet>
                  <button type="button" className="kru-btn kru-btn--ghost kru-discovery-clear" onClick={clearFilters} disabled={!hasActiveFilters}>{t.library.clear}</button>
                </div>
                </div>
                <div role="status" style={{ fontSize: "var(--fs-15)", color: "var(--text-muted)", margin: "var(--sp-5) 0" }}>{t.library.found(filtered.length)}</div>
                {filtered.length === 0 ? (
                  <EmptyState icon={FolderOpen} title={t.library.noMatchTitle} description={t.library.noMatchText} />
                ) : renderResourceGrid(filtered, 2)}
              </div>
            )}

            {view === "favorites" && (
              <div>
                <div className="kru-member-section-heading">
                  <div>
                    <span>{t.favorites.eyebrow}</span>
                    <h1 style={{ fontSize: "var(--fs-30)" }}>{t.favorites.title}</h1>
                  </div>
                  {hasActiveFilters && <button type="button" onClick={clearFilters}>{t.library.clear}</button>}
                </div>
                <p style={{ margin: "var(--sp-3) 0 var(--sp-6)", color: "var(--text-muted)" }}>{t.favorites.lead}</p>
                {saved.length === 0 ? (
                  <EmptyState
                    icon={Heart}
                    title={t.favorites.emptyTitle}
                    description={t.favorites.emptyText}
                  />
                ) : favoriteResources.length === 0 ? (
                  <EmptyState icon={Heart} title={t.favorites.noMatchTitle} description={t.favorites.noMatchText} />
                ) : renderResourceGrid(favoriteResources, 2)}
              </div>
            )}

            {view === "detail" && detail && (
              <div>
                <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => setView(detailReturnView)} style={{ marginBottom: "var(--sp-5)" }}>
                  {detailReturnView === "favorites" ? t.detail.backFavorites : t.detail.backLibrary}
                </Button>
                <div className="kru-detail-grid">
                  <div>
                    <h1 style={{ fontSize: "var(--fs-36)" }}>{detail.title}</h1>
                    <div style={{ margin: "var(--sp-5) 0 var(--sp-6)", color: "var(--text-muted)" }}>{detail.meta}</div>
                    {(en ? formatResourceGradesEn(detail.gradeLevels) : formatResourceGrades(detail.gradeLevels)) && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "calc(-1 * var(--sp-3)) 0 var(--sp-5)" }}>
                        <Badge tone="info">{en ? formatResourceGradesEn(detail.gradeLevels) : formatResourceGrades(detail.gradeLevels)}</Badge>
                        {en && <Badge>{SITE_EN.common.contentInThai}</Badge>}
                      </div>
                    )}
                    <PublicResourceCover
                      title={detail.title}
                      url={detail.coverImageUrl}
                      deliveryMode={detail.affordance}
                      lang={lang}
                      eager
                      style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--r-panel)", height: 320 }}
                    />
                    <div style={{ display: "grid", gap: "var(--sp-6)", marginTop: "var(--sp-8)", maxWidth: 640 }}>
                      <div>
                        <h2 style={{ fontSize: "var(--fs-20)" }}>{t.detail.whatIsThis}</h2>
                        <p style={{ fontSize: "var(--fs-16)", lineHeight: "var(--lh-loose)", color: "var(--text-body)" }}>{detail.description || "—"}</p>
                      </div>
                    </div>
                  </div>
                  <div className="kru-detail-side">
                    <div className="kru-card" style={{ padding: "var(--sp-7)" }}>
                      <div style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-18)", fontWeight: "var(--fw-semibold)" }}>
                        {detail.accessMode === "plans" && !canAccess(detail) && entitlementState.status !== "loaded"
                          ? t.detail.cantCheck
                          : canAccess(detail) ? t.detail.ready : detail.accessMode === "locked" ? t.detail.locked : hasPendingUpgradeFor(detail) ? t.detail.pending : t.detail.forPro}
                      </div>
                      {!canAccess(detail) && detail.requiredPlanNames.length > 0 && (
                        <p style={{ marginTop: "var(--sp-3)", color: "var(--text-muted)", fontSize: "var(--fs-14)" }}>
                          {detail.accessMode === "plans" && !canAccess(detail) && entitlementState.status !== "loaded"
                            ? t.detail.retryBeforePaying
                            : hasPendingUpgradeFor(detail)
                            ? t.detail.pendingInfo
                            : t.detail.unlockFor(`${planAudienceLabel(detail.requiredPlanNames)}`)}
                        </p>
                      )}
                      <Button block size="lg" style={{ marginTop: "var(--sp-6)" }} disabled={!canAccess(detail) && detail.accessMode === "locked"} onClick={() => openResource(detail)}>
                        {detail.accessMode === "plans" && !canAccess(detail) && entitlementState.status !== "loaded"
                          ? entitlementState.status === "loading" ? t.detail.checking : t.detail.retryCheck
                          : canAccess(detail) ? t.detail.open : detail.accessMode === "locked" ? t.detail.notAvailable : hasPendingUpgradeFor(detail) ? t.detail.followUpgrade : t.detail.upgrade}
                      </Button>
                      <Button
                        block
                        variant="ghost"
                        loading={savingIds.includes(detail.id)}
                        aria-pressed={saved.includes(detail.id)}
                        onClick={() => toggleSaved(detail.id)}
                        style={{ marginTop: "var(--sp-4)" }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--gap-inline)" }}>
                          <Heart size={18} strokeWidth={1.75} fill={saved.includes(detail.id) ? "currentColor" : "none"} aria-hidden="true" />
                          <span>{saved.includes(detail.id) ? t.detail.saved : t.detail.saveForLater}</span>
                        </span>
                      </Button>
                    </div>
                  </div>
                </div>
                <ResourceFeedback
                  resourceId={detail.id}
                  authenticated={Boolean(profile)}
                  canInteract={canAccess(detail)}
                  initialAverage={detail.reviewAverage}
                  initialCount={detail.reviewCount}
                  lang={lang}
                />
              </div>
            )}

            {view === "requests" && (
              <div>
                <h1 style={{ fontSize: "var(--fs-30)" }}>{t.requests.title}</h1>
                <p style={{ margin: "var(--sp-3) 0 var(--sp-7)", color: "var(--text-muted)" }}>{t.requests.lead}</p>
                <form onSubmit={handleSubmitRequest} className="kru-card" style={{ padding: "var(--sp-6)", display: "flex", gap: "var(--sp-4)", alignItems: "flex-end", flexWrap: "wrap", maxWidth: 700, marginBottom: "var(--sp-8)" }}>
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <Input label={t.requests.label} placeholder={t.requests.placeholder} value={newRequestTitle} onChange={(e) => setNewRequestTitle(e.target.value)} />
                  </div>
                  <Button type="submit" loading={submittingRequest}>
                    {t.requests.submit}
                  </Button>
                  {requestError && <p style={{ width: "100%", fontSize: "var(--fs-14)", color: "var(--status-danger-fg)" }}>{requestError[lang]}</p>}
                </form>
                {requests.length === 0 ? (
                  <EmptyState icon={MessageSquareText} title={t.requests.emptyTitle} description={t.requests.emptyText} />
                ) : (
                  <div style={{ display: "grid", gap: "var(--sp-5)", maxWidth: 700 }}>
                    {requests.map((r) => (
                      <div key={r.id} className="kru-card" style={{ padding: "var(--sp-6)", display: "flex", alignItems: "center", gap: "var(--sp-6)" }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: "var(--fw-semibold)" }}>{r.title}</div>
                          <div style={{ fontSize: "var(--fs-14)", color: "var(--text-muted)" }}>{t.requests.yours}</div>
                        </div>
                        <Badge tone={REQUEST_STATUS_TONE[r.status]}>{t.requestStatus[r.status]}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {view === "plans" && (
              <div>
                <h1 style={{ fontSize: "var(--fs-30)" }}>{t.plans.title}</h1>
                <p style={{ margin: "var(--sp-3) 0 var(--sp-7)", color: "var(--text-muted)" }}>{t.plans.currentIs(currentPlanDisplayName)}</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--gap-grid)" }}>
                  {plans.map((plan) => {
                    const isCurrent = currentPlanId === plan.id
                      && !(entitlementState.status !== "loaded" && currentPlanId === "free");
                    return (
                      <div key={plan.id} className="kru-card" style={{ padding: "var(--sp-7)", display: "flex", flexDirection: "column" }}>
                        <div style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-20)", fontWeight: "var(--fw-semibold)" }}>{en ? planDisplayNameEn(plan.id, plan.name) : plan.name}</div>
                        {plan.isPopular && <Badge tone="success">{t.plans.recommended}</Badge>}
                        <div style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-30)", fontWeight: "var(--fw-bold)", marginTop: 8 }}>{en ? planPriceTextEn(plan.priceLabel) : plan.priceLabel}</div>
                        <p style={{ fontSize: "var(--fs-14)", color: "var(--text-muted)", marginTop: 8 }}>{en ? planPriceTextEn(plan.note) : plan.note}</p>
                        <div className="kru-plan-benefits">
                          <strong>{t.plans.benefits}</strong>
                          <ul>
                            {plan.benefits.map((benefit) => (
                              <li key={benefit.featureId}>
                                <CheckCircle2 size={16} aria-hidden="true" />
                                <span>{benefitLabel(benefit, lang, t)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        {plan.id === "founder" && (
                          <div role="status" className="kru-founder-capacity">
                            {membershipSchemaReadiness === "unavailable" ? (
                              <span>{t.plans.systemUnavailable}</span>
                            ) : founderCapacity ? (
                              <strong>{founderPublicNotice(founderCapacity, lang)}</strong>
                            ) : (
                              <span>{membershipSchemaReadiness === "checking" ? t.plans.checkingReadiness : t.plans.cantCheckSeats}</span>
                            )}
                          </div>
                        )}
                        <div style={{ marginTop: "var(--sp-6)" }}>
                          {isCurrent ? (
                            <Badge tone="success">{t.plans.yourPlan}</Badge>
                          ) : currentPlanId === null || entitlementState.status !== "loaded" ? (
                            <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-14)" }}>{t.plans.checkFirst}</span>
                          ) : plan.id === "free" ? null : (
                            <Link
                              className="kru-btn kru-btn--primary kru-btn--block"
                              href={hrefInLang(proUpgradeHref({ planId: plan.id === "founder" && founderCapacity?.isFull ? "teacher" : (plan.id as UpgradePlanId) }), lang)}
                              onClick={() => trackEvent("upgrade_click", { plan_id: plan.id, source: "member_app_plans" })}
                            >
                              {t.plans.apply}
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p style={{ marginTop: "var(--sp-7)", fontSize: "var(--fs-14)", color: "var(--text-muted)" }}>
                  {t.plans.howBefore}<Link href={en ? "/en/membership" : "/membership"}>{t.plans.howLink}</Link>{t.plans.howAfter}
                </p>
              </div>
            )}

            {view === "account" && profile && (
              <ProfileSettings
                lang={lang}
                supabase={supabase}
                profile={profile}
                onUpdated={setProfile}
                onSignOut={() => void handleSignOut()}
                signingOut={signingOut}
                passwordAuthEmail={passwordAuthEmail}
                schoolSection={en ? undefined : <MySchoolSection supabase={supabase} />}
                membershipSummary={(
                  <MemberAccountStatus
                    lang={lang}
                    currentPlanId={currentPlanId}
                    entitlementsStatus={entitlementState.status}
                    onRetryEntitlements={retryEntitlements}
                    plans={plans}
                    subscription={subscription}
                    subscriptionError={subscriptionError}
                    applications={upgradeRequests}
                    applicationsError={upgradeRequestsError}
                  />
                )}
              />
            )}
          </main>
        </div>
      </div>

      <nav className="kru-app-mobile-tabs" aria-label={t.nav.mobileMenu}>
        {NAV_GROUPS[0].items.map((tab) => {
          const active = view === tab.key || (view === "detail" && tab.key === detailReturnView);
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectNav(tab.key as View)}
              aria-current={active ? "page" : undefined}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, border: "none", background: "transparent", color: active ? "var(--brand)" : "var(--text-muted)", fontSize: "var(--fs-12)", padding: "6px 4px", flex: 1 }}
            >
              <tab.icon size={22} strokeWidth={1.75} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <MemberContactMenu lang={lang} />

      <style>{`
        .kru-app-shell { display: flex; min-height: 100vh; }
        .kru-app-sidebar { display: none; }
        .kru-app-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .kru-app-header { background: var(--white); border-bottom: 1px solid var(--border-subtle); height: 64px; padding: 0 var(--sp-5); display: flex; align-items: center; gap: var(--sp-4); position: sticky; top: 0; z-index: 10; }
        .kru-app-header-account { display: none; border: 0; border-radius: var(--r-md); background: transparent; color: inherit; text-align: left; cursor: pointer; }
        .kru-app-header-account:focus-visible { outline: 0; box-shadow: var(--ring-focus); }
        .kru-app-header-account__copy { display: grid; gap: 2px; font-size: var(--fs-14); line-height: 1.3; }
        .kru-app-header-account__copy small { color: var(--text-muted); font-size: var(--fs-13); }
        .kru-admin-return-mobile { flex: 0 0 auto; }
        .kru-app-content { padding-bottom: calc(152px + env(safe-area-inset-bottom)) !important; overflow-x: hidden; }
        .kru-app-mobile-tabs { position: fixed; bottom: 0; left: 0; right: 0; min-height: 64px; padding-bottom: env(safe-area-inset-bottom); background: var(--white); border-top: 1px solid var(--border-subtle); display: flex; z-index: 20; }
        .kru-app-mobile-tabs > button { min-width: 0; min-height: 56px; }
        .kru-resource-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); align-items: stretch; gap: var(--gap-grid); }
        .kru-discovery { container-type: inline-size; container-name: kru-discovery; }
        .kru-discovery-controls { padding: var(--sp-5); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); align-items: end; border: 1px solid var(--border-subtle); border-radius: var(--r-card); background: var(--surface-card); }
        .kru-filter-field { min-width: 0; display: grid; gap: 7px; color: var(--text-body); font-size: var(--fs-13); font-weight: var(--fw-semibold); }
        .kru-filter-field select { width: 100%; min-height: 48px; padding: 0 var(--sp-4); border: 1px solid var(--border-default); border-radius: var(--r-md); background: var(--white); color: var(--text-strong); font: inherit; font-weight: var(--fw-regular); }
        .kru-save-alert { margin-bottom: var(--sp-5); padding: var(--sp-4) var(--sp-5); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); border: 1px solid var(--border-default); border-radius: var(--r-md); background: var(--status-danger-bg); color: var(--status-danger-fg); font-size: var(--fs-14); }
        .kru-save-alert button { min-width: 36px; min-height: 36px; border: 0; border-radius: var(--r-pill); background: transparent; color: inherit; font-size: var(--fs-24); cursor: pointer; }
        .kru-entitlement-alert { margin-bottom: var(--sp-5); padding: var(--sp-4) var(--sp-5); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); border: 1px solid var(--border-default); border-radius: var(--r-md); background: var(--status-warning-bg); color: var(--status-warning-fg); font-size: var(--fs-14); line-height: 1.55; }
        .kru-detail-grid { display: grid; grid-template-columns: 1fr; gap: var(--sp-7); }
        .kru-member-home { display: grid; gap: var(--sp-7); }
        .kru-member-hero { position: relative; isolation: isolate; overflow: hidden; border-radius: var(--r-panel); padding: var(--sp-7); min-height: 300px; display: grid; align-items: center; background: radial-gradient(circle at 90% 20%, rgba(255,255,255,.95) 0 10%, transparent 42%), linear-gradient(135deg, var(--purple-100), var(--pink-50) 52%, var(--blue-100)); border: 1px solid rgba(195,176,252,.55); box-shadow: var(--shadow-lg); }
        .kru-member-hero::after { content: ""; position: absolute; width: 220px; height: 220px; right: -72px; bottom: -110px; border-radius: 50%; background: rgba(242,105,154,.12); z-index: -1; }
        .kru-member-hero__copy { max-width: 640px; position: relative; z-index: 2; }
        .kru-member-hero__eyebrow { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: var(--r-pill); background: rgba(255,255,255,.72); color: var(--purple-700); font-size: var(--fs-13); font-weight: var(--fw-semibold); }
        .kru-member-hero h1 { margin-top: var(--sp-5); font-size: clamp(2rem, 7vw, 3.2rem); max-width: 560px; }
        .kru-member-hero p { margin-top: var(--sp-4); font-size: var(--fs-16); line-height: var(--lh-loose); max-width: 590px; color: var(--text-body); }
        .kru-member-hero__actions { margin-top: var(--sp-6); display: flex; align-items: center; gap: var(--sp-4); flex-wrap: wrap; }
        .kru-member-hero__link { min-height: var(--tap-min); display: inline-flex; align-items: center; gap: 7px; border: 0; background: transparent; color: var(--purple-700); font-size: var(--fs-15); font-weight: var(--fw-semibold); cursor: pointer; }
        .kru-member-hero__mascot { min-height: 180px; margin-top: var(--sp-5); display: grid; place-items: center; position: relative; }
        .kru-member-hero__glow { position: absolute; width: 148px; height: 148px; border-radius: 50%; background: rgba(255,255,255,.72); box-shadow: 0 0 0 14px rgba(255,255,255,.2); }
        .kru-member-hero__logo { position: relative; filter: drop-shadow(0 18px 20px rgba(92,65,178,.18)); }
        .kru-member-hero__logo .kru-brand-logo__copy strong { font-size: var(--fs-20); }
        .kru-member-section-heading { display: flex; align-items: end; justify-content: space-between; gap: var(--sp-4); }
        .kru-member-section-heading span { color: var(--pink-700); font-size: var(--fs-13); font-weight: var(--fw-semibold); }
        .kru-member-section-heading h2 { margin-top: 4px; font-size: var(--fs-24); }
        .kru-member-section-heading button { border: 0; background: transparent; color: var(--purple-700); display: inline-flex; align-items: center; gap: 5px; min-height: var(--tap-min); font-weight: var(--fw-semibold); cursor: pointer; }
        .kru-founder-capacity { margin-top: var(--sp-4); padding: var(--sp-4); border-radius: var(--r-md); background: var(--purple-50); display: grid; gap: 4px; color: var(--text-body); font-size: var(--fs-13); }
        .kru-founder-capacity strong { color: var(--text-strong); }
        .kru-plan-benefits { margin-top: var(--sp-5); display: grid; gap: var(--sp-3); }
        .kru-plan-benefits ul { margin: 0; padding: 0; display: grid; gap: 8px; }
        .kru-plan-benefits li { display: flex; align-items: flex-start; gap: 8px; color: var(--text-body); font-size: var(--fs-14); list-style: none; }
        .kru-plan-benefits li > :first-child { flex: 0 0 auto; margin-top: 2px; color: var(--status-success-fg); }
        .kru-app-content a.kru-btn:hover { color: var(--text-on-brand); text-decoration: none; }
        .kru-contact-fab { position: fixed; right: max(var(--sp-5), env(safe-area-inset-right)); bottom: calc(80px + env(safe-area-inset-bottom)); z-index: 40; display: grid; justify-items: end; gap: var(--sp-3); }
        .kru-contact-fab__trigger { min-height: 48px; padding: 0 var(--sp-5); display: inline-flex; align-items: center; gap: 9px; border: 0; border-radius: var(--r-pill); color: var(--white); background: linear-gradient(135deg, var(--purple-700), var(--pink-700)); box-shadow: var(--shadow-xl); font-weight: var(--fw-semibold); cursor: pointer; }
        .kru-contact-fab__menu { width: min(310px, calc(100vw - 32px)); padding: var(--sp-5); display: grid; gap: var(--sp-3); border: 1px solid var(--border-subtle); border-radius: var(--r-lg); background: rgba(255,255,255,.97); box-shadow: var(--shadow-xl); backdrop-filter: blur(14px); }
        .kru-contact-fab__menu p { margin-top: 2px; color: var(--text-muted); font-size: var(--fs-13); }
        .kru-contact-fab__link { min-height: 44px; padding: 0 var(--sp-4); display: flex; align-items: center; gap: 10px; border-radius: var(--r-md); background: var(--purple-50); color: var(--purple-700); font-size: var(--fs-14); font-weight: var(--fw-semibold); }
        .kru-contact-fab__link:hover { background: var(--purple-100); color: var(--purple-800); text-decoration: none; }
        .kru-contact-fab__version { margin: 0; color: var(--text-muted); font-size: var(--fs-12); }
        @media (min-width: 768px) {
          @container kru-discovery (min-width: 640px) {
            .kru-discovery-controls { grid-template-columns: repeat(4, minmax(0, 1fr)); }
            .kru-filter-field--search { grid-column: 1 / 4; grid-row: 1; }
            .kru-discovery-clear { grid-column: 4; grid-row: 1; }
          }
          @container kru-discovery (min-width: 900px) {
            .kru-discovery-controls { grid-template-columns: minmax(200px, 1.5fr) repeat(4, minmax(110px, 1fr)) auto; }
            .kru-filter-field--search, .kru-discovery-clear { grid-column: auto; grid-row: auto; }
          }
        }
        @media (min-width: 900px) {
          .kru-member-hero { grid-template-columns: minmax(0, 1fr) 220px; padding: var(--sp-9); }
          .kru-member-hero__mascot { min-height: 230px; margin-top: 0; }
          .kru-member-hero__glow { width: 190px; height: 190px; box-shadow: 0 0 0 20px rgba(255,255,255,.2); }
        }
        @media (min-width: 1024px) {
          .kru-app-sidebar { display: flex; flex-direction: column; width: 272px; flex: 0 0 auto; background: var(--white); border-right: 1px solid var(--border-subtle); padding: var(--sp-6); position: sticky; top: 0; height: 100vh; }
          .kru-app-header { height: 72px; padding: 0 var(--sp-8); }
          .kru-app-header-account { display: flex; }
          .kru-admin-return-mobile { display: none; }
          .kru-app-content { padding: var(--sp-8) !important; }
          .kru-app-mobile-tabs { display: none; }
          .kru-detail-grid { grid-template-columns: 1fr 340px; gap: var(--sp-9); }
          .kru-detail-side { position: sticky; top: var(--sp-6); }
          .kru-contact-fab { bottom: var(--sp-7); right: var(--sp-7); }
        }
        @media (max-width: 639px) {
          .kru-admin-return-mobile > span { display: none; }
          .kru-admin-return-mobile { width: 40px; padding-inline: 0; }
        }
      `}</style>
    </div>
  );
}
