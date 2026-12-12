"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import type { UpgradeRequest } from "@/lib/data";
import { applicationHistory } from "@/lib/membershipHistory";
import { membershipApplicationPlanLabel } from "@/lib/membershipCopy";
import { membershipDate, membershipText, resolvedStatusWords, startHint } from "@/lib/membershipText";
import type { SiteLang } from "@/lib/siteLang";
import { LINE_OA_URL } from "@/lib/config";
import { SchoolPackCard } from "@/components/SchoolPackCard";
import { ReferenceLine, TransferAmount, TransferMethods } from "./PaymentFlow";

/** The application fields the steps need. */
export interface StepApplication {
  id: string;
  referenceCode: string;
  quotedAmountThb: number;
  planId: string;
}

/**
 * One screen of the wizard: a heading that takes keyboard/screen-reader focus
 * when the member moves between steps (and the page opens at the top), then
 * the step's content.
 */
export function StepFrame({
  title,
  lead,
  focusHeading,
  children,
}: {
  title: string;
  lead?: string;
  focusHeading: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusHeading) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [focusHeading]);
  return (
    <section className="kru-step" aria-labelledby="kru-step-title">
      <h2 id="kru-step-title" ref={heading} tabIndex={-1}>{title}</h2>
      {lead ? <p className="kru-step__lead">{lead}</p> : null}
      {children}
      <style jsx>{`
        .kru-step { display: grid; gap: var(--sp-4); }
        h2 { margin: 0; font-size: var(--fs-24); outline: none; }
        .kru-step__lead { margin: 0; color: var(--text-muted); }
      `}</style>
    </section>
  );
}

/** The main button on top, the secondary one below it, full width on a phone. */
export function StepActions({ children }: { children: ReactNode }) {
  return (
    <div className="kru-actions">
      {children}
      <style jsx>{`
        .kru-actions { display: grid; gap: var(--sp-3); }
        .kru-actions :global(a.kru-btn:hover) { color: var(--white); text-decoration: none; }
      `}</style>
    </div>
  );
}

/** A small text-style back / secondary action (not a second big button). */
export function TextAction({ onClick, children, backArrow = false }: { onClick: () => void; children: ReactNode; backArrow?: boolean }) {
  return (
    <button type="button" className="kru-text-action" onClick={onClick}>
      {backArrow ? <ArrowLeft size={16} aria-hidden="true" /> : null}
      {children}
      <style jsx>{`
        .kru-text-action { min-height: 44px; padding: 0 var(--sp-3); margin: 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; background: none; color: var(--text-muted); font: inherit; font-size: var(--fs-14); font-weight: var(--fw-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
      `}</style>
    </button>
  );
}

/* ------------------------------------------------------------------ step 1 */

export interface PlanCardView {
  id: "founder" | "teacher";
  title: string;
  price: string;
  priceNote: string | null;
  /** "เหลือ 90 ที่" on the Founder card. */
  badge: string | null;
  /** When set the card is grey and cannot be chosen (full, used, checking). */
  unavailableLabel: string | null;
  selected: boolean;
}

export type PlanCta =
  | { kind: "link"; href: string; label: string }
  | { kind: "button"; label: string; loading: boolean; disabled: boolean; onClick: () => void };

/** Step 1: two plan cards, three short benefits, one main button. */
export interface PlanBillingChoice {
  value: "year" | "month";
  options: { value: "year" | "month"; label: string; note: string }[];
  onChange: (value: "year" | "month") => void;
}

