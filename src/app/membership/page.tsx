"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Home, MessageCircle } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { LangSwitch } from "@/components/LangSwitch";
import { Badge, Button } from "@/components/ui";
import { LINE_OA_URL } from "@/lib/config";
import { lineSlipAction, lineSlipMessage } from "@/lib/lineSlipLink";
import { trialNudgeFor } from "@/lib/trialNudge";
import { useSiteLang } from "@/components/SiteLang";
import { hrefInLang } from "@/lib/siteLang";
import {
  billingOptions,
  both,
  conversionConfirmWords,
  errorWords,
  failedChecksWords,
  membershipDate,
  membershipText,
  planBenefits,
  planCardCopy,
  planChangeConfirmWords,
  planCheckWords,
  planWithInterval,
  trialNudgeWords,
  trialUnavailable,
  trialWords,
  type MembershipText,
  type Words,
} from "@/lib/membershipText";
import { type MembershipBillingInterval } from "@/lib/membershipPlanCopy";
import { resolveWizardStep, shouldShowMembershipStepper, type WizardStep } from "@/lib/membershipSteps";
import { isTestCleanupReason, membershipApplicationPlanLabel } from "@/lib/membershipCopy";
import { readSlipSent, writeSlipSent } from "@/lib/slipSentMark";
import { classifySlipFailure, fetchMyWebSlipStatus, uploadMembershipSlip, type WebSlipStatus } from "@/lib/membershipSlip";
import { resolveMembershipBodyMode } from "@/lib/membershipBodyMode";
import { MembershipStepper } from "./PaymentFlow";
import { LineAddFriendCard } from "./LineAddFriendCard";
import { ApplicationHistory, ApprovedPanel, PendingSummary, PlanStep, RejectedPanel, SlipStep, TransferStep, WaitingStep, type PlanCardView, type WebSlipView } from "./WizardSteps";
import { trackEvent } from "@/lib/analytics";
import {
  convertFounderApplicationToTeacher,
  createMembershipApplication,
  fetchEntitlementsResult,
  fetchFounderCapacity,
  fetchMembershipReturnResource,
  fetchMyFounderHistory,
  fetchMyTeacherTrialStatus,
  fetchPlans,
  fetchUpgradeRequestsResult,
  startTeacherTrial,
  type Plan,
  type TeacherTrialStatus,
  type UpgradeRequest,
} from "@/lib/data";
import { founderSeatsBadge, type FounderCapacity } from "@/lib/founderCapacity";
import {
  fetchMembershipSchemaReadiness,
  type MembershipSchemaReadiness,
} from "@/lib/membershipSchemaReadiness";
import { createClient } from "@/lib/supabase/client";
import { EMPTY_ENTITLEMENTS, type EntitlementSnapshot } from "@/lib/entitlement";
import {
  canRequestMembershipRenewal,
  fetchMemberSubscription,
  isMembershipExpired,
  type MemberSubscription,
} from "@/lib/memberAccount";
import {
  canStartMembershipApplication,
  entitlementSatisfiesRequestedPlan,
  founderChecksBlockPlan,
  founderChecksBlockPlanSelection,
  founderChecksRequiredForPlanSelection,
  hasCurrentPaidMembership,
  membershipApplicationPlanMismatch,
  membershipAutoReturnDestination,
  membershipPlanUnlocksResource,
  membershipResourceHasSelectablePlan,
  membershipReturnResourceId,
  membershipReturnResourceState,
  membershipReturnTarget,
  pendingMembershipApplication,
  resolveMembershipPlanSelection,
  requestedMembershipPlan,
} from "@/lib/membershipJourney";
import { createLatestRefreshRunner } from "@/lib/latestRefresh";
import {
  failedMembershipChecks,
  membershipChecksLoading,
  onlyFounderChecksFailed,
} from "@/lib/membershipChecks";
import { planDisplayName } from "@/lib/planDisplay";
import { FREE_SIGNUP_HREF } from "@/lib/authReturnPath";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { MembershipIntro, useMembershipIntro } from "./MembershipIntro";
import { SocialLinks } from "@/components/SocialLinks";

const isSupabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

type MembershipPlanId = "founder" | "teacher";

export default function MembershipPage() {
  // Thai /membership only (its layout provides it): the H1 and intro are in the server-rendered
  // loading state, so they are in the page source, and the loaded page draws them again.
  const intro = useMembershipIntro();
  return (
    <Suspense fallback={<div className="kru-membership-page" aria-busy="true">{intro && <MembershipIntro pricing={intro.pricing} />}</div>}>
      <MembershipContent />
    </Suspense>
  );
}

