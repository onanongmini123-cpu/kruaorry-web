import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The membership page's words live in membershipText.ts (Thai and English, one wizard).
const membershipText = readFileSync(new URL("../../lib/membershipText.ts", import.meta.url), "utf8");
const membership = readFileSync(new URL("../../app/membership/page.tsx", import.meta.url), "utf8") + membershipText;
const wizardSteps = readFileSync(new URL("../../app/membership/WizardSteps.tsx", import.meta.url), "utf8") + membershipText;
const membershipCopy = readFileSync(new URL("../../lib/membershipCopy.ts", import.meta.url), "utf8");
const bodyMode = readFileSync(new URL("../../lib/membershipBodyMode.ts", import.meta.url), "utf8");
const planCopy = readFileSync(new URL("../../lib/membershipPlanCopy.ts", import.meta.url), "utf8");
const payment = readFileSync(new URL("../../app/payment/page.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../../app/landing/LandingExperience.tsx", import.meta.url), "utf8");
const pricing = readFileSync(new URL("../../app/landing/PricingSection.tsx", import.meta.url), "utf8");
const memberApp = readFileSync(new URL("../../app/app/MemberArea.tsx", import.meta.url), "utf8")
  + readFileSync(new URL("../../lib/memberAreaText.ts", import.meta.url), "utf8");
const admin = readFileSync(new URL("../../app/admin/page.tsx", import.meta.url), "utf8");
const terms = readFileSync(new URL("../../app/terms/page.tsx", import.meta.url), "utf8");
const privacy = readFileSync(new URL("../../app/privacy/page.tsx", import.meta.url), "utf8");