export function PlanStep({
  cards,
  benefits,
  billing = null,
  trial = null,
  cta,
  notices,
  onSelect,
  focusHeading,
  lang = "th",
}: {
  cards: PlanCardView[];
  benefits: string[];
  /** Teacher Pro yearly / monthly choice (082). Not shown for Founder. */
  billing?: PlanBillingChoice | null;
  /** 083: free 7-day trial, offered next to the paid button when the account may use it. */
  trial?: { label: string; hint: string; loading: boolean; onClick: () => void } | { label: null; hint: string } | null;
  cta: PlanCta | null;
  /** Anything that must be said (loading, a check that failed, why the plan cannot be bought). */
  notices?: ReactNode;
  onSelect: (planId: "founder" | "teacher") => void;
  focusHeading: boolean;
  lang?: SiteLang;
}) {
  const t = membershipText(lang);
  return (
    <StepFrame title={t.choosePlan} focusHeading={focusHeading}>
      <div className="kru-cards" role="radiogroup" aria-label={t.choosePlanAria}>
        {cards.map((card) => {
          const unavailable = card.unavailableLabel !== null;
          return (
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={card.selected}
              disabled={unavailable}
              className={`kru-card-plan${card.selected ? " is-selected" : ""}`}
              onClick={() => onSelect(card.id)}
            >
              <span className="kru-card-plan__text">
                <strong>{card.title}</strong>
                <span>{card.price}{card.priceNote ? <small> {card.priceNote}</small> : null}</span>
              </span>
              {unavailable ? <em>{card.unavailableLabel}</em> : card.badge ? <em className="kru-card-plan__badge">{card.badge}</em> : null}
            </button>
          );
        })}
      </div>

      {lang === "th" ? (
        <SchoolPackCard placement="membership_wizard" />
      ) : null}

      {billing ? (
        <div className="kru-billing" role="radiogroup" aria-label={t.chooseBilling}>
          {billing.options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={billing.value === option.value}
              className={`kru-billing__option${billing.value === option.value ? " is-selected" : ""}`}
              onClick={() => billing.onChange(option.value)}
            >
              <strong>{option.label}</strong>
              <small>{option.note}</small>
            </button>
          ))}
        </div>
      ) : null}

      <ul className="kru-benefits">
        {benefits.map((line) => (
          <li key={line}><Check size={16} aria-hidden="true" />{line}</li>
        ))}
      </ul>

      {notices}

      {cta ? (
        <StepActions>
          {cta.kind === "link" ? (
            <Link href={cta.href} className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block">{cta.label}</Link>
          ) : (
            <Button type="button" size="lg" block loading={cta.loading} disabled={cta.disabled} onClick={cta.onClick}>{cta.label}</Button>
          )}
        </StepActions>
      ) : null}
      {cta ? <p className="kru-hint">{startHint(lang)}</p> : null}
      {t.thaiTransferNote ? <p className="kru-hint">{t.thaiTransferNote}</p> : null}
      {trial ? (
        <div className="kru-trial">
          {trial.label ? (
            <Button type="button" variant="secondary" size="lg" block loading={trial.loading} onClick={trial.onClick}>{trial.label}</Button>
          ) : null}
          <p className="kru-hint">{trial.hint}</p>
        </div>
      ) : null}
      <style jsx>{`
        .kru-cards { display: grid; gap: var(--sp-3); }
        .kru-card-plan { min-height: 72px; padding: var(--sp-3) var(--sp-4); display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); text-align: left; border: 2px solid var(--border-subtle); border-radius: var(--r-md); background: var(--surface-card); color: var(--text-body); font: inherit; cursor: pointer; }
        .kru-card-plan.is-selected { border-color: var(--purple-700); background: var(--purple-50); }
        .kru-card-plan:disabled { cursor: not-allowed; background: var(--surface-sunken); color: var(--text-muted); border-style: dashed; }
        .kru-card-plan__text { display: grid; gap: 2px; min-width: 0; }
        .kru-card-plan__text strong { color: inherit; font-size: var(--fs-18); }
        .kru-card-plan__text span { font-size: var(--fs-14); }
        .kru-card-plan__text small { color: var(--text-muted); font-size: var(--fs-13); }
        .kru-card-plan em { flex: 0 0 auto; font-style: normal; font-size: var(--fs-13); font-weight: var(--fw-semibold); padding: 4px 10px; border-radius: var(--r-pill); background: var(--surface-card); color: var(--text-muted); }
        .kru-card-plan em.kru-card-plan__badge { background: var(--status-warning-bg); color: var(--status-warning-fg); }
        .kru-trial { display: grid; gap: var(--sp-2); padding-top: var(--sp-2); border-top: 1px dashed var(--border-subtle); }
        .kru-billing { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-2); }
        .kru-billing__option { min-height: 56px; padding: var(--sp-2) var(--sp-3); display: grid; gap: 2px; text-align: left; border: 2px solid var(--border-subtle); border-radius: var(--r-md); background: var(--surface-card); color: var(--text-body); font: inherit; cursor: pointer; }
        .kru-billing__option.is-selected { border-color: var(--purple-700); background: var(--purple-50); }
        .kru-billing__option strong { font-size: var(--fs-16); }
        .kru-billing__option small { color: var(--text-muted); font-size: var(--fs-13); }
        .kru-benefits { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
        .kru-benefits li { display: flex; align-items: center; gap: 8px; color: var(--text-body); font-size: var(--fs-14); }
        .kru-benefits :global(svg) { flex: 0 0 auto; color: var(--status-success-fg); }
        .kru-hint { margin: 0; text-align: center; color: var(--text-muted); font-size: var(--fs-13); }
      `}</style>
    </StepFrame>
  );
}