function MembershipContent() {
  const router = useRouter();
  // ไทย | English on this page itself (เว็บ 2 ภาษา): switching only changes the words; the
  // plan, monthly/yearly, step and everything typed stay as they are, and nothing is sent.
  const lang = useSiteLang();
  const t = membershipText(lang);
  const en = lang === "en";
  const inLang = (href: string) => hrefInLang(href, lang);
  const searchParams = useSearchParams();
  const requestedPlan = searchParams.get("plan");
  const requestedPlanId = requestedMembershipPlan(requestedPlan);
  const requestedReturnPaths = searchParams.getAll("returnTo");
  const requestedReturnTo = requestedReturnPaths.length === 1 ? requestedReturnPaths[0] : null;
  const returnTarget = membershipReturnTarget(requestedReturnTo);
  const returnTo = returnTarget.destination;
  const returnResourceId = membershipReturnResourceId(requestedReturnTo);
  const hasAutoReturned = useRef(false);
  const intro = useMembershipIntro();
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState(!isSupabaseConfigured);
  const [schemaReadiness, setSchemaReadiness] = useState<MembershipSchemaReadiness>(isSupabaseConfigured ? "checking" : "unavailable");
  const [capacity, setCapacity] = useState<FounderCapacity | null>(null);
  const [capacityLoaded, setCapacityLoaded] = useState(!isSupabaseConfigured);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanPreference, setSelectedPlanPreference] = useState<MembershipPlanId>(
    requestedPlanId ?? "founder",
  );
  const shouldLoadFounderChecks = founderChecksRequiredForPlanSelection(selectedPlanPreference);
  // 082: Teacher Pro can be yearly (699) or monthly (79). Founder is always yearly.
  const [billingInterval, setBillingInterval] = useState<MembershipBillingInterval>(
    searchParams.get("billing") === "month" ? "month" : "year",
  );
  const [applications, setApplications] = useState<UpgradeRequest[]>([]);
  const [applicationsError, setApplicationsError] = useState(false);
  const [founderHistory, setFounderHistory] = useState(false);
  const [founderHistoryLoaded, setFounderHistoryLoaded] = useState(!isSupabaseConfigured);
  const [founderHistoryError, setFounderHistoryError] = useState(false);
  const [returnResourceRead, setReturnResourceRead] = useState<{
    resourceId: string;
    requiredPlanIds: string[];
    error: boolean;
  } | null>(null);
  const [entitlements, setEntitlements] = useState<EntitlementSnapshot>(EMPTY_ENTITLEMENTS);
  const [subscription, setSubscription] = useState<MemberSubscription | null>(null);
  const [memberStatusError, setMemberStatusError] = useState(false);
  // Which of the two reads behind memberStatusError failed (for the message only).
  const [entitlementsFailed, setEntitlementsFailed] = useState(false);
  const [subscriptionFailed, setSubscriptionFailed] = useState(false);
  const [memberStatusLoaded, setMemberStatusLoaded] = useState(!isSupabaseConfigured);
  const [submitting, setSubmitting] = useState(false);
  // 083: free 7-day Teacher Pro trial (once per account, confirmed email, never a member before).
  const [trialStatus, setTrialStatus] = useState<TeacherTrialStatus | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<Words | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // Wizard: the step the member moved to with next / back in this visit, and
  // whether "ส่งสลิปแล้ว" was pressed for the current reference (kept per
  // reference in this browser only, never in the database).
  const [requestedStep, setRequestedStep] = useState<WizardStep | null>(null);
  const [slipMark, setSlipMark] = useState<{ referenceCode: string; sent: boolean } | null>(null);
  const [slipFeedback, setSlipFeedback] = useState<Words | null>(null);
  // The LINE message could not be copied: show it to copy by hand (in the language on screen).
  const [slipFallback, setSlipFallback] = useState(false);
  // Web slip upload (093): the status the server holds for the current application and the local picture.
  const [webSlipStatus, setWebSlipStatus] = useState<{ requestId: string; status: WebSlipStatus } | null>(null);
  const [webSlip, setWebSlip] = useState<{ requestId: string; file: File | null; previewUrl: string | null; phase: WebSlipView["phase"]; error: WebSlipView["error"] }>(
    { requestId: "", file: null, previewUrl: null, phase: "idle", error: null },
  );
  const [focusStepHeading, setFocusStepHeading] = useState(false);
  const [sawPendingApplication, setSawPendingApplication] = useState(false);
  const [stepScope, setStepScope] = useState<string | null | undefined>(undefined);

  // A legacy account can legitimately have an older pending application and a
  // newer resolved record. Keep the still-actionable request visible instead
  // of hiding it behind history; the membership schema migration prevents
  // more than one pending request per member once it is ready.
  const pendingApplication = pendingMembershipApplication(applications);
  const latestApplication = pendingApplication
    ?? applications[0]
    ?? null;
  const hasOpenApplication = pendingApplication !== null;
  const hasLocalFounderHistory = applications.some((application) => (
    application.planId === "founder" && application.status === "approved"
  )) || subscription?.planId === "founder";
  const hasFounderHistory = founderHistory || hasLocalFounderHistory;
  const founderHistoryKnown = !userId
    || hasLocalFounderHistory
    || (founderHistoryLoaded && !founderHistoryError);
  const founderChecksUnavailable = schemaReadiness !== "ready"
    || !capacityLoaded
    || capacity === null
    || (Boolean(userId) && !founderHistoryKnown);
  const checksInput = {
    isConfigured: isSupabaseConfigured,
    schemaReadiness,
    authLoaded,
    signedIn: Boolean(userId),
    memberStatusLoaded,
    capacityLoaded,
    founderHistoryLoaded,
    founderChecksNeeded: shouldLoadFounderChecks,
    capacityMissing: capacity === null,
    founderHistoryError,
    applicationsError,
    entitlementsError: entitlementsFailed,
    subscriptionError: subscriptionFailed,
  };
  const checksLoading = membershipChecksLoading(checksInput);
  const failedChecks = failedMembershipChecks(checksInput);
  const failedChecksKey = failedChecks.join(",");
  // Names of the failed reads only (never data), so a support screenshot of the console says which one.
  useEffect(() => {
    if (failedChecksKey) console.error(`membership checks failed: ${failedChecksKey}`);
  }, [failedChecksKey]);
  const founderOfferUnavailable = Boolean(userId) && (!founderHistoryKnown || hasFounderHistory);
  const returnResourceState = membershipReturnResourceState(returnResourceId, returnResourceRead);
  const returnResourceLoaded = returnResourceState.loaded;
  const returnResourceError = returnResourceState.error;
  const returnResourcePlanIds = returnResourceState.requiredPlanIds;
  const noSelectablePlanForResource = returnResourceId !== null
    && returnResourceLoaded
    && !returnResourceError
    && !membershipResourceHasSelectablePlan(returnResourcePlanIds);
  const resolvedPlanId = resolveMembershipPlanSelection(
    selectedPlanPreference,
    returnResourcePlanIds,
    returnResourceId !== null,
    returnResourceLoaded,
    founderOfferUnavailable,
  );
  // Founder is full or already used on this account: Teacher Pro is the plan that can be bought.
  const founderPlanBlocked = capacity?.isFull === true || (Boolean(userId) && founderHistoryKnown && hasFounderHistory);
  const teacherSelectable = !returnResourceId || !returnResourceLoaded || returnResourcePlanIds.includes("teacher");
  const selectedPlanId: MembershipPlanId = resolvedPlanId === "founder" && founderPlanBlocked && teacherSelectable && pendingApplication === null
    ? "teacher"
    : resolvedPlanId;
  const selectedFounderChecksUnavailable = founderChecksBlockPlan(selectedPlanId, founderChecksUnavailable);
  const hasCurrentMembership = memberStatusLoaded && hasCurrentPaidMembership(entitlements, subscription);
  const currentPlanId = entitlements.planId !== "free"
    ? entitlements.planId
    : hasCurrentMembership && subscription
      ? subscription.planId
      : entitlements.planId;
  const effectiveReturnPlanIds: readonly string[] = (
    returnResourceId
      ? returnResourcePlanIds
      : requestedPlanId
        ? [requestedPlanId]
        : []
  );
  const effectiveReturnPlanKey = effectiveReturnPlanIds.join(",");
  const currentPlanUnlocksReturn = effectiveReturnPlanIds.length > 0
    && membershipPlanUnlocksResource(currentPlanId, effectiveReturnPlanIds);
  const requestedPlanMismatch = (requestedPlanId !== null || returnResourceId !== null)
    && hasCurrentMembership
    && currentPlanId !== selectedPlanId
    && !currentPlanUnlocksReturn;
  const hasUnlockedMembership = hasCurrentMembership
    && returnResourceLoaded
    && !returnResourceError
    && (returnResourceId
      ? membershipPlanUnlocksResource(entitlements.planId, returnResourcePlanIds)
      : entitlementSatisfiesRequestedPlan(entitlements, requestedPlanId));
  const canCreateApplication = memberStatusLoaded
    && schemaReadiness === "ready"
    && !memberStatusError
    && !applicationsError
    && !selectedFounderChecksUnavailable
    && !noSelectablePlanForResource
    && (selectedPlanId !== "founder" || founderHistoryKnown)
    && (!returnResourceId || (
      returnResourceLoaded
      && !returnResourceError
      && returnResourcePlanIds.includes(selectedPlanId)
    ))
    && canStartMembershipApplication(
      applications,
      entitlements,
      subscription,
      selectedPlanId,
      hasFounderHistory,
    );
  const currentMembershipPlanId = ["founder", "teacher"].includes(currentPlanId)
    ? currentPlanId as MembershipPlanId
    : null;
  const applicationPlanId: MembershipPlanId = hasOpenApplication && ["founder", "teacher"].includes(pendingApplication.planId)
    ? pendingApplication.planId as MembershipPlanId
    : hasCurrentMembership && !requestedPlanMismatch && currentMembershipPlanId
      ? currentMembershipPlanId
      : selectedPlanId;
  const applicationFounderChecksUnavailable = founderChecksBlockPlan(applicationPlanId, founderChecksUnavailable);
  const applicationFounderHistoryError = founderChecksBlockPlan(applicationPlanId, founderHistoryError);
  const pendingFounderChecksUnavailable = founderChecksBlockPlan(latestApplication?.planId, founderChecksUnavailable);
  const pendingReference = pendingApplication?.referenceCode ?? null;
  const trackedReference = latestApplication?.referenceCode ?? null;
  // A different (or new) application starts from its own state: step 2 unless its
  // slip was sent. Adjusting state while rendering (not in an effect) avoids a
  // flash of the wrong step.
  if (stepScope !== trackedReference) {
    setStepScope(trackedReference);
    if (pendingReference) setSawPendingApplication(true);
    setRequestedStep(null);
    setSlipFeedback(null);
    setSlipFallback(false);
    setSlipMark(trackedReference ? { referenceCode: trackedReference, sent: readSlipSent(trackedReference) } : null);
  }
  // The server's count of web slips for the current amount decides step 4 after a reload, so wait for it too.
  const webSlipReady = pendingApplication === null || webSlipStatus?.requestId === pendingApplication.id;
  const slipMarkReady = (trackedReference === null || slipMark?.referenceCode === trackedReference) && webSlipReady;
  const pendingRequestId = pendingApplication?.id ?? null;
  const webSlipAttempts = pendingRequestId && webSlipStatus?.requestId === pendingRequestId ? webSlipStatus.status.attempts : 0;
  const webSlipAt = pendingRequestId && webSlipStatus?.requestId === pendingRequestId && webSlipAttempts > 0 ? webSlipStatus.status.lastUploadedAt : null;
  const slipSent = Boolean(pendingApplication?.lineSlipReceivedAt)
    || webSlipAttempts > 0
    || (slipMark?.referenceCode === pendingReference && slipMark.sent);
  // The member sent a slip for an application that was then declined: tell them, once.
  const rejectedNotice = latestApplication !== null
    && !hasOpenApplication
    && latestApplication.status === "declined"
    && !isTestCleanupReason(latestApplication.resolutionReasonCode)
    && slipMark?.referenceCode === latestApplication.referenceCode
    && slipMark.sent;
  const slipMessageInput = pendingApplication
    ? {
        planName: planWithInterval(membershipApplicationPlanLabel(pendingApplication.planId), pendingApplication.billingInterval, lang),
        referenceCode: pendingApplication.referenceCode,
        amountThb: pendingApplication.quotedAmountThb,
        lang,
      }
    : null;
  const slipMessage = slipMessageInput ? lineSlipMessage(slipMessageInput) : "";
  const slipAction = slipMessageInput ? lineSlipAction(process.env.NEXT_PUBLIC_LINE_OA_ID, slipMessageInput) : null;
  const membershipNeedsRenewal = canRequestMembershipRenewal(subscription);
  const membershipStatusPlanId = subscription && (hasCurrentMembership || membershipNeedsRenewal)
    ? subscription.planId
    : currentPlanId;
  const currentMembershipPlanName = plans.find((plan) => plan.id === membershipStatusPlanId)?.name
    ?? planDisplayName(membershipStatusPlanId, subscription?.planName);
  const returnActionLabel = returnTarget.canAutoReturn ? t.backToResource : t.goToLibrary;
  const canConvertPendingFounderToTeacher = !returnResourceId
    || (returnResourceLoaded && !returnResourceError && returnResourcePlanIds.includes("teacher"));
  const teacherRequestedForPendingFounder = selectedPlanId === "teacher"
    && latestApplication?.status === "pending"
    && latestApplication.planId === "founder"
    && canConvertPendingFounderToTeacher;
  const founderAlternative = (words: MembershipText) => canConvertPendingFounderToTeacher
    ? words.founderRenewOrTeacher
    : words.founderRenewOnly;
  const pendingFounderUnavailable = latestApplication?.status === "pending"
    && latestApplication.planId === "founder"
    && (capacity?.isFull === true || hasFounderHistory);
  const pendingPlanMismatch = membershipApplicationPlanMismatch(
    pendingApplication?.planId,
    returnResourcePlanIds,
    returnResourceId !== null,
    returnResourceLoaded,
    returnResourceError,
  );
  const pendingResourceEligibilityUnknown = pendingApplication !== null
    && returnResourceId !== null
    && (!returnResourceLoaded || returnResourceError);
  const pendingPaymentBlocked = memberStatusError
    || applicationsError
    || pendingFounderChecksUnavailable
    || pendingFounderUnavailable
    || pendingPlanMismatch
    || pendingResourceEligibilityUnknown
    || noSelectablePlanForResource;
  const legacyReturnQuery = new URLSearchParams({ returnTo });
  const signInHref = `${en ? "/en/login" : "/login"}?next=${encodeURIComponent(`/membership?${legacyReturnQuery.toString()}`)}`;
  const signupHref = inLang(FREE_SIGNUP_HREF);
  // After signing in, come back to this page with the chosen plan (and where to go next).
  const wizardReturnQuery = new URLSearchParams({ plan: selectedPlanId, returnTo });
  const wizardSignInHref = `${en ? "/en/login" : "/login"}?next=${encodeURIComponent(`/membership?${wizardReturnQuery.toString()}`)}`;
  const wizardStep = resolveWizardStep({
    hasPendingApplication: hasOpenApplication,
    slipSent,
    paymentBlocked: pendingPaymentBlocked,
    requested: requestedStep,
  });

  const bodyMode = resolveMembershipBodyMode({
    supabaseConfigured: isSupabaseConfigured,
    schemaReadiness,
    authLoaded,
    signedIn: Boolean(userId),
    noSelectablePlanForResource,
    hasUnlockedMembership,
    hasOpenApplication: latestApplication !== null && hasOpenApplication,
    rejectedNotice,
    memberStatusError,
    activeMembershipStillSettling: hasCurrentMembership && !requestedPlanMismatch && !returnResourceError && !memberStatusError,
    readsFailed: memberStatusError || applicationsError || applicationFounderHistoryError || returnResourceError || applicationFounderChecksUnavailable,
  });
  const wizardMode = bodyMode === "signedOut" || bodyMode === "create" || (bodyMode === "pending" && slipMarkReady);
  const showStepper = wizardMode && shouldShowMembershipStepper({
    authLoaded,
    signedIn: Boolean(userId),
    memberStatusLoaded,
    membershipActive: hasCurrentMembership,
    hasPendingApplication: hasOpenApplication,
  });
  const stepperCurrent = bodyMode === "pending" ? wizardStep : 1;

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const load = async () => {
      const [readiness, authResult, publicPlans, returnResourceResult] = await Promise.all([
        fetchMembershipSchemaReadiness(supabase),
        supabase.auth.getUser().catch(() => null),
        fetchPlans(supabase),
        returnResourceId
          ? fetchMembershipReturnResource(supabase, returnResourceId)
          : Promise.resolve({ requiredPlanIds: [] as string[], error: false }),
      ]);
      if (!active) return;
      setSchemaReadiness(readiness);
      setPlans(publicPlans);
      setReturnResourceRead(returnResourceId ? {
        resourceId: returnResourceId,
        requiredPlanIds: returnResourceResult.requiredPlanIds,
        error: returnResourceResult.error,
      } : null);
      const user = authResult
        && !authResult.error
        && isPermanentAuthUser(authResult.data.user)
        ? authResult.data.user
        : null;
      setUserId(user?.id ?? null);
      if (readiness !== "ready") {
        setCapacity(null);
        setCapacityLoaded(true);
        setApplications([]);
        setApplicationsError(false);
        setFounderHistory(false);
        setFounderHistoryLoaded(true);
        setFounderHistoryError(false);
        setEntitlements(EMPTY_ENTITLEMENTS);
        setSubscription(null);
        setMemberStatusError(false);
        setEntitlementsFailed(false);
        setSubscriptionFailed(false);
        setMemberStatusLoaded(true);
        setAuthLoaded(true);
        return;
      }
      const [founderCapacity, applicationResult, entitlementResult, subscriptionResult, founderHistoryResult] = await Promise.all([
        fetchFounderCapacity(supabase),
        user ? fetchUpgradeRequestsResult(supabase, user.id) : Promise.resolve({ applications: [], error: false }),
        user ? fetchEntitlementsResult(supabase) : Promise.resolve({ entitlements: EMPTY_ENTITLEMENTS, error: false }),
        user ? fetchMemberSubscription(supabase, user.id) : Promise.resolve({ subscription: null, error: false }),
        user && shouldLoadFounderChecks
          ? fetchMyFounderHistory(supabase)
          : Promise.resolve({ hasFounderHistory: false, error: false }),
      ]);
      if (!active) return;
      setCapacity(founderCapacity);
      setCapacityLoaded(true);
      if (user) {
        setApplications(applicationResult.applications);
      }
      setApplicationsError(applicationResult.error);
      setFounderHistory(founderHistoryResult.hasFounderHistory);
      setFounderHistoryLoaded(true);
      setFounderHistoryError(founderHistoryResult.error);
      if (!entitlementResult.error) setEntitlements(entitlementResult.entitlements);
      if (!subscriptionResult.error) setSubscription(subscriptionResult.subscription);
      setMemberStatusError(entitlementResult.error || subscriptionResult.error);
      setEntitlementsFailed(entitlementResult.error);
      setSubscriptionFailed(subscriptionResult.error);
      setMemberStatusLoaded(true);
      setAuthLoaded(true);
    };
    void load();
    return () => { active = false; };
  }, [returnResourceId, shouldLoadFounderChecks, supabase]);

  useEffect(() => {
    if (!isSupabaseConfigured || schemaReadiness !== "ready") return;
    const runner = createLatestRefreshRunner(
      () => Promise.all([
        fetchFounderCapacity(supabase),
        userId ? fetchUpgradeRequestsResult(supabase, userId) : Promise.resolve({ applications: [], error: false }),
        userId ? fetchEntitlementsResult(supabase) : Promise.resolve({ entitlements: EMPTY_ENTITLEMENTS, error: false }),
        userId ? fetchMemberSubscription(supabase, userId) : Promise.resolve({ subscription: null, error: false }),
        userId && shouldLoadFounderChecks
          ? fetchMyFounderHistory(supabase)
          : Promise.resolve({ hasFounderHistory: false, error: false }),
        returnResourceId
          ? fetchMembershipReturnResource(supabase, returnResourceId)
          : Promise.resolve({ requiredPlanIds: [] as string[], error: false }),
      ]),
      ([nextCapacity, applicationResult, entitlementResult, subscriptionResult, founderHistoryResult, returnResourceResult]) => {
        setCapacity(nextCapacity);
        if (!applicationResult.error) setApplications(applicationResult.applications);
        setApplicationsError(applicationResult.error);
        if (!founderHistoryResult.error) setFounderHistory(founderHistoryResult.hasFounderHistory);
        setFounderHistoryLoaded(true);
        setFounderHistoryError(founderHistoryResult.error);
        setReturnResourceRead(returnResourceId ? {
          resourceId: returnResourceId,
          requiredPlanIds: returnResourceResult.requiredPlanIds,
          error: returnResourceResult.error,
        } : null);
        if (!entitlementResult.error) setEntitlements(entitlementResult.entitlements);
        if (!subscriptionResult.error) setSubscription(subscriptionResult.subscription);
        setMemberStatusError(entitlementResult.error || subscriptionResult.error);
        setEntitlementsFailed(entitlementResult.error);
        setSubscriptionFailed(subscriptionResult.error);
        setMemberStatusLoaded(true);
      },
    );
    const refreshStatus = () => { void runner.request(); };
    const timer = window.setInterval(refreshStatus, 60_000);
    window.addEventListener("focus", refreshStatus);
    return () => {
      runner.dispose();
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshStatus);
    };
  }, [returnResourceId, schemaReadiness, shouldLoadFounderChecks, supabase, userId]);

  useEffect(() => {
    if (!memberStatusLoaded || !returnResourceLoaded || returnResourceError) return;
    const requiredPlanIds = effectiveReturnPlanKey
      ? effectiveReturnPlanKey.split(",")
      : [];
    const destination = membershipAutoReturnDestination(
      requestedReturnTo,
      requiredPlanIds,
      entitlements,
      hasAutoReturned.current,
    );
    if (!destination) return;
    hasAutoReturned.current = true;
    router.replace(hrefInLang(destination, lang));
  }, [effectiveReturnPlanKey, entitlements, lang, memberStatusLoaded, requestedReturnTo, returnResourceError, returnResourceLoaded, router]);

  const handleRetrySchemaReadiness = async () => {
    if (!isSupabaseConfigured || schemaReadiness === "checking") return;
    setSchemaReadiness("checking");
    setCapacityLoaded(false);
    setError(null);
    const readiness = await fetchMembershipSchemaReadiness(supabase);
    setSchemaReadiness(readiness);
    if (readiness !== "ready") {
      setCapacity(null);
      setCapacityLoaded(true);
      setApplications([]);
      setApplicationsError(false);
      setFounderHistory(false);
      setFounderHistoryLoaded(true);
      setFounderHistoryError(false);
      setEntitlements(EMPTY_ENTITLEMENTS);
      setSubscription(null);
      setMemberStatusError(false);
      setEntitlementsFailed(false);
      setSubscriptionFailed(false);
      setMemberStatusLoaded(true);
      return;
    }
    const [nextCapacity, applicationResult, entitlementResult, subscriptionResult, founderHistoryResult, returnResourceResult] = await Promise.all([
      fetchFounderCapacity(supabase),
      userId ? fetchUpgradeRequestsResult(supabase, userId) : Promise.resolve({ applications: [], error: false }),
      userId ? fetchEntitlementsResult(supabase) : Promise.resolve({ entitlements: EMPTY_ENTITLEMENTS, error: false }),
      userId ? fetchMemberSubscription(supabase, userId) : Promise.resolve({ subscription: null, error: false }),
      userId && shouldLoadFounderChecks
        ? fetchMyFounderHistory(supabase)
        : Promise.resolve({ hasFounderHistory: false, error: false }),
      returnResourceId
        ? fetchMembershipReturnResource(supabase, returnResourceId)
        : Promise.resolve({ requiredPlanIds: [] as string[], error: false }),
    ]);
    setCapacity(nextCapacity);
    setCapacityLoaded(true);
    if (!applicationResult.error) setApplications(applicationResult.applications);
    setApplicationsError(applicationResult.error);
    if (!founderHistoryResult.error) setFounderHistory(founderHistoryResult.hasFounderHistory);
    setFounderHistoryLoaded(true);
    setFounderHistoryError(founderHistoryResult.error);
    setReturnResourceRead(returnResourceId ? {
      resourceId: returnResourceId,
      requiredPlanIds: returnResourceResult.requiredPlanIds,
      error: returnResourceResult.error,
    } : null);
    if (!entitlementResult.error) setEntitlements(entitlementResult.entitlements);
    if (!subscriptionResult.error) setSubscription(subscriptionResult.subscription);
    setMemberStatusError(entitlementResult.error || subscriptionResult.error);
    setEntitlementsFailed(entitlementResult.error);
    setSubscriptionFailed(subscriptionResult.error);
    setMemberStatusLoaded(true);
  };

  // Trial ending (≤2 days) or ended: invite on this page only (no marketing messages are sent).
  // Hidden while an application is open or approved, and once a paid membership is active.
  const trialNudge = bodyMode === "pending" || bodyMode === "approved"
    ? null
    : trialNudgeFor(subscription, hasCurrentMembership);
  const handleTrialNudge = () => {
    selectPlan("teacher");
    const heading = document.getElementById("kru-step-title");
    heading?.scrollIntoView({ behavior: "smooth", block: "center" });
    heading?.focus({ preventScroll: true });
  };

  const selectPlan = (planId: MembershipPlanId) => {
    if (hasOpenApplication || (hasCurrentMembership && !requestedPlanMismatch)) return;
    if (schemaReadiness !== "ready" || memberStatusError || applicationsError) return;
    const founderChecksDeferred = planId === "founder" && !shouldLoadFounderChecks;
    if (founderChecksBlockPlanSelection(planId, founderChecksUnavailable, founderChecksDeferred)) return;
    if (returnResourceId && (!returnResourceLoaded || !returnResourcePlanIds.includes(planId))) return;
    if (planId === "founder" && founderOfferUnavailable) return;
    setSelectedPlanPreference(planId);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("plan", planId);
    window.history.replaceState(window.history.state, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
  };

  useEffect(() => {
    if (!isSupabaseConfigured || schemaReadiness !== "ready" || !userId) return;
    let active = true;
    void fetchMyTeacherTrialStatus(supabase).then((status) => {
      if (active) setTrialStatus(status);
    });
    return () => { active = false; };
  }, [schemaReadiness, supabase, userId]);

  const handleStartTrial = async () => {
    if (!userId || startingTrial || trialStatus !== "eligible") return;
    if (!window.confirm(t.confirmTrial)) return;
    setStartingTrial(true);
    setError(null);
    trackEvent("checkout_start", { plan_id: "teacher", source: "membership", billing_interval: "trial" });
    const result = await startTeacherTrial(supabase);
    if (result.error || !result.endsAt) {
      setStartingTrial(false);
      setError(errorWords(result.error, (words) => words.trialFailed));
      setTrialStatus(await fetchMyTeacherTrialStatus(supabase));
      return;
    }
    trackEvent("pro_activated", { plan_id: "teacher", source: "trial" });
    window.location.assign(inLang(returnTo ?? "/app"));
  };

  const handleCreateApplication = async () => {
    if (!userId || submitting) return;
    if (schemaReadiness !== "ready") {
      setError(both((words) => words.systemUnavailable));
      return;
    }
    if (applicationFounderChecksUnavailable) {
      setError(both((words) => words.founderChecksBlocked));
      return;
    }
    if (!canCreateApplication) {
      setError(both((words) => memberStatusError || applicationsError || applicationFounderHistoryError
        ? words.statusUnknownNoResend
        : hasOpenApplication
          ? words.pendingExists
          : applicationPlanId === "founder" && hasFounderHistory
            ? words.founderUsed299(founderAlternative(words))
          : words.alreadyMember));
      return;
    }
    if (applicationPlanId === "founder" && !capacity) {
      setError(both((words) => words.founderSeatsUnknown));
      return;
    }
    if (applicationPlanId === "founder" && capacity?.isFull) {
      setError(both((words) => canConvertPendingFounderToTeacher
        ? words.founderFullChooseTeacher
        : words.founderFullTeacherCannot));
      return;
    }
    const planChangeConfirmation = planChangeConfirmWords(subscription, applicationPlanId, lang);
    if (planChangeConfirmation && !window.confirm(planChangeConfirmation)) return;
    setSubmitting(true);
    setError(null);
    trackEvent("checkout_start", { plan_id: applicationPlanId, source: "membership", billing_interval: applicationPlanId === "teacher" ? billingInterval : "year" });
    const result = await createMembershipApplication(supabase, applicationPlanId, applicationPlanId === "teacher" ? billingInterval : "year");
    setSubmitting(false);
    if (!result.application) {
      // Another tab may have created the one allowed pending application
      // while this tab was open. Re-read before showing an error so the UI
      // displays that original reference instead of inviting a duplicate.
      const [applicationResult, nextCapacity] = await Promise.all([
        fetchUpgradeRequestsResult(supabase, userId),
        applicationPlanId === "founder" ? fetchFounderCapacity(supabase) : Promise.resolve(capacity),
      ]);
      if (!applicationResult.error) setApplications(applicationResult.applications);
      setApplicationsError(applicationResult.error);
      if (applicationPlanId === "founder") setCapacity(nextCapacity);
      setError(applicationResult.error
        ? both((words) => words.latestUnknownNoResend)
        : applicationResult.applications.some((application) => application.status === "pending")
        ? null
        : /Founder first-year offer cannot be claimed twice/i.test(result.error ?? "")
          ? both((words) => words.founderUsed(founderAlternative(words)))
          : errorWords(result.error, (words) => words.applyFailed));
      return;
    }
    const application = result.application;
    setFocusStepHeading(true);
    setApplications((current) => [application, ...current.filter((item) => item.id !== application.id)]);
    setApplicationsError(false);
    if (applicationPlanId === "founder") setCapacity(await fetchFounderCapacity(supabase));
  };

  const handleConvertToTeacher = async () => {
    if (!latestApplication || latestApplication.status !== "pending" || latestApplication.planId !== "founder" || converting) return;
    if (applicationsError) {
      setError(both((words) => words.latestUnknownNoChange));
      return;
    }
    if (!canConvertPendingFounderToTeacher) {
      setError(both((words) => words.teacherCannotUnlock));
      return;
    }
    if (schemaReadiness !== "ready") {
      setError(both((words) => words.systemUnavailable));
      return;
    }
    if (!window.confirm(conversionConfirmWords(subscription, lang))) return;
    setConverting(true);
    setError(null);
    const result = await convertFounderApplicationToTeacher(supabase, latestApplication.id);
    if (result.error || !result.application) {
      const reason = errorWords(result.error, (words) => words.noApplicationReturned);
      setError(both((words, shown) => words.changeFailed(reason[shown])));
    } else if (userId) {
      const application = result.application;
      setSelectedPlanPreference("teacher");
      setApplications((current) => [application, ...current.filter((item) => item.id !== application.id)]);
    }
    setConverting(false);
  };

  const handleCopyReference = async (referenceCode: string) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(referenceCode);
      setCopied(referenceCode);
      window.setTimeout(() => setCopied((current) => current === referenceCode ? null : current), 2500);
    } catch {
      setError(both((words) => words.copyReferenceFailed));
    }
  };

  const goToStep = (step: WizardStep) => {
    setError(null);
    setRequestedStep(step);
    setFocusStepHeading(true);
  };

  useEffect(() => {
    if (!pendingRequestId) return;
    let cancelled = false;
    void fetchMyWebSlipStatus(supabase, pendingRequestId).then((status) => {
      if (!cancelled) setWebSlipStatus({ requestId: pendingRequestId, status: status ?? { attempts: 0, lastUploadedAt: null } });
    });
    return () => { cancelled = true; };
  }, [pendingRequestId, supabase]);

  // Release the local preview picture when it is replaced or the page closes.
  const previewUrl = webSlip.previewUrl;
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const handlePickSlip = (file: File) => {
    if (!pendingRequestId) return;
    trackEvent("slip_upload_select", { plan_id: pendingApplication?.planId ?? "" });
    setWebSlip({ requestId: pendingRequestId, file, previewUrl: URL.createObjectURL(file), phase: "selected", error: null });
  };
  const handleClearSlip = () => setWebSlip({ requestId: "", file: null, previewUrl: null, phase: "idle", error: null });
  const handleSubmitSlip = async () => {
    if (!pendingApplication || !userId || !webSlip.file || webSlip.phase === "sending") return;
    const requestId = pendingApplication.id;
    const file = webSlip.file;
    setWebSlip((current) => ({ ...current, phase: "sending", error: null }));
    try {
      const uploaded = await uploadMembershipSlip(supabase, { userId, requestId, file });
      trackEvent("slip_upload_success", { plan_id: pendingApplication.planId });
      setWebSlipStatus((current) => ({
        requestId,
        status: { attempts: (current?.requestId === requestId ? current.status.attempts : 0) + 1, lastUploadedAt: uploaded.uploadedAt },
      }));
      setWebSlip({ requestId, file: null, previewUrl: null, phase: "done", error: null });
      goToStep(4);
    } catch (failure) {
      const reason = classifySlipFailure(failure);
      trackEvent("slip_upload_error", { reason });
      setWebSlip((current) => ({ ...current, phase: "error", error: reason }));
      if (reason === "limit") void fetchMyWebSlipStatus(supabase, requestId).then((status) => {
        if (status) setWebSlipStatus({ requestId, status });
      });
    }
  };

  // "ส่งสลิปแล้ว": remember it for this reference in this browser (no database write).
  const handleSlipSent = () => {
    if (!pendingApplication) return;
    writeSlipSent(pendingApplication.referenceCode, true);
    setSlipMark({ referenceCode: pendingApplication.referenceCode, sent: true });
    goToStep(4);
  };

  const handleBackToSlip = () => {
    if (!pendingApplication) return;
    writeSlipSent(pendingApplication.referenceCode, false);
    setSlipMark({ referenceCode: pendingApplication.referenceCode, sent: false });
    goToStep(3);
  };

  // "สมัครใหม่" after a declined application: forget the "slip sent" mark so the page opens on step 1.
  const handleStartOver = () => {
    if (!latestApplication) return;
    writeSlipSent(latestApplication.referenceCode, false);
    setSlipMark({ referenceCode: latestApplication.referenceCode, sent: false });
    setFocusStepHeading(true);
  };

  // Payment is sent by LINE, so opening it is the step this site can see; whether
  // the slip was sent is only known to staff. With no LINE OA ID configured the
  // message cannot be pre-filled, so it is copied first and the member pastes it.
  const handleOpenLine = () => {
    if (!pendingApplication || !slipAction) return;
    setError(null);
    setSlipFallback(false);
    trackEvent("payment_submit", { plan_id: pendingApplication.planId, stage: "line_opened" });
    trackEvent("slip_line_fallback", { plan_id: pendingApplication.planId });
    if (!slipAction.copyFirst) {
      setSlipFeedback(both((words) => words.lineOpenedWithMessage));
      return;
    }
    const failed = () => {
      setSlipFeedback(both((words) => words.copyMessageFailed));
      setSlipFallback(true);
    };
    setSlipFeedback(both((words) => words.openingLine));
    try {
      const write = navigator.clipboard?.writeText(slipMessage);
      if (!write) {
        failed();
        return;
      }
      void write.then(() => setSlipFeedback(both((words) => words.messageCopied)), failed);
    } catch {
      failed();
    }
  };

  const pendingBlockedBox = pendingPaymentBlocked && latestApplication ? (

        <div role="alert" className="kru-membership-conversion">
          <strong>
            {memberStatusError
              ? t.blocked.memberStatus
              : applicationsError
              ? t.blocked.applications
              : pendingFounderChecksUnavailable
              ? t.blocked.founderChecks
              : pendingResourceEligibilityUnknown
              ? t.blocked.resourceChecking
              : pendingPlanMismatch
                ? t.blocked.planMismatch(membershipApplicationPlanLabel(latestApplication.planId))
                : noSelectablePlanForResource
                  ? t.blocked.noSellablePlan
                : hasFounderHistory
                  ? t.blocked.founderUsed
                  : t.blocked.founderFull}
          </strong>
          {memberStatusError ? (
            <>
              <p>{t.blocked.memberStatusText}</p>
              <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retryCheck}</Button>
            </>
          ) : applicationsError ? (
            <>
              <p>{t.blocked.applicationsText}</p>
              <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retryCheck}</Button>
            </>
          ) : pendingFounderChecksUnavailable ? (
            <>
              <p>{t.blocked.founderChecksText}</p>
              {teacherRequestedForPendingFounder && (
                <Button size="lg" block loading={converting} onClick={() => void handleConvertToTeacher()}>
                  {t.blocked.convertToTeacher}
                </Button>
              )}
              {!teacherRequestedForPendingFounder && (
                <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retryCheck}</Button>
              )}
            </>
          ) : pendingResourceEligibilityUnknown ? (
            <p>{t.blocked.resourceCheckingText}</p>
          ) : noSelectablePlanForResource ? (
            <p>{t.blocked.noSellablePlanText}</p>
          ) : latestApplication.planId === "founder" && canConvertPendingFounderToTeacher ? (
            <>
              <p>{t.blocked.founderConvertText}</p>
              <Button size="lg" block loading={converting} onClick={() => void handleConvertToTeacher()}>
                {t.blocked.convertToTeacher}
              </Button>
            </>
          ) : pendingPlanMismatch ? (
            <p>{t.blocked.planMismatchText}</p>
          ) : (
            <p>{t.blocked.founderOnlyText}</p>
          )}
        </div>
  ) : null;

  const planCards: PlanCardView[] = (["founder", "teacher"] as const)
    .filter((id) => (plans.length === 0 || plans.some((plan) => plan.id === id))
      && (!returnResourceId || !returnResourceLoaded || returnResourcePlanIds.includes(id)))
    .map((id) => {
      const copy = planCardCopy(id, lang);
      const founderChecksDeferred = id === "founder" && !shouldLoadFounderChecks;
      const founderUnavailable = id === "founder" && (
        founderChecksBlockPlanSelection(id, founderChecksUnavailable, founderChecksDeferred)
        || ((capacity?.isFull === true || founderOfferUnavailable)
          && !hasOpenApplication
          && currentPlanId !== "founder")
      );
      const checking = schemaReadiness !== "ready" || memberStatusError || applicationsError || (id === "founder" && founderChecksUnavailable);
      const unavailable = schemaReadiness !== "ready" || memberStatusError || applicationsError || founderUnavailable;
      return {
        id,
        title: copy.title,
        price: copy.price,
        priceNote: copy.priceNote,
        badge: id === "founder" && !unavailable && capacity && !capacity.isFull ? founderSeatsBadge(capacity, lang) : null,
        unavailableLabel: unavailable ? (checking ? planCheckWords(checksLoading, lang) : hasFounderHistory ? t.firstYearUsed : t.full) : null,
        selected: selectedPlanId === id,
      };
    });
  // Founder is the only plan that can unlock this media but it cannot be bought: say why instead of a button.
  const founderOnlyBlocked = selectedPlanId === "founder" && (capacity?.isFull === true || hasFounderHistory);
  const planNotices = (
    <>
      {checksLoading && schemaReadiness !== "unavailable" && (
        <p role="status" className="kru-membership-alert">{t.checkingAccount}</p>
      )}
      {failedChecks.length > 0 && schemaReadiness === "ready" && (
        <div role="alert" className="kru-membership-alert kru-membership-alert--warning" style={{ display: "grid", gap: "var(--sp-3)" }}>
          <strong>{failedChecksWords(failedChecks, lang)}</strong>
          <span>
            {onlyFounderChecksFailed(failedChecks)
              ? t.onlyFounderFailed
              : t.connectionFailed}
          </span>
          <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retry}</Button>
        </div>
      )}
      {bodyMode === "create" && founderOnlyBlocked && (
        <p className="kru-membership-alert kru-membership-alert--warning">
          {hasFounderHistory
            ? t.founderOnceOnly(founderAlternative(t))
            : canConvertPendingFounderToTeacher
              ? t.founderFullNew
              : t.founderFullNoTeacher}
        </p>
      )}
    </>
  );

  return (
    <div className="kru-membership-page">
      <header className="kru-membership-header">
        <Link href={inLang("/")} className="kru-membership-brand" aria-label={t.homeAria}>
          <Mascot size={36} />
          <strong>KruAorry</strong>
        </Link>
        <nav aria-label={t.menu}>
          {/* ไทย | English (เว็บ 2 ภาษา): translates this page where it is; the wizard keeps its place. */}
          <LangSwitch label={t.language} shortOnPhones inPlace />
          <Link href={inLang("/")} className="kru-btn kru-btn--ghost"><Home size={17} aria-hidden="true" />{t.home}</Link>
          <Link href={inLang(returnTo)} className="kru-btn kru-btn--ghost"><ArrowLeft size={17} aria-hidden="true" />{t.backToResources}</Link>
          {authLoaded && userId ? (
            <Link href={inLang("/app")} className="kru-btn kru-btn--soft">{t.memberArea}</Link>
          ) : noSelectablePlanForResource ? (
            <Link href={signInHref} className="kru-btn kru-btn--soft">{t.signInToCheck}</Link>
          ) : (
            <Link href={signupHref} className="kru-btn kru-btn--soft">{t.signInOrUp}</Link>
          )}
        </nav>
      </header>

      <main>
        {/* The intro's words are Thai; the in-place English view leaves it out. */}
        {intro && !en && <MembershipIntro pricing={intro.pricing} />}
        {showStepper && <MembershipStepper current={stepperCurrent} lang={lang} />}
        <section className="kru-card kru-membership-wizard" aria-busy={bodyMode === "pending" && !slipMarkReady}>
          {userId && memberStatusLoaded && !trialNudge && subscription?.source === "trial" && subscription.currentPeriodEnd && !isMembershipExpired(subscription) && (
            <p role="status" className="kru-membership-alert">
              {t.trialActive(membershipDate(subscription.currentPeriodEnd, lang))}
            </p>
          )}
          {userId && memberStatusLoaded && trialNudge && (
            <div role="status" className="kru-membership-alert kru-trial-nudge" style={{ display: "grid", gap: "var(--sp-3)" }}>
              <strong>{trialNudgeWords(trialNudge, lang).title}</strong>
              <span>{trialNudgeWords(trialNudge, lang).body}</span>
              {bodyMode === "create" && (
                <div>
                  <button type="button" className="kru-btn kru-btn--primary" onClick={handleTrialNudge}>
                    {trialNudgeWords(trialNudge, lang).button}
                  </button>
                </div>
              )}
            </div>
          )}
          {/* Members on (or just after) the free trial: invite them to add the LINE OA. */}
          {userId && memberStatusLoaded && bodyMode !== "pending" && bodyMode !== "approved" && subscription?.source === "trial"
            && subscription.status === "active" && <LineAddFriendCard lang={lang} />}
          {userId && memberStatusLoaded && bodyMode !== "approved" && (hasCurrentMembership || membershipNeedsRenewal) && (
            <section className="kru-membership-current" aria-live="polite">
              <div>
                <Badge tone={membershipNeedsRenewal ? "warning" : "success"}>
                  {membershipNeedsRenewal ? t.needsRenewal : t.active}
                </Badge>
                <strong>{t.currentPlan(currentMembershipPlanName, subscription?.source === "trial")}</strong>
                {subscription?.currentPeriodEnd && (
                  <span>{t.periodEnds(membershipDate(subscription.currentPeriodEnd, lang))}</span>
                )}
              </div>
              <div className="kru-membership-current__actions">
                {hasUnlockedMembership && (
                  <Link className="kru-btn kru-btn--primary" href={inLang(returnTo)}>{returnActionLabel}</Link>
                )}
                {membershipNeedsRenewal && !noSelectablePlanForResource && schemaReadiness === "ready" && !applicationsError && !founderChecksBlockPlan(membershipStatusPlanId, founderChecksUnavailable) && (
                  <a className="kru-btn kru-btn--soft" href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    <MessageCircle size={17} aria-hidden="true" />{t.askRenewal}
                  </a>
                )}
              </div>
            </section>
          )}

          {bodyMode === "approved" ? (
            <ApprovedPanel
              planName={currentMembershipPlanName}
              celebrate={sawPendingApplication}
              periodEnd={subscription?.currentPeriodEnd ?? null}
              href={inLang(returnTo)}
              actionLabel={returnActionLabel}
              lang={lang}
            />
          ) : bodyMode === "rejected" ? (
            <RejectedPanel onStartOver={handleStartOver} focusHeading={focusStepHeading} lang={lang} />
          ) : bodyMode === "pending" && latestApplication && !slipMarkReady ? (
            <p role="status" className="kru-membership-alert">{t.checkingApplication}</p>
          ) : bodyMode === "pending" && latestApplication && wizardStep === 1 ? (
            <PendingSummary
              planLabel={membershipApplicationPlanLabel(latestApplication.planId)}
              amountThb={latestApplication.quotedAmountThb}
              onContinue={pendingPaymentBlocked ? null : () => goToStep(2)}
              extra={pendingBlockedBox}
              focusHeading={focusStepHeading}
              lang={lang}
            />
          ) : bodyMode === "pending" && latestApplication && wizardStep === 2 ? (
            <TransferStep
              application={latestApplication}
              referenceCopied={copied === latestApplication.referenceCode}
              legacyReportedAt={latestApplication.lineSlipReceivedAt ? null : latestApplication.paymentReportedAt}
              onCopyReference={(referenceCode) => void handleCopyReference(referenceCode)}
              onBack={() => goToStep(1)}
              onNext={() => goToStep(3)}
              onAlreadySent={handleSlipSent}
              focusHeading={focusStepHeading}
              lang={lang}
            />
          ) : bodyMode === "pending" && latestApplication && wizardStep === 3 ? (
            <SlipStep
              href={slipAction?.href ?? ""}
              copyFirst={slipAction?.copyFirst ?? false}
              feedback={slipFeedback?.[lang] ?? null}
              fallbackMessage={slipFallback ? slipMessage : null}
              onOpenLine={handleOpenLine}
              onSent={handleSlipSent}
              onBack={() => goToStep(2)}
              focusHeading={focusStepHeading}
              lang={lang}
              web={{
                phase: webSlip.requestId === latestApplication.id ? webSlip.phase : "idle",
                previewUrl: webSlip.requestId === latestApplication.id ? webSlip.previewUrl : null,
                error: webSlip.requestId === latestApplication.id ? webSlip.error : (webSlipAttempts >= 3 ? "limit" : null),
                onPick: handlePickSlip,
                onSubmit: () => void handleSubmitSlip(),
                onClear: handleClearSlip,
              }}
            />
          ) : bodyMode === "pending" && latestApplication && wizardStep === 4 ? (
            <WaitingStep
              referenceCode={latestApplication.referenceCode}
              referenceCopied={copied === latestApplication.referenceCode}
              slipReceivedAt={latestApplication.lineSlipReceivedAt}
              webSlipAt={webSlipAt}
              legacyReportedAt={latestApplication.lineSlipReceivedAt ? null : latestApplication.paymentReportedAt}
              onCopyReference={(referenceCode) => void handleCopyReference(referenceCode)}
              onBackToSlip={handleBackToSlip}
              focusHeading={focusStepHeading}
              lang={lang}
            />
          ) : bodyMode === "signedOut" || bodyMode === "create" ? (
            <PlanStep
              cards={planCards}
              benefits={planBenefits(selectedPlanId, lang)}
              billing={selectedPlanId === "teacher" ? {
                value: billingInterval,
                options: billingOptions(lang),
                onChange: setBillingInterval,
              } : null}
              cta={bodyMode === "signedOut"
                ? { kind: "link", href: wizardSignInHref, label: t.signInToContinue }
                : founderOnlyBlocked
                  ? null
                  : { kind: "button", label: t.applyThisPlan, loading: submitting, disabled: false, onClick: () => void handleCreateApplication() }}
              trial={bodyMode === "signedOut"
                ? { label: null, hint: trialWords(lang).signedOutHint }
                : userId && trialStatus === "eligible"
                  ? { label: trialWords(lang).button, hint: trialWords(lang).hint, loading: startingTrial, onClick: () => void handleStartTrial() }
                  : trialUnavailable(trialStatus, lang)
                    ? { label: null, hint: trialUnavailable(trialStatus, lang) as string }
                    : null}
              notices={planNotices}
              onSelect={selectPlan}
              focusHeading={focusStepHeading}
              lang={lang}
            />
          ) : (
            <div className="kru-membership-action-block">
              {bodyMode === "unconfigured" ? (
                <p role="status" className="kru-membership-alert kru-membership-alert--warning">{t.notReady}</p>
              ) : bodyMode === "checking" ? (
                <p role="status" className="kru-membership-alert">{t.checkingSystem}</p>
              ) : bodyMode === "unavailable" ? (
                <>
                  <p role="alert" className="kru-membership-alert kru-membership-alert--warning">{t.systemUnavailable}</p>
                  <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retryCheck}</Button>
                </>
              ) : bodyMode === "authLoading" ? (
                <p role="status" className="kru-membership-alert">{t.checkingMember}</p>
              ) : bodyMode === "legacySignIn" ? (
                <>
                  <p>{t.legacySignInText}</p>
                  <Link href={signInHref} className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block">{t.legacySignIn}</Link>
                </>
              ) : bodyMode === "legacyNote" ? (
                <p role="status" className="kru-membership-alert kru-membership-alert--warning">
                  {t.legacyNote}
                </p>
              ) : bodyMode === "updating" ? (
                <p role="status" className="kru-membership-alert">{t.updating(currentMembershipPlanName)}</p>
              ) : (
                <>
                  <p role="alert" className="kru-membership-alert kru-membership-alert--warning">
                    {applicationFounderHistoryError || applicationFounderChecksUnavailable
                      ? t.founderBlockedAll
                      : t.statusBlockedAll}
                  </p>
                  <Button type="button" variant="secondary" onClick={() => void handleRetrySchemaReadiness()}>{t.retryCheck}</Button>
                </>
              )}
            </div>
          )}

          {error && <p role="alert" className="kru-membership-alert kru-membership-alert--danger">{error[lang]}</p>}
        </section>

        {userId ? <ApplicationHistory applications={applications} lang={lang} /> : null}
      </main>

      <footer>
        <span>{t.footer}</span>
        <span><Link href={inLang("/terms")}>{t.terms}</Link> · <Link href={inLang("/privacy")}>{t.privacy}</Link></span>
        <SocialLinks lang={lang} />
      </footer>

      <style jsx>{`
        .kru-membership-page { min-height: 100vh; background: var(--surface-page); }
        .kru-membership-header { position: sticky; top: 0; z-index: 20; min-height: 68px; padding: var(--sp-4) max(var(--sp-5), env(safe-area-inset-right)) var(--sp-4) max(var(--sp-5), env(safe-area-inset-left)); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); border-bottom: 1px solid var(--border-subtle); background: rgba(255,255,255,.94); backdrop-filter: blur(14px); }
        .kru-membership-brand { min-width: 0; display: inline-flex; align-items: center; gap: 10px; color: var(--text-strong); text-decoration: none; font-family: var(--font-display); font-size: var(--fs-18); }
        .kru-membership-header nav { display: flex; align-items: center; gap: var(--sp-2); }
        main { width: min(100%, var(--container-max)); margin: 0 auto; padding: var(--sp-8) var(--sp-5) var(--sp-13); }
        .kru-membership-current { padding: var(--sp-5); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); flex-wrap: wrap; border: 1px solid var(--border-brand); border-radius: var(--r-card); background: var(--surface-brand-wash); }
        .kru-membership-current > div:first-child { min-width: 0; display: grid; gap: var(--sp-2); }
        .kru-membership-current strong { color: var(--text-strong); font-size: var(--fs-18); }
        .kru-membership-current span { color: var(--text-muted); font-size: var(--fs-13); }
        .kru-membership-current__actions { display: flex; align-items: center; gap: var(--sp-3); flex-wrap: wrap; }
        .kru-membership-wizard { margin-top: var(--sp-5); padding: clamp(16px, 4vw, 32px); display: grid; gap: var(--sp-5); min-width: 0; max-width: 640px; margin-inline: auto; }
        .kru-membership-action-block { display: grid; gap: var(--sp-4); }
        .kru-membership-action-block :global(a.kru-btn:hover) { color: var(--white); text-decoration: none; }
        .kru-membership-alert { padding: var(--sp-4); border-radius: var(--r-md); background: var(--status-info-bg); color: var(--status-info-fg); overflow-wrap: anywhere; }
        .kru-membership-alert--warning { background: var(--status-warning-bg); color: var(--status-warning-fg); }
        .kru-membership-alert--danger { background: var(--status-danger-bg); color: var(--status-danger-fg); }
        .kru-membership-conversion { padding: var(--sp-5); display: grid; gap: var(--sp-3); border: 1px solid color-mix(in srgb, var(--status-danger-fg) 28%, transparent); border-radius: var(--r-card); background: var(--status-danger-bg); color: var(--status-danger-fg); }
        .kru-membership-conversion p { line-height: var(--lh-loose); }
        footer { padding: var(--sp-7) var(--sp-5) calc(var(--sp-7) + env(safe-area-inset-bottom)); display: flex; justify-content: center; gap: var(--sp-5); flex-wrap: wrap; border-top: 1px solid var(--border-subtle); color: var(--text-muted); font-size: var(--fs-13); text-align: center; }
        footer :global(a) { min-height: var(--tap-min); padding: 0 var(--sp-2); display: inline-flex; align-items: center; }
        @media (max-width: 620px) {
          .kru-membership-header { align-items: flex-start; }
          .kru-membership-brand strong, .kru-membership-header nav > :global(.kru-btn--ghost) { display: none; }
          .kru-membership-header nav > :global(.kru-btn) { white-space: normal; text-align: center; }
          main { padding: var(--sp-3) var(--sp-4) var(--sp-8); }
          .kru-membership-wizard { margin-top: var(--sp-3); }
          .kru-membership-current, .kru-membership-current__actions, .kru-membership-current__actions :global(.kru-btn) { width: 100%; }
          .kru-membership-current__actions :global(.kru-btn) { justify-content: center; }
        }
      `}</style>
    </div>
  );
}