describe("canonical manual membership flow", () => {
  it("states the exact price, capacity and allocation rules", () => {
    expect(planCopy).toContain('"299 บาท ปีแรก"');
    expect(planCopy).toContain('"(ปีต่อไป 599)"');
    expect(planCopy).toContain('"699 บาท/ปี"');
    expect(planCopy).toContain('"หรือ 79 บาท/เดือน"');
    expect(planCopy).toContain("สิทธิ์เริ่มใช้ได้หลังครูอรรี่ตรวจยอดเงินแล้ว");
    // The remaining Founder places are public only as the badge on the Founder card; the used count never is.
    expect(membership).toContain("founderSeatsBadge(capacity, lang)");
    expect(membership).not.toContain("capacity.used");
    expect(membership).not.toContain("capacity.remaining");
  });

  it("waits for a created pending application before exposing LINE and preserves a stable reference", () => {
    expect(membership).toContain("pendingMembershipApplication(applications)");
    expect(membership).toContain("const hasOpenApplication = pendingApplication !== null");
    expect(membership).toContain("await createMembershipApplication");
    expect(membership).toContain("latestApplication?.status === \"pending\"");
    expect(membership).toContain("referenceCode");
    expect(membership).toContain("LINE_OA_URL");
    expect(membership).toContain("navigator.clipboard.writeText");
    expect(membership).toContain("onOpenLine={handleOpenLine}");
    expect(membership).toContain("คัดลอกข้อความแล้ว วางในแชตได้เลย");
    expect(membership).toContain("lineSlipAction(process.env.NEXT_PUBLIC_LINE_OA_ID");
    expect(membership).toContain("fetchUpgradeRequestsResult(supabase, userId)");
    expect(membership).toContain('applicationResult.applications.some((application) => application.status === "pending")');
  });

  it("keeps member payment status read-only and safely converts a full pending Founder application", () => {
    expect(membership).toContain("paymentReportedAt");
    expect(membership).toContain("lineSlipReceivedAt");
    expect(wizardSteps).toContain("ทีมงานบันทึกสลิปจาก LINE");
    expect(wizardSteps).toContain("ระบบมีสถานะแจ้งชำระเดิม");
    expect(wizardSteps).toContain("slipPrivacy");
    expect(membership).not.toContain("reportMembershipPayment");
    expect(membership).not.toContain("ฉันส่งเลขอ้างอิงและหลักฐานแล้ว");
    expect(membership).toContain("pendingFounderUnavailable");
    expect(membership).toContain("convertFounderApplicationToTeacher");
    expect(membership).toContain("ยืนยันเปลี่ยนเป็น Teacher Pro 699 บาท/ปี");
  });

  it("lets membership card content shrink without overflowing narrow screens", () => {
    expect(membership).toMatch(/\.kru-membership-wizard \{[^}]*min-width: 0;/);
  });

  it("fails closed globally for schema drift and only applies Founder facts to Founder flows", () => {
    expect(membership).toContain('if (applicationPlanId === "founder" && !capacity)');
    expect(membership).toContain('const founderChecksUnavailable = schemaReadiness !== "ready"');
    expect(membership).toContain('const selectedFounderChecksUnavailable = founderChecksBlockPlan(selectedPlanId, founderChecksUnavailable)');
    expect(membership).toContain('const shouldLoadFounderChecks = founderChecksRequiredForPlanSelection(selectedPlanPreference)');
    // The seat count is read for the Founder card badge even while Teacher Pro is selected; it never blocks Teacher Pro.
    expect(membership).toContain('fetchFounderCapacity(supabase),');
    expect(membership).toContain('user && shouldLoadFounderChecks');
    expect(membership).toContain('const founderChecksDeferred = id === "founder" && !shouldLoadFounderChecks');
    expect(membership).toContain('founderChecksBlockPlanSelection(planId, founderChecksUnavailable, founderChecksDeferred)');
    expect(membership).toContain('const applicationFounderChecksUnavailable = founderChecksBlockPlan(applicationPlanId, founderChecksUnavailable)');
    expect(membership).toContain('const pendingFounderChecksUnavailable = founderChecksBlockPlan(latestApplication?.planId, founderChecksUnavailable)');
    expect(membership).toContain('const teacherRequestedForPendingFounder = selectedPlanId === "teacher"');
    expect(membership).toContain('&& schemaReadiness === "ready"');
    expect(membership).toContain('if (schemaReadiness !== "ready")');
    expect(membership).toContain('const pendingPaymentBlocked = memberStatusError');
    expect(membership).toContain('|| applicationsError');
    expect(membership).toContain('|| pendingFounderChecksUnavailable');
    expect(membership).toContain('!founderChecksBlockPlan(membershipStatusPlanId, founderChecksUnavailable)');
    // Founder facts (places left) belong to the Founder card only.
    expect(membership).toContain('badge: id === "founder" && !unavailable && capacity && !capacity.isFull ? founderSeatsBadge(capacity, lang) : null');

    expect(membership).not.toContain("const handleReportPayment");

    const conversionHandler = membership.slice(
      membership.indexOf("const handleConvertToTeacher"),
      membership.indexOf("const handleCopyReference"),
    );
    expect(conversionHandler).toContain('if (schemaReadiness !== "ready")');
    expect(conversionHandler).not.toContain("if (founderChecksUnavailable)");
    expect(conversionHandler).not.toContain("fetchFounderCapacity");
  });

  it("never exposes stale pending-payment actions when the application refresh fails", () => {
    expect(membership).toContain('const pendingPaymentBlocked = memberStatusError');
    expect(membership).toContain('setMemberStatusError(entitlementResult.error || subscriptionResult.error)');
    expect(membership).toContain('if (applicationsError) {');
    expect(membership).toContain("ยังตรวจสอบใบสมัครล่าสุดไม่ได้");
    expect(membership).toContain("เพื่อไม่ให้ใช้รายการเก่าที่อาจมีสถานะเปลี่ยนไปแล้ว");
    expect(membership).toContain("errorWords(result.error");
    expect(membership).toContain("const th = membershipDisplayError(error, pick(TH));");
  });

  it("gates every new membership path behind the old-schema readiness marker", () => {
    expect(membership).toContain("fetchMembershipSchemaReadiness");
    expect(bodyMode).toContain('schemaReadiness === "unavailable"');
    expect(membership).toContain("MEMBERSHIP_SCHEMA_UNAVAILABLE_MESSAGE");
    expect(membership).toContain("ลองตรวจสอบอีกครั้ง");
    expect(membership).toContain('if (schemaReadiness !== "ready")');
    expect(bodyMode).toContain('schemaReadiness === "unavailable"');
    expect(membership).toContain('bodyMode === "unavailable"');
    expect(readFileSync(new URL("../../lib/membershipSchemaReadiness.ts", import.meta.url), "utf8")).toContain("ระบบสมัครสมาชิกกำลังปรับปรุงชั่วคราว");
  });

  it("shows maintenance instead of stale Founder capacity on public and member package cards", () => {
    for (const page of [landing, memberApp]) {
      expect(page).toContain("fetchMembershipSchemaReadiness");
      expect(page).toContain('membershipSchemaReadiness === "unavailable"');
    }
    // The public pricing section carries the maintenance notice itself.
    expect(landing).toContain('membershipUnavailable={membershipSchemaReadiness === "unavailable"}');
    expect(pricing).toContain("ระบบสมัครสมาชิกกำลังปรับปรุงชั่วคราว");
    expect(memberApp).toContain("ระบบสมัครสมาชิกกำลังปรับปรุงชั่วคราว");
  });

  it("labels owner test cleanup without presenting it as a rejected customer application", () => {
    expect(membershipCopy).toContain('"owner_test_cleanup"');
    expect(membershipCopy).toContain('"ยกเลิกรายการทดสอบ"');
    expect(membershipCopy).toContain("ไม่มีการให้สิทธิ์หรือใช้โควตา Founder");
    expect(wizardSteps).toContain("resolvedStatusCopy(application)");
    expect(wizardSteps).toContain("ApplicationHistory");
  });

  it("loads the live plan catalog and renders its benefits", () => {
    expect(membership).toContain("fetchPlans");
    // The plan cards show three short, fixed benefit lines per plan (Founder adds its badge).
    expect(membership).toContain("planBenefits(selectedPlanId, lang)");
    expect(membership).toContain("if (lang !== \"en\") return planBenefitLines(planId);");
  });

  it("keeps membership public, sends auth back safely, and redirects the old payment route", () => {
    expect(membership).toContain("membershipReturnTarget");
    expect(membership).toContain("new URLSearchParams({ returnTo })");
    expect(membership).toContain("const signupHref = inLang(FREE_SIGNUP_HREF);");
    expect(membership.match(/href=\{signupHref\}/g)).toHaveLength(1); // the header link; the step 1 button goes to sign-in and comes back
    expect(membership).toContain("const wizardSignInHref");
    expect(payment).toContain('redirect("/membership")');
    expect(payment).not.toContain("#");
  });

  it("separates free signup from intentional paid-upgrade CTAs", () => {
    // Every Pro button on the public page goes through the one upgrade helper.
    expect(pricing).toContain('proUpgradeHref({ planId: "teacher" })');
    expect(pricing).toContain('proUpgradeHref({ planId: "founder" })');
    expect(pricing).not.toContain("LINE_OA_URL");
    expect(pricing).not.toContain('href="/membership');
    expect(landing).toContain("initialPublicAuthState(isSupabaseConfigured)");
    expect(landing).toContain("observePublicAuthState(createClient().auth, setPublicAuthState)");
    expect(landing.match(/freeAccountAction\.href/g)).toHaveLength(3); // hero, free showcase, pricing
    expect(landing).not.toContain('href="/membership"');
    expect(memberApp).toContain('proUpgradeHref({ planId: plan.id === "founder" && founderCapacity?.isFull ? "teacher" : (plan.id as UpgradePlanId) })');
    expect(landing).not.toContain("LINE_OA_URL");
    expect(memberApp).not.toContain("submitUpgradeRequest");
    expect(memberApp).not.toContain("onClick={() => void handleRequestUpgrade");
    expect(memberApp).toContain("membershipUpgradeHref(r, `/app?resource=${r.id}`)");
  });

  it("preserves founder and teacher selection in membership URLs", () => {
    expect(membership).toContain('useSearchParams()');
    expect(membership).toContain("requestedMembershipPlan(requestedPlan)");
    expect(membership).toContain('nextUrl.searchParams.set("plan", planId)');
    expect(membership).toContain('searchParams.getAll("returnTo")');
  });

  it("refreshes live membership access and returns an approved member to the validated resource", () => {
    expect(membership).toContain("fetchMemberSubscription");
    expect(membership.match(/fetchEntitlementsResult\(supabase\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(membership).toContain("membershipAutoReturnDestination");
    expect(membership).toContain("router.replace(hrefInLang(destination, lang))");
    expect(membership).toContain("กลับไปเปิดสื่อ");
    expect(membership).toContain("ไปที่คลังสื่อ");
    expect(memberApp).toContain("fetchEntitlementsResult(supabase)");
    expect(memberApp).toContain("completeMemberEntitlementsRefresh(current, entitlementResult)");
    expect(membership).toContain("fetchMembershipReturnResource");
    expect(membership).toContain("returnResourcePlanIds");
    expect(membership).toContain("membershipPlanUnlocksResource");
    expect(membership).toContain("membershipReturnResourceState(returnResourceId, returnResourceRead)");
    expect(membership).toContain("pendingPlanMismatch");
    expect(membership).toContain("pendingPaymentBlocked");
    // A blocked application can never reach the transfer or LINE steps: it stays on step 1 with the reason.
    expect(membership).toContain("paymentBlocked: pendingPaymentBlocked");
    expect(membership).toContain("ระบบปิดปุ่ม LINE");
  });

  it("does not sell an unrelated plan for Plus-only or Lifetime-only resources", () => {
    expect(membership).toContain("noSelectablePlanForResource");
    expect(membership).toContain("membershipResourceHasSelectablePlan(returnResourcePlanIds)");
    expect(membership).toContain("&& !noSelectablePlanForResource");
    const legacyGuestBranch = bodyMode.indexOf("!i.signedIn && i.noSelectablePlanForResource");
    const genericGuestBranch = bodyMode.indexOf('if (!i.signedIn) return "signedOut"');
    expect(legacyGuestBranch).toBeGreaterThan(-1);
    expect(genericGuestBranch).toBeGreaterThan(legacyGuestBranch);
    expect(membership).toContain("เข้าสู่ระบบเพื่อตรวจสอบสิทธิ์เดิม");
    expect(membership).toContain("const legacyReturnQuery = new URLSearchParams({ returnTo })");
    expect(membership).toContain('const signInHref = `${en ? "/en/login" : "/login"}?next=');
    expect(membership).toContain("เข้าสู่ระบบตรวจสอบสิทธิ์");
    expect(membership).toContain('href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"');
    expect(membership).toContain("เข้าสู่ระบบด้วยบัญชีสมาชิกเดิม");
    expect(membership).toContain('bodyMode === "legacySignIn"');
    expect(membership).toContain('bodyMode === "legacyNote"');
    expect(membership).toContain("membershipApplicationPlanLabel(latestApplication.planId)");

    // The legacy messages never offer LINE or a payment step.
    const legacySignIn = membership.indexOf('bodyMode === "legacySignIn" ? (');
    const legacyNote = membership.indexOf('bodyMode === "legacyNote" ? (');
    expect(legacySignIn).toBeGreaterThan(-1);
    expect(legacyNote).toBeGreaterThan(legacySignIn);
    expect(membership.slice(legacySignIn, legacyNote)).not.toContain("LINE_OA_URL");
    const updating = membership.indexOf('bodyMode === "updating" ? (', legacyNote);
    expect(updating).toBeGreaterThan(legacyNote);
    expect(membership.slice(legacyNote, updating)).not.toContain("LINE_OA_URL");

    // The order of the checks is the same as before the wizard: signed-in unlocked member, then a
    // pending application, then the Plus/Lifetime-only message, then an active plan that is settling.
    const approved = bodyMode.indexOf('return "approved"');
    const pending = bodyMode.indexOf('return "pending"');
    const legacyNoteMode = bodyMode.indexOf('return "legacyNote"');
    const updatingMode = bodyMode.indexOf('return "updating"');
    const errorsMode = bodyMode.indexOf('return "errors"');
    expect(approved).toBeGreaterThan(-1);
    expect(pending).toBeGreaterThan(approved);
    expect(legacyNoteMode).toBeGreaterThan(pending);
    expect(updatingMode).toBeGreaterThan(legacyNoteMode);
    expect(errorsMode).toBeGreaterThan(updatingMode);
  });

  it("fails closed on repeat Founder eligibility and warns before irreversible plan changes", () => {
    expect(membership).toContain("fetchMyFounderHistory");
    expect(membership).toContain("founderOfferUnavailable");
    expect(membership).toContain("membershipPlanChangeConfirmation");
    expect(membership).toContain("founderApplicationConversionConfirmation");
    expect(membership).toContain("สิทธิ์ Founder 299 บาทใช้ได้เฉพาะปีแรกและครั้งแรกเท่านั้น");
    expect(membership).toContain("สื่อที่ต้องการรองรับเฉพาะ Founder");
  });

  it("keeps approved applications as history while only pending work blocks another submission", () => {
    expect(membership).toContain("pendingMembershipApplication(applications)");
    expect(membership).toContain("<ApplicationHistory applications={applications} lang={lang} />");
    expect(membership).not.toContain('latestApplication?.status === "pending" || latestApplication?.status === "approved"');
    expect(membership).toContain("สิทธิ์สมาชิกที่ใช้งานอยู่แล้ว");
  });

  it("uses explicit payment confirmation and records the audit fields in admin", () => {
    for (const field of ["reference_code", "quoted_amount_thb", "payment_reported_at", "line_slip_received_at", "line_slip_received_by", "payment_paid_at", "payment_confirmed_at", "payment_confirmed_by", "payment_confirmed_amount_thb", "payment_reference"]) {
      expect(admin).toContain(field);
    }
    expect(admin).toContain("confirmMembershipPayment");
    expect(admin).toContain("confirmSubscriptionRenewal");
    expect(admin).toContain("ยืนยันรับเงินจริง");
    expect(admin).not.toContain('rpc("approve_upgrade_request"');
    expect(admin).not.toContain('rpc("renew_subscription"');
  });

  it("documents the first-year offer and accurately says slips are kept privately and deleted after 30 days", () => {
    expect(terms).toContain("ราคา 299 บาทใช้สำหรับปีแรก");
    expect(terms).toContain("การต่ออายุปีถัดไปมีราคา 599 บาท/ปี");
    expect(privacy).toContain("ไม่เก็บข้อมูลบัตรเครดิตหรือเลขบัญชีธนาคารของคุณ");
    expect(privacy).toContain("ลบอัตโนมัติภายใน 30 วันหลังตรวจเสร็จ");
    expect(privacy).toContain("ยกเลิกรับอีเมลแนะนำได้จากลิงก์ท้ายอีเมลทุกฉบับ");
    expect(privacy).not.toContain("ไฟล์สลิปบนเว็บไซต์");
    expect(privacy).toContain("เลขอ้างอิงการชำระ");
  });
});