/** Step 1 again when the member goes back with an application already waiting. */
export function PendingSummary({
  planLabel,
  amountThb,
  onContinue,
  extra,
  focusHeading,
  lang = "th",
}: {
  planLabel: string;
  amountThb: number;
  onContinue: (() => void) | null;
  /** A conversion offer or the reason payment is blocked. */
  extra?: ReactNode;
  focusHeading: boolean;
  lang?: SiteLang;
}) {
  const t = membershipText(lang);
  return (
    <StepFrame title={t.yourApplication} lead={`${planLabel} · ${t.baht(amountThb)}`} focusHeading={focusHeading}>
      {extra}
      {onContinue ? (
        <StepActions>
          <Button type="button" size="lg" block onClick={onContinue}>{t.goTransfer}</Button>
        </StepActions>
      ) : null}
    </StepFrame>
  );
}

/* ------------------------------------------------------------------ step 2 */

export function TransferStep({
  application,
  referenceCopied,
  legacyReportedAt,
  onCopyReference,
  onBack,
  onNext,
  onAlreadySent,
  focusHeading,
  lang = "th",
}: {
  application: StepApplication;
  referenceCopied: boolean;
  legacyReportedAt: string | null;
  onCopyReference: (referenceCode: string) => void;
  onBack: () => void;
  onNext: () => void;
  /** "ส่งสลิปแล้ว? ดูสถานะ": for someone who already sent the slip from another device. */
  onAlreadySent: () => void;
  focusHeading: boolean;
  lang?: SiteLang;
}) {
  const t = membershipText(lang);
  return (
    <StepFrame title={t.transferTitle} focusHeading={focusHeading}>
      <LegacyReportNote reportedAt={legacyReportedAt} lang={lang} />
      <TransferAmount amountThb={application.quotedAmountThb} lang={lang} />
      {t.thaiTransferNote ? <p className="kru-transfer-note">{t.thaiTransferNote}</p> : null}
      <TransferMethods
        key={`${application.id}:${application.quotedAmountThb}`}
        applicationId={application.id}
        amountThb={application.quotedAmountThb}
        referenceCode={application.referenceCode}
        lang={lang}
      />
      <ReferenceLine referenceCode={application.referenceCode} copied={referenceCopied} onCopy={onCopyReference} lang={lang} />
      <StepActions>
        <Button type="button" size="lg" block onClick={onNext}>{t.transferredNext}</Button>
        <Button type="button" variant="ghost" icon={ArrowLeft} block onClick={onBack}>{t.back}</Button>
      </StepActions>
      <TextAction onClick={onAlreadySent}>{t.alreadySent}</TextAction>
      <style jsx>{`
        .kru-transfer-note { margin: 0; text-align: center; color: var(--text-muted); font-size: var(--fs-14); }
      `}</style>
    </StepFrame>
  );
}

