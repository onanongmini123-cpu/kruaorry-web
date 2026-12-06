import Link from "next/link";
import { CalendarClock, ReceiptText, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui";
import { LINE_OA_URL } from "@/lib/config";
import type { Plan, UpgradeRequest } from "@/lib/data";
import { planDisplayName, planDisplayNameEn } from "@/lib/planDisplay";
import { SITE_EN } from "@/lib/siteText";
import {
  canRequestMembershipRenewal,
  isMembershipExpired,
  membershipDaysRemaining,
  preferredMembershipApplication,
  type MemberSubscription,
} from "@/lib/memberAccount";

interface MemberAccountStatusProps {
  currentPlanId: string | null;
  entitlementsStatus: "loading" | "loaded" | "error";
  onRetryEntitlements: () => void;
  plans: Pick<Plan, "id" | "name">[];
  subscription: MemberSubscription | null;
  subscriptionError: boolean;
  applications: UpgradeRequest[];
  applicationsError: boolean;
  now?: number;
  /** "en" on the English member pages (/en/app, /en/membership; เว็บ 2 ภาษา). Thai stays the default. */
  lang?: "th" | "en";
  /** The English membership page hides the button that would open itself. */
  showMembershipLink?: boolean;
}

const TH = {
  dateLocale: "th-TH",
  noDate: "ตรวจสอบไม่ได้",
  checking: "กำลังตรวจสอบ",
  cantCheck: "ตรวจสอบไม่ได้",
  active: "ใช้งานอยู่",
  freeAccount: "บัญชีฟรี",
  pastDue: "รอต่ออายุ",
  expired: "หมดอายุ",
  approved: "อนุมัติแล้ว",
  closed: "ปิดคำขอแล้ว",
  slipReceived: "รับสลิปทาง LINE แล้ว · รอตรวจยอด",
  paymentReported: "มีสถานะแจ้งชำระเดิม · รอยืนยันยอด",
  waitingSlip: "รอส่งเลขอ้างอิงและสลิปทาง LINE",
  checkingPlan: "กำลังตรวจสอบสิทธิ์…",
  cantCheckYet: "ยังตรวจสอบไม่ได้",
  noEnd: "ไม่กำหนดวันหมดอายุ",
  noPaidPeriod: "ไม่มีรอบสมาชิกแบบชำระเงิน",
  eyebrow: " สิทธิ์จากระบบสมาชิก",
  title: "สถานะสมาชิก",
  entitlementFromPeriod: "ยังตรวจสอบสิทธิ์จากระบบไม่ได้ ขณะนี้แสดงแพ็กจากรอบสมาชิกที่ยืนยันล่าสุด",
  entitlementFromEarlier: "ยังตรวจสอบสิทธิ์ล่าสุดไม่ได้ ขณะนี้ยังใช้ข้อมูลที่ตรวจสอบสำเร็จก่อนหน้า",
  entitlementUnknown: "ยังตรวจสอบสิทธิ์แพ็กไม่ได้ กรุณาลองอีกครั้ง",
  retry: "ลองตรวจสอบสิทธิ์อีกครั้ง",
  subscriptionError: "ยังตรวจสอบรอบสมาชิกไม่ได้ในขณะนี้ กรุณาลองเปิดหน้านี้ใหม่ภายหลัง",
  currentPlan: "แพ็กปัจจุบัน",
  endDate: " วันสิ้นสุดสิทธิ์",
  daysLeft: "จำนวนวันที่เหลือ",
  endedAlready: "หมดอายุแล้ว",
  days: (n: number) => `${n.toLocaleString("th-TH")} วัน`,
  lastRequest: " สถานะคำขอล่าสุด",
  cantCheckNow: "ตรวจสอบไม่ได้ในขณะนี้",
  noRequest: "ยังไม่มีคำขอ",
  reference: "เลขอ้างอิง ",
  requestFor: "คำขอแพ็ก ",
  viewRequest: "ดูคำขอและสถานะ",
  renewOnLine: " ขอรหัสอ้างอิงต่ออายุทาง LINE",
  seePlans: "ดูแพ็กสมาชิก",
  details: "ดูรายละเอียดสมาชิก",
  renewNote: "ขอรหัสอ้างอิงต่ออายุจากทีมงานก่อน แล้วจึงชำระและส่งหลักฐานทาง LINE ทีมงานจะตรวจยอดก่อนยืนยันวันต่ออายุในระบบ",
  membershipHref: "/membership",
};

// The leading spaces sit after an icon, as in the Thai words above.
const M = SITE_EN.memberStatus;
const EN: typeof TH = {
  ...M,
  dateLocale: "en-GB",
  eyebrow: ` ${M.eyebrow}`,
  endDate: ` ${M.endDate}`,
  lastRequest: ` ${M.lastRequest}`,
  renewOnLine: ` ${M.renewOnLine}`,
  membershipHref: "/en/membership",
};

function formatDate(value: string, T: typeof TH): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString(T.dateLocale, { dateStyle: "long" })
    : T.noDate;
}

