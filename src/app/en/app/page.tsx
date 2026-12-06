"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { MemberAccountStatus } from "@/components/MemberAccountStatus";
import { PublicTopBar } from "@/components/PublicTopBar";
import { Badge, Button } from "@/components/ui";
import { PublicResourceCover } from "@/app/resources/PublicResourceCover";
import { signOutCurrentSession } from "@/lib/currentSessionLogout";
import { navigateAfterAuthChange } from "@/lib/authNavigation";
import { loginRedirectAllowed, readLoginRedirectAt, writeLoginRedirectAt } from "@/lib/englishMemberAuth";
import { resourceHrefEn } from "@/lib/resourceUrl";
import { SITE_EN } from "@/lib/siteText";
import { rememberLiveLang } from "@/lib/useLiveLang";
import { useEnglishMemberAccount } from "../useEnglishMemberAccount";
import "../memberPages.css";

/*
 * "My account" in English (เว็บ 2 ภาษา): where an English visitor lands after signing in or signing
 * up. It shows the member's plan and latest request (the same box as the Thai account page), their
 * favourites, and the classroom tools. It only reads; favourites, the teacher-request form and
 * account settings stay in the Thai member area (/app), linked and marked "(in Thai)".
 */
const T = SITE_EN.memberHome;
const SELF = "/en/app";

export default function EnglishMemberHome() {
  const router = useRouter();
  const { state, retryEntitlements, supabase } = useEnglishMemberAccount({ withFavourites: true });
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  // Set when the browser says "signed out" again right after one trip to /en/login (see below).
  const [loopStopped, setLoopStopped] = useState(false);

  // The proxy already sends a guest to /en/login; this covers a session that ended while open.
  // Only a real "signed out" redirects (a failed check never does), and only once per 15 seconds:
  // if the proxy still sees a session it sends /en/login straight back here, and a second trip
  // would be a loop.
  useEffect(() => {
    const storage = typeof window === "undefined" ? null : window.sessionStorage;
    if (state.status === "guest") {
      const now = Date.now();
      if (!loginRedirectAllowed(readLoginRedirectAt(storage), now)) {
        setLoopStopped(true);
        return;
      }
      writeLoginRedirectAt(storage, now);
      router.replace(`/en/login?next=${encodeURIComponent(SELF)}`);
    }
    if (state.status === "ready") {
      writeLoginRedirectAt(storage, null);
      if (!state.account.canUseMemberArea) router.replace("/en");
    }
  }, [router, state]);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    const error = await signOutCurrentSession(supabase.auth);
    if (error) {
      // The message comes from the shared Thai helper; the English line says what happened.
      setSignOutError(SITE_EN.common.loadFailed);
      setSigningOut(false);
      return;
    }
    navigateAfterAuthChange("/en");
  };

  const account = state.status === "ready" ? state.account : null;

  return (
    <>
      <PublicTopBar
        actionHref="/en/resources"
        actionLabel={SITE_EN.common.library}
        lang={{ current: "en", thHref: "/app", enHref: SELF, label: SITE_EN.common.language }}
      />
      <main className="kru-enm" id="main" aria-busy={state.status === "loading"}>
        {(state.status === "loading" || (state.status === "guest" && !loopStopped)) && <p role="status" className="kru-enm__muted">{T.loading}</p>}
        {(state.status === "authError" || loopStopped) && (
          <section className="kru-enm__card" role="alert">
            <h1>{SITE_EN.common.signInCheckFailedTitle}</h1>
            <p>{SITE_EN.common.signInCheckFailed}</p>
            <div className="kru-enm__row">
              <Button type="button" onClick={() => window.location.reload()}>{SITE_EN.common.tryAgain}</Button>
              <Link className="kru-btn kru-btn--soft" href="/en">{SITE_EN.common.backHome}</Link>
            </div>
          </section>
        )}
        {state.status === "error" && (
          <section className="kru-enm__card" role="alert">
            <h1>{T.loadFailed}</h1>
            <p>{SITE_EN.common.loadFailed}</p>
            <div className="kru-enm__row">
              <Button type="button" onClick={() => window.location.reload()}>{SITE_EN.common.tryAgain}</Button>
            </div>
          </section>
        )}

        {account && account.canUseMemberArea && (
          <>
            <header className="kru-enm__hero">
              <span className="kru-enm__eyebrow">{T.nav}</span>
              <h1>{T.hello(account.name)}</h1>
              <p>{T.lead}</p>
            </header>

            <MemberAccountStatus
              lang="en"
              currentPlanId={account.currentPlanId}
              entitlementsStatus={account.entitlementState.status}
              onRetryEntitlements={retryEntitlements}
              plans={account.plans}
              subscription={account.subscription}
              subscriptionError={account.subscriptionError}
              applications={account.applications}
              applicationsError={account.applicationsError}
            />

            <section className="kru-enm__section" aria-labelledby="enm-favs">
              <h2 id="enm-favs">{T.favourites}</h2>
              {account.favourites.length === 0 ? (
                <div className="kru-enm__card">
                  <p>{T.noFavourites}</p>
                  <div className="kru-enm__row">
                    <Link className="kru-btn kru-btn--soft" href="/en/resources">{T.browse}</Link>
                  </div>
                </div>
              ) : (
                <ul className="kru-enm__favs" role="list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {account.favourites.map((resource) => (
                    <li key={resource.id}>
                      <Link className="kru-enm__fav" href={resourceHrefEn(resource)}>
                        <PublicResourceCover title={resource.title} url={resource.coverImageUrl} deliveryMode={resource.affordance} lang="en" style={{ aspectRatio: "4 / 3" }} />
                        <span className="kru-enm__fav-body">
                          <strong lang="th">{resource.title}</strong>
                          <span><Badge>{SITE_EN.common.contentInThai}</Badge></span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="kru-enm__section" aria-labelledby="enm-tools">
              <h2 id="enm-tools">{T.tools}</h2>
              <div className="kru-enm__grid">
                <Link className="kru-enm__tool" href="/app/live" onClick={() => rememberLiveLang("en")}>
                  <strong>{T.makeYourOwn}</strong>
                  <span>{T.makeYourOwnDesc}</span>
                </Link>
                <Link className="kru-enm__tool" href="/en/games">
                  <strong>{SITE_EN.common.teacherGames}</strong>
                  <span>{T.teacherGamesDesc}</span>
                </Link>
                <Link className="kru-enm__tool" href="/en/resources">
                  <strong>{SITE_EN.common.library}</strong>
                  <span>{T.libraryDesc}</span>
                </Link>
                <Link className="kru-enm__tool" href="/en/membership">
                  <strong>{SITE_EN.membership.title}</strong>
                  <span>{T.membershipDesc}</span>
                </Link>
                <Link className="kru-enm__tool" href="/app" hrefLang="th">
                  <strong>{T.thaiArea}</strong>
                  <span>{T.thaiAreaDesc}</span>
                </Link>
                <Link className="kru-enm__tool" href="/app?view=account" hrefLang="th">
                  <strong>{T.settings}</strong>
                  <span>{T.settingsDesc}</span>
                </Link>
              </div>
            </section>

            <div className="kru-enm__row">
              <Button type="button" variant="secondary" icon={LogOut} onClick={() => void signOut()} disabled={signingOut}>
                {signingOut ? T.signingOut : T.signOut}
              </Button>
              {signOutError && <p role="alert" className="kru-enm__muted">{signOutError}</p>}
            </div>
          </>
        )}
      </main>
    </>
  );
}