/** An application from the old flow may carry a web "payment reported" time; it is not a slip received by staff. */
function LegacyReportNote({ reportedAt, lang = "th" }: { reportedAt: string | null; lang?: SiteLang }) {
  if (!reportedAt) return null;
  return (
    <p role="status" className="kru-legacy-note">
      {membershipText(lang).legacyReported(membershipDate(reportedAt, lang))}
      <style jsx>{`
        .kru-legacy-note { margin: 0; padding: var(--sp-4); border-radius: var(--r-md); background: var(--status-info-bg); color: var(--status-info-fg); overflow-wrap: anywhere; }
      `}</style>
    </p>
  );
}

/* ------------------------------------------------------------------ step 3 */

/** What the web-upload half of step 3 shows (state lives in the page; null = the LINE-only layout). */
export interface WebSlipView {
  /** idle: nothing chosen · selected: picture chosen · sending: upload running · done: sent · error: see `error`. */
  phase: "idle" | "selected" | "sending" | "done" | "error";
  previewUrl: string | null;
  error: "open" | "network" | "limit" | "closed" | null;
  onPick: (file: File) => void;
  onSubmit: () => void;
  onClear: () => void;
}

export function SlipStep({
  href,
  copyFirst,
  feedback,
  fallbackMessage,
  onOpenLine,
  onSent,
  onBack,
  focusHeading,
  lang = "th",
  web = null,
}: {
  href: string;
  copyFirst: boolean;
  /** The short note shown after the button is pressed. */
  feedback: string | null;
  /** Only set when copying failed: the message to select and copy by hand. */
  fallbackMessage: string | null;
  onOpenLine: () => void;
  onSent: () => void;
  onBack: () => void;
  focusHeading: boolean;
  lang?: SiteLang;
  web?: WebSlipView | null;
}) {
  const t = membershipText(lang);
  const [lineOpen, setLineOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const showLine = web === null || lineOpen || web.phase === "error";
  const errorText = web?.error === "open" ? t.slipOpenError
    : web?.error === "limit" ? t.slipLimitError
    : web?.error === "closed" ? t.slipClosedError
    : web?.error === "network" ? t.slipNetworkError
    : null;
  const busy = web?.phase === "sending";
  const hasPicture = web !== null && (web.phase === "selected" || web.phase === "sending" || (web.phase === "error" && web.previewUrl !== null));
  return (
    <StepFrame
      title={t.slipTitle}
      lead={web ? t.slipLead : undefined}
      focusHeading={focusHeading}
    >
      {web ? (
        <div className="kru-slip__web">
          <input
            ref={input}
            id="kru-slip-file"
            className="kru-slip__file"
            type="file"
            accept="image/*"
            disabled={busy || web.error === "limit"}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) web.onPick(file);
            }}
          />
          {hasPicture && web.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview of the chosen picture
            <img className="kru-slip__preview" src={web.previewUrl} alt={t.slipPreviewAlt} />
          ) : null}
          {web.phase === "done" ? (
            <p role="status" className="kru-slip__done">{t.slipDone}</p>
          ) : hasPicture ? (
            <>
              <Button type="button" variant="primary" size="lg" block loading={busy} onClick={web.onSubmit}>
                {busy ? t.sendingSlip : web.phase === "error" ? t.retry : t.sendSlip}
              </Button>
              {!busy ? (
                <label className="kru-slip__change" htmlFor="kru-slip-file">{t.changeSlip}</label>
              ) : null}
            </>
          ) : web.error === "limit" || web.error === "closed" ? null : (
            <label className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block kru-slip__pick" htmlFor="kru-slip-file">{t.pickSlip}</label>
          )}
          {errorText ? <p role="alert" className="kru-slip__error">{errorText}</p> : null}
          {!lineOpen && web.phase !== "error" ? (
            <button type="button" className="kru-slip__linkbtn" onClick={() => setLineOpen(true)} disabled={busy}>{t.orLine}</button>
          ) : null}
        </div>
      ) : null}
      {showLine ? (
        <StepActions>
          <a
            className="kru-btn kru-btn--secondary kru-btn--lg kru-btn--block"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            onClick={onOpenLine}
            aria-describedby="kru-slip-feedback"
            data-copy-first={copyFirst ? "true" : "false"}
          >
            {t.openLine}
          </a>
          <Button type="button" variant="secondary" size="lg" block onClick={onSent}>{t.slipSent}</Button>
        </StepActions>
      ) : null}
      {showLine ? <p id="kru-slip-feedback" role="status" className="kru-slip__feedback">{feedback ?? ""}</p> : null}
      {showLine && fallbackMessage ? <output className="kru-slip__fallback">{fallbackMessage}</output> : null}
      <p className="kru-slip__privacy">{t.slipPrivacy}</p>
      <TextAction onClick={onBack} backArrow>{t.backToAccount}</TextAction>
      <style jsx>{`
        .kru-slip__web { display: grid; gap: var(--sp-3); justify-items: stretch; }
        .kru-slip__file { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; pointer-events: none; }
        .kru-slip__pick { cursor: pointer; text-align: center; }
        .kru-slip__preview { display: block; width: 100%; max-height: 240px; object-fit: contain; border-radius: var(--r-md); border: 1px solid var(--border-subtle); background: var(--surface-sunken); }
        .kru-slip__change { display: block; text-align: center; padding: var(--sp-3); min-height: 44px; box-sizing: border-box; color: var(--text-muted); text-decoration: underline; cursor: pointer; }
        .kru-slip__linkbtn { min-height: 44px; border: 0; background: none; color: var(--text-strong); font: inherit; font-weight: var(--fw-semibold); text-decoration: underline; cursor: pointer; }
        .kru-slip__done { margin: 0; padding: var(--sp-4); text-align: center; border-radius: var(--r-md); background: var(--status-success-bg, var(--surface-sunken)); color: var(--status-success-fg); font-weight: var(--fw-semibold); }
        .kru-slip__error { margin: 0; color: var(--status-danger-fg, #b42318); text-align: center; overflow-wrap: anywhere; }
        .kru-slip__feedback { margin: 0; min-height: 1.5em; color: var(--status-success-fg); font-weight: var(--fw-semibold); overflow-wrap: anywhere; text-align: center; }
        .kru-slip__feedback:empty { min-height: 0; }
        .kru-slip__fallback { display: block; padding: var(--sp-4); border: 1px solid var(--border-subtle); border-radius: var(--r-md); background: var(--surface-sunken); color: var(--text-strong); font-weight: var(--fw-semibold); overflow-wrap: anywhere; user-select: all; }
        .kru-slip__privacy { margin: 0; text-align: center; color: var(--text-muted); font-size: var(--fs-13); }
      `}</style>
    </StepFrame>
  );
}