function subscriptionStatus(
  subscription: MemberSubscription | null,
  currentPlanId: string | null,
  entitlementsStatus: MemberAccountStatusProps["entitlementsStatus"],
  T: typeof TH,
  now?: number,
): { label: string; tone: "success" | "warning" | "danger" | "neutral" } {
  if (!subscription) {
    if (entitlementsStatus === "loading") return { label: T.checking, tone: "neutral" };
    if (entitlementsStatus === "error") return { label: T.cantCheck, tone: "warning" };
    return currentPlanId && currentPlanId !== "free"
      ? { label: T.active, tone: "success" }
      : { label: T.freeAccount, tone: "neutral" };
  }
  if (subscription.status === "past_due") return { label: T.pastDue, tone: "warning" };
  if (isMembershipExpired(subscription, now)) return { label: T.expired, tone: "danger" };
  return { label: T.active, tone: "success" };
}

function applicationStatus(application: UpgradeRequest, T: typeof TH): { label: string; tone: "success" | "warning" | "info" | "neutral" } {
  if (application.status === "approved") return { label: T.approved, tone: "success" };
  if (application.status === "declined") return { label: T.closed, tone: "neutral" };
  if (application.lineSlipReceivedAt) return { label: T.slipReceived, tone: "info" };
  return application.paymentReportedAt
    ? { label: T.paymentReported, tone: "info" }
    : { label: T.waitingSlip, tone: "warning" };
}

