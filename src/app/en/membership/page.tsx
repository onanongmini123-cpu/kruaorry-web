"use client";

import Link from "next/link";
import { MemberAccountStatus } from "@/components/MemberAccountStatus";
import { PublicTopBar } from "@/components/PublicTopBar";
import { LINE_OA_URL } from "@/lib/config";
import { SITE_EN } from "@/lib/siteText";
import { useEnglishMemberAccount } from "../useEnglishMemberAccount";
import "../memberPages.css";

/*
 * The English membership page (ครูเลือก 6 ธ.ค.: บอกวิธีจ่าย ยังไม่โชว์ราคา). It says what Teacher Pro
 * opens, how the free trial and the payment work, and shows a signed-in member their own plan and
 * latest request. It changes nothing: applying, the trial and paying stay on the Thai /membership
 * page, which shows the amounts. No prices are shown here, and cards from abroad are not offered.
 */
const T = SITE_EN.membership;
const SELF = "/en/membership";

export default function EnglishMembershipPage() {
  const { state, retryEntitlements } = useEnglishMemberAccount();
  const signedIn = state.status === "ready";

  return (
    <>
      <PublicTopBar
        actionHref={signedIn ? "/en/app" : `/en/login?next=${encodeURIComponent(SELF)}`}
        actionLabel={signedIn ? T.myAccount : T.logIn}
        lang={{ current: "en", thHref: "/membership", enHref: SELF, label: SITE_EN.common.language }}
      />
      <main className="kru-enm" id="main">
        <header className="kru-enm__hero">
          <span className="kru-enm__eyebrow">{T.eyebrow}</span>
          <h1>{T.title}</h1>
          <p>{T.lead}</p>
        </header>

        {state.status === "loading" && <p role="status" className="kru-enm__muted">{T.loading}</p>}
        {state.status === "ready" && (
          <MemberAccountStatus
            lang="en"
            showMembershipLink={false}
            currentPlanId={state.account.currentPlanId}
            entitlementsStatus={state.account.entitlementState.status}
            onRetryEntitlements={retryEntitlements}
            plans={state.account.plans}
            subscription={state.account.subscription}
            subscriptionError={state.account.subscriptionError}
            applications={state.account.applications}
            applicationsError={state.account.applicationsError}
          />
        )}
        {state.status === "error" && <p role="alert" className="kru-enm__muted">{SITE_EN.common.loadFailed}</p>}
        {state.status === "authError" && (
          <section className="kru-enm__card" role="alert">
            <h2>{SITE_EN.common.signInCheckFailedTitle}</h2>
            <p>{SITE_EN.common.signInCheckFailed}</p>
            <div className="kru-enm__row">
              <button type="button" className="kru-btn kru-btn--primary" onClick={() => window.location.reload()}>{SITE_EN.common.tryAgain}</button>
            </div>
          </section>
        )}
        {state.status === "guest" && (
          <section className="kru-enm__card" aria-labelledby="enm-guest">
            <h2 id="enm-guest">{T.guestTitle}</h2>
            <p>{T.guestText}</p>
            <div className="kru-enm__row">
              <Link className="kru-btn kru-btn--primary" href={`/en/login?next=${encodeURIComponent(SELF)}`}>{T.logIn}</Link>
              <Link className="kru-btn kru-btn--soft" href="/en/login?mode=signup">{T.signUp}</Link>
            </div>
          </section>
        )}

        <div className="kru-enm__grid">
          <section className="kru-enm__card" aria-labelledby="enm-benefits">
            <h2 id="enm-benefits">{T.benefitsTitle}</h2>
            <ul>{T.benefits.map((line) => <li key={line}>{line}</li>)}</ul>
          </section>
          <section className="kru-enm__card" aria-labelledby="enm-trial">
            <h2 id="enm-trial">{T.trialTitle}</h2>
            <p>{T.trial}</p>
          </section>
        </div>

        <section className="kru-enm__card" aria-labelledby="enm-how">
          <h2 id="enm-how">{T.howTitle}</h2>
          <ol>{T.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        </section>

        <section className="kru-enm__card kru-enm__card--note" aria-labelledby="enm-pay">
          <h2 id="enm-pay">{T.paymentTitle}</h2>
          <p>{T.payment}</p>
        </section>

        <section className="kru-enm__section" aria-label={T.apply}>
          <div className="kru-enm__row">
            <Link className="kru-btn kru-btn--primary" href="/membership" hrefLang="th">{T.apply}</Link>
            <a className="kru-btn kru-btn--soft" href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{T.contact}</a>
          </div>
          <p className="kru-enm__muted">{T.applyNote}</p>
        </section>
      </main>
    </>
  );
}