/* ------------------------------------------------------------------ step 4 */

export function WaitingStep({
  referenceCode,
  referenceCopied,
  slipReceivedAt,
  webSlipAt = null,
  legacyReportedAt,
  onCopyReference,
  onBackToSlip,
  focusHeading,
  lang = "th",
}: {
  referenceCode: string;
  referenceCopied: boolean;
  slipReceivedAt: string | null;
  /** When the member's web slip for the current amount arrived (null = none). */
  webSlipAt?: string | null;
  legacyReportedAt: string | null;
  onCopyReference: (referenceCode: string) => void;
  onBackToSlip: () => void;
  focusHeading: boolean;
  lang?: SiteLang;
}) {
  const t = membershipText(lang);
  return (
    <StepFrame title={t.waitTitle} lead={t.waitLead} focusHeading={focusHeading}>
      <div className="kru-wait__icon" aria-hidden="true">⏳</div>
      {webSlipAt ? (
        <p role="status" className="kru-wait__received">{t.webSlipReceived(membershipDate(webSlipAt, lang))}</p>
      ) : null}
      {slipReceivedAt ? (
        <p role="status" className="kru-wait__received">{t.slipReceived(membershipDate(slipReceivedAt, lang))}</p>
      ) : null}
      <LegacyReportNote reportedAt={legacyReportedAt} lang={lang} />
      <ReferenceLine referenceCode={referenceCode} copied={referenceCopied} onCopy={onCopyReference} lang={lang} />
      <StepActions>
        <Button type="button" variant="secondary" size="lg" block onClick={onBackToSlip}>{t.notAttached}</Button>
      </StepActions>
      <style jsx>{`
        .kru-wait__icon { font-size: 3rem; text-align: center; line-height: 1; }
        .kru-wait__received { margin: 0; padding: var(--sp-4); border-radius: var(--r-md); background: var(--status-info-bg); color: var(--status-info-fg); }
      `}</style>
    </StepFrame>
  );
}