export function MemberAccountStatus({ currentPlanId, entitlementsStatus, onRetryEntitlements, plans, subscription, subscriptionError, applications, applicationsError, now, lang = "th", showMembershipLink = true }: MemberAccountStatusProps) {
  const T = lang === "en" ? EN : TH;
  // English pages never show the stored Thai plan name ("ฟรี" → "Free"); Thai is unchanged.
  const nameOf = lang === "en" ? planDisplayNameEn : planDisplayName;
  const planNameById = new Map(plans.map((plan) => [plan.id, nameOf(plan.id, plan.name)]));
  const currentPlanName = entitlementsStatus !== "loaded" && currentPlanId === "free"
    ? entitlementsStatus === "loading" ? T.checkingPlan : T.cantCheckYet
    : currentPlanId
    ? planNameById.get(currentPlanId)
      ?? (subscription?.planId === currentPlanId ? nameOf(currentPlanId, subscription.planName) : null)
      ?? (currentPlanId === "free" ? "Free" : nameOf(currentPlanId))
    : entitlementsStatus === "loading"
      ? T.checkingPlan
      : T.cantCheckYet;
  const request = preferredMembershipApplication(applications);
  const requestStatus = request ? applicationStatus(request, T) : null;
  const status = subscriptionStatus(subscription, currentPlanId, entitlementsStatus, T, now);
  const daysRemaining = membershipDaysRemaining(subscription?.currentPeriodEnd ?? null, now);
  const canRenew = canRequestMembershipRenewal(subscription, now);
  const expirationCopy = subscription?.currentPeriodEnd
    ? formatDate(subscription.currentPeriodEnd, T)
    : subscription
      ? T.noEnd
      : T.noPaidPeriod;

  return (
    <section className="kru-account-membership" aria-labelledby="account-membership-heading">
      <div className="kru-account-membership__heading">
        <div>
          <span><ShieldCheck size={16} aria-hidden="true" />{T.eyebrow}</span>
          <h2 id="account-membership-heading">{T.title}</h2>
        </div>
        {!subscriptionError && <Badge tone={status.tone}>{status.label}</Badge>}
      </div>

      {entitlementsStatus === "error" && (
        <div role="alert" className="kru-account-membership__entitlement-error">
          <p>{subscription && currentPlanId !== null
            ? T.entitlementFromPeriod
            : currentPlanId !== null
              ? T.entitlementFromEarlier
            : T.entitlementUnknown}</p>
          <button type="button" className="kru-btn kru-btn--soft" onClick={onRetryEntitlements}>{T.retry}</button>
        </div>
      )}

      {subscriptionError ? (
        <p role="alert" className="kru-account-membership__error">{T.subscriptionError}</p>
      ) : (
        <dl className="kru-account-membership__facts">
          <div>
            <dt>{T.currentPlan}</dt>
            <dd>{currentPlanName}</dd>
          </div>
          <div>
            <dt><CalendarClock size={15} aria-hidden="true" />{T.endDate}</dt>
            <dd>{expirationCopy}</dd>
          </div>
          <div>
            <dt>{T.daysLeft}</dt>
            <dd>{daysRemaining === null ? "—" : daysRemaining === 0 ? T.endedAlready : T.days(daysRemaining)}</dd>
          </div>
          <div>
            <dt><ReceiptText size={15} aria-hidden="true" />{T.lastRequest}</dt>
            <dd>{applicationsError ? T.cantCheckNow : requestStatus ? <Badge tone={requestStatus.tone}>{requestStatus.label}</Badge> : T.noRequest}</dd>
          </div>
        </dl>
      )}

      {request && (
        <div className="kru-account-membership__request">
          <div>
            <span>{T.reference}{request.referenceCode}</span>
            <strong>{T.requestFor}{planNameById.get(request.planId) ?? nameOf(request.planId)}</strong>
          </div>
          {/* The request itself is on the Thai membership page (it shows how to pay), in both languages. */}
          <Link href={`${T.membershipHref}?plan=${encodeURIComponent(request.planId)}`}>{T.viewRequest}</Link>
        </div>
      )}

      <div className="kru-account-membership__actions">
        {entitlementsStatus !== "loaded" ? null : canRenew ? (
          <a className="kru-btn kru-btn--primary" href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <RefreshCw size={17} aria-hidden="true" />{T.renewOnLine}
          </a>
        ) : !showMembershipLink ? null : currentPlanId === "free" ? (
          <Link className="kru-btn kru-btn--primary" href={T.membershipHref}>{T.seePlans}</Link>
        ) : currentPlanId ? (
          <Link className="kru-btn kru-btn--soft" href={T.membershipHref}>{T.details}</Link>
        ) : null}
        {entitlementsStatus === "loaded" && canRenew && <p>{T.renewNote}</p>}
      </div>

      <style jsx>{`
        .kru-account-membership { padding: var(--sp-6); display: grid; gap: var(--sp-5); border: 1px solid var(--border-brand); border-radius: var(--r-card); background: linear-gradient(145deg, var(--surface-card), var(--surface-brand-wash)); box-shadow: var(--shadow-xs); }
        .kru-account-membership__heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--sp-4); flex-wrap: wrap; }
        .kru-account-membership__heading > div > span { display: inline-flex; align-items: center; gap: 6px; color: var(--purple-700); font-size: var(--fs-13); font-weight: var(--fw-semibold); }
        .kru-account-membership__heading h2 { margin-top: 4px; font-size: var(--fs-20); }
        .kru-account-membership__facts { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); }
        .kru-account-membership__facts > div { min-width: 0; padding: var(--sp-4); border-radius: var(--r-md); background: rgba(255,255,255,.82); }
        .kru-account-membership__facts dt { display: flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: var(--fs-13); }
        .kru-account-membership__facts dd { margin: var(--sp-2) 0 0; color: var(--text-strong); font-weight: var(--fw-semibold); overflow-wrap: anywhere; }
        .kru-account-membership__request { padding: var(--sp-4); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); border-radius: var(--r-md); background: var(--surface-card); }
        .kru-account-membership__request > div { min-width: 0; display: grid; gap: 3px; }
        .kru-account-membership__request span { color: var(--text-muted); font-family: var(--font-mono); font-size: var(--fs-12); overflow-wrap: anywhere; }
        .kru-account-membership__request a { flex: 0 0 auto; font-weight: var(--fw-semibold); }
        .kru-account-membership__actions { display: flex; align-items: center; gap: var(--sp-4); flex-wrap: wrap; }
        .kru-account-membership__actions p { max-width: 460px; color: var(--text-muted); font-size: var(--fs-13); line-height: 1.55; }
        .kru-account-membership__error { padding: var(--sp-4); border-radius: var(--r-md); background: var(--status-warning-bg); color: var(--status-warning-fg); }
        .kru-account-membership__entitlement-error { padding: var(--sp-4); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); border-radius: var(--r-md); background: var(--status-warning-bg); color: var(--status-warning-fg); }
        .kru-account-membership__entitlement-error p { margin: 0; line-height: 1.55; }
        .kru-account-membership__entitlement-error button { flex: 0 0 auto; }
        @media (max-width: 560px) {
          .kru-account-membership__facts { grid-template-columns: minmax(0, 1fr); }
          .kru-account-membership__request { align-items: stretch; flex-direction: column; }
          .kru-account-membership__request a { min-height: 44px; display: inline-flex; align-items: center; }
          .kru-account-membership__actions, .kru-account-membership__actions :global(.kru-btn) { width: 100%; }
          .kru-account-membership__actions :global(.kru-btn) { justify-content: center; }
          .kru-account-membership__entitlement-error { align-items: stretch; flex-direction: column; }
          .kru-account-membership__entitlement-error button { width: 100%; justify-content: center; }
        }
      `}</style>
    </section>
  );
}