/** Approved: the wizard is gone, one clear way forward. */
export function ApprovedPanel({
  planName,
  celebrate,
  periodEnd,
  href,
  actionLabel,
  lang = "th",
}: {
  planName: string;
  /** The member watched this application get approved in this visit. */
  celebrate: boolean;
  periodEnd: string | null;
  href: string;
  actionLabel: string;
  lang?: SiteLang;
}) {
  const t = membershipText(lang);
  return (
    <section className="kru-approved" aria-live="polite">
      <h2>{celebrate ? t.celebrate(planName) : t.planActive(planName)}</h2>
      {periodEnd ? <p>{t.periodEnds(membershipDate(periodEnd, lang))}</p> : null}
      <Link className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block" href={href}>{actionLabel}</Link>
      <style jsx>{`
        .kru-approved { display: grid; gap: var(--sp-4); text-align: center; padding: var(--sp-5); border: 1px solid var(--border-brand); border-radius: var(--r-card); background: var(--purple-50); }
        h2 { margin: 0; font-size: var(--fs-24); }
        p { margin: 0; color: var(--text-muted); }
        .kru-approved :global(a.kru-btn:hover) { color: var(--white); text-decoration: none; }
      `}</style>
    </section>
  );
}

/** Declined after a slip was sent: say so plainly, point to LINE, offer a new application. */
export function RejectedPanel({ onStartOver, focusHeading, lang = "th" }: { onStartOver: () => void; focusHeading: boolean; lang?: SiteLang }) {
  const t = membershipText(lang);
  return (
    <StepFrame title={t.rejected} focusHeading={focusHeading}>
      <StepActions>
        <a className="kru-btn kru-btn--primary kru-btn--lg kru-btn--block" href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
          {t.messageOnLine}
        </a>
        <Button type="button" variant="secondary" size="lg" block onClick={onStartOver}>{t.startOver}</Button>
      </StepActions>
    </StepFrame>
  );
}

/* ------------------------------------------------------------------ history */

/** Older applications, collapsed at the bottom so they never compete with the current step. */
export function ApplicationHistory({ applications, lang = "th" }: { applications: readonly UpgradeRequest[]; lang?: SiteLang }) {
  const items = applicationHistory(applications);
  if (items.length === 0) return null;
  const t = membershipText(lang);
  return (
    <details className="kru-history">
      <summary>{t.history(items.length)}</summary>
      <ul>
        {items.map((application) => {
          const copy = resolvedStatusWords(application, lang);
          return (
            <li key={application.id}>
              <div className="kru-history__row">
                <strong>{application.referenceCode}</strong>
                <Badge tone={copy.tone}>{copy.label}</Badge>
              </div>
              <small>{membershipApplicationPlanLabel(application.planId)} · {t.baht(application.quotedAmountThb)} · {membershipDate(application.createdAt, lang)}</small>
            </li>
          );
        })}
      </ul>
      <style jsx>{`
        .kru-history { max-width: 640px; margin: var(--sp-4) auto 0; border: 1px solid var(--border-subtle); border-radius: var(--r-md); background: var(--surface-card); }
        summary { min-height: 48px; padding: 0 var(--sp-4); display: flex; align-items: center; cursor: pointer; font-weight: var(--fw-semibold); color: var(--text-muted); }
        ul { margin: 0; padding: 0 var(--sp-4) var(--sp-4); list-style: none; display: grid; gap: var(--sp-3); }
        li { display: grid; gap: 4px; padding-top: var(--sp-3); border-top: 1px solid var(--border-subtle); }
        .kru-history__row { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); flex-wrap: wrap; }
        strong { font-family: var(--font-mono); overflow-wrap: anywhere; }
        small { color: var(--text-muted); }
      `}</style>
    </details>
  );
}
