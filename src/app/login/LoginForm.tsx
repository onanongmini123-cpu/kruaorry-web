"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { navigateAfterAuthChange } from "@/lib/authNavigation";
import { Mail, KeyRound, Eye, EyeOff, CheckCircle2, User } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { TrialInvite } from "@/components/TrialInvite";
import { CheckEmailGuide } from "@/components/auth/CheckEmailGuide";
import { Button, Input, IconButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  authCompletionDestination,
  buildOAuthRedirect,
  englishAuthDestination,
  MEMBERSHIP_NEXT_METADATA_KEY,
  safeMembershipReturn,
  type AuthEntryMode,
} from "@/lib/authReturnPath";
import { LINE_OA_URL } from "@/lib/config";
import { trackEvent } from "@/lib/analytics";
import { validateSignupPasswordConfirmation } from "@/lib/signupConfirmation";
import {
  passwordMinLengthForAuthMode,
  validateAuthEntryPassword,
} from "@/lib/passwordPolicy";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import {
  buildSignupConfirmationRedirect,
  canResendSignupConfirmation,
  createSignupConfirmationResendController,
  INITIAL_SIGNUP_CONFIRMATION_RESEND_STATE,
  isPlausibleEmail,
  PASSWORD_RESET_REQUEST_MESSAGE,
  resendSignupConfirmation,
  signupConfirmationFeedback,
  SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE,
  SIGNUP_CONFIRMATION_COOLDOWN_SECONDS,
  SIGNUP_PENDING_MESSAGE,
  thaiAuthErrorMessage,
} from "@/lib/signupEmailConfirmation";
import { authMessage, authText } from "@/lib/authText";
import type { LiveLang } from "@/lib/liveQuizText";
import { rememberLiveLang } from "@/lib/useLiveLang";
import { LangButton } from "@/components/LangSwitch";
import { useSiteLang } from "@/components/SiteLang";

/** Google's official "G" logo for sign-in buttons, hosted by Google. */
const GOOGLE_G_LOGO_URL = "https://www.gstatic.com/images/branding/product/2x/googleg_48dp.png";

const isSupabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Where a member goes after signing in or up: the Thai page's allowlist, or the English page's start (/app/live). */
function destinationFor(lang: LiveLang, mode: AuthEntryMode, rawNext: string | null): string {
  return lang === "en" ? englishAuthDestination(mode, rawNext) : authCompletionDestination(mode, rawNext);
}

type Said = Record<LiveLang, string>;

/** A message in both languages, so one already on screen follows the in-place language switch. */
function said(pick: (words: ReturnType<typeof authText>, say: (message: string) => string) => string): Said {
  return {
    th: pick(authText("th"), (message) => authMessage("th", message)),
    en: pick(authText("en"), (message) => authMessage("en", message)),
  };
}

/** Sign in / sign up. /login is Thai; /en/login is the same form in English (ครูเลือก 5 ธ.ค., ขั้น 5). */
export function LoginForm({ lang: routeLang = "th" }: { lang?: LiveLang }) {
  // ไทย | English on this page itself: what was typed, sign-in or sign-up, and `next` stay put.
  const lang = useSiteLang(routeLang);
  const t = authText(lang);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedMode: AuthEntryMode = searchParams.get("mode") === "signup" ? "signup" : "signin";
  const rawNext = searchParams.get("next");
  const signInDestination = destinationFor(lang, "signin", rawNext);
  const authenticatedDestination = destinationFor(lang, requestedMode, rawNext);
  const hasConfirmationError = searchParams.get("error") === "confirmation";
  const supabase = useMemo(() => createClient(), []);
  useEffect(() => {
    // "Make your own" (/app/live) follows the language the visitor signs in with.
    if (lang === "en") rememberLiveLang("en");
  }, [lang]);
  const [mode, setMode] = useState<AuthEntryMode>(requestedMode);
  useEffect(() => {
    // The visitor is looking at the sign-up form (arrived or switched to it).
    if (mode === "signup") trackEvent("signup_start", { source: "login_page", ...(lang === "en" ? { lang } : {}) });
  }, [mode, lang]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordLengthError, setPasswordLengthError] = useState<Said | null>(null);
  const [passwordConfirmationError, setPasswordConfirmationError] = useState<Said | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Said | null>(
    hasConfirmationError ? said((words) => words.confirmationLinkFailed) : null
  );
  const [notice, setNotice] = useState<Said | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmationHelpOpen, setConfirmationHelpOpen] = useState(hasConfirmationError);
  // True right after a sign-up that is waiting for the e-mail link: the help box
  // then leads with "check your e-mail" instead of "didn't get it?".
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [resendState, setResendState] = useState(INITIAL_SIGNUP_CONFIRMATION_RESEND_STATE);
  const resendController = useMemo(
    () => createSignupConfirmationResendController(setResendState),
    [],
  );
  const resendCooldown = resendState.cooldownSeconds;
  const resendingConfirmation = resendState.resending;

  const applySignupFailureTransition = (failure: unknown) => {
    const transition = resendController.applySignupFailure(failure);
    if (transition.presentation === "error") {
      setError(said((_, say) => say(transition.message)));
      setNotice(null);
    } else {
      setError(null);
      setNotice(said((_, say) => say(transition.message)));
    }
    setMode(transition.mode);
    setConfirmationHelpOpen(transition.openConfirmationHelp);
    if (transition.clearPasswords) {
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getUser().then(({ data: { user }, error: authError }) => {
      if (!authError && isPermanentAuthUser(user)) router.replace(authenticatedDestination);
    }).catch(() => {
      // A temporary auth/network failure must not prevent manual sign-in.
    });
  }, [supabase, router, authenticatedDestination]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      resendController.elapseSecond();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendController, resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPasswordLengthError(null);
    setPasswordConfirmationError(null);
    const lengthError = validateAuthEntryPassword(mode, password);
    if (lengthError) {
      setPasswordLengthError(said((_, say) => say(lengthError)));
      return;
    }
    if (mode === "signup") {
      const confirmationError = validateSignupPasswordConfirmation(password, confirmPassword);
      if (confirmationError) {
        setPasswordConfirmationError(said((_, say) => say(confirmationError)));
        return;
      }
    }
    if (!isSupabaseConfigured) {
      setError(said((words) => words.notConfigured));
      return;
    }
    setLoading(true);

    try {
      if (mode === "signup") {
        const emailRedirectTo = buildSignupConfirmationRedirect(window.location.origin, lang);
        if (!emailRedirectTo) {
          setError(said((_, say) => say(SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE)));
          return;
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // The plan chosen on /membership is remembered with the new account (never in the
            // confirmation link) so the confirmed visitor lands back on that page. Only the
            // membership path survives the allowlist; anything else is dropped.
            data: {
              full_name: fullName,
              ...(safeMembershipReturn(rawNext) ? { [MEMBERSHIP_NEXT_METADATA_KEY]: safeMembershipReturn(rawNext) } : {}),
            },
            emailRedirectTo,
          },
        });
        if (signUpError) {
          // Some provider failures can happen after an unconfirmed account was
          // created. Never expose that provider detail; offer the same recovery
          // path whether the account exists or not.
          applySignupFailureTransition(signUpError);
          return;
        }
        trackEvent("signup_complete", { mode: data.session ? "session" : "email_confirmation", ...(lang === "en" ? { lang } : {}) });
        if (!data.session) {
          setNotice(said((_, say) => say(SIGNUP_PENDING_MESSAGE)));
          setMode("signin");
          setConfirmationHelpOpen(true);
          setJustSignedUp(true);
          resendController.startCooldown(SIGNUP_CONFIRMATION_COOLDOWN_SECONDS);
          setPassword("");
          setConfirmPassword("");
          setShowPassword(false);
          setShowConfirmPassword(false);
          return;
        }
        navigateAfterAuthChange(destinationFor(lang, "signup", rawNext));
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        setError(said((_, say) => say(thaiAuthErrorMessage("signin", signInError))));
        // Keep every failed sign-in on the same recovery surface. Varying the
        // panel by provider error code would disclose an account's state.
        setConfirmationHelpOpen(true);
        return;
      }
      navigateAfterAuthChange(signInDestination);
    } catch {
      if (mode === "signup") {
        // A disconnected response cannot prove whether Auth created the
        // account before delivery failed. Use the same privacy-safe recovery
        // state as a returned provider error and never ask the visitor to
        // submit the password again.
        applySignupFailureTransition(null);
      } else {
        setError(said((words) => words.connectFailed));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    setError(null);
    setNotice(null);
    setConfirmationHelpOpen(true);
    if (!isSupabaseConfigured) {
      setError(said((words) => words.notConfigured));
      return;
    }
    if (!isPlausibleEmail(email)) {
      setError(said((words) => words.emailBeforeResend));
      return;
    }
    const result = await resendController.requestResend(
      () => resendSignupConfirmation(
        (credentials) => supabase.auth.resend(credentials),
        email,
        window.location.origin,
        lang,
      ),
    );

    if (result.outcome === "blocked") return;

    const feedback = signupConfirmationFeedback(result);
    if (feedback.presentation === "error") setError(said((_, say) => say(feedback.message)));
    else setNotice(said((_, say) => say(feedback.message)));
  };

  const [googleBusy, setGoogleBusy] = useState(false);
  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    if (!isSupabaseConfigured) {
      setError(said((words) => words.notConfigured));
      return;
    }
    setGoogleBusy(true);
    if (mode === "signup") trackEvent("signup_start", { source: "google", ...(lang === "en" ? { lang } : {}) });
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: buildOAuthRedirect(window.location.origin, lang, rawNext) },
      });
      if (oauthError) {
        setError(said((words) => words.googleFailed));
        setGoogleBusy(false);
      }
      // On success the browser leaves for Google; keep the button busy.
    } catch {
      setError(said((words) => words.googleFailed));
      setGoogleBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setNotice(null);
    if (!isSupabaseConfigured) {
      setError(said((words) => words.notConfigured));
      return;
    }
    if (!isPlausibleEmail(email)) {
      setError(said((words) => words.emailBeforeReset));
      return;
    }
    setResetting(true);
    try {
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}${lang === "en" ? "/en" : ""}/reset-password`,
      });
      setNotice(said((_, say) => say(PASSWORD_RESET_REQUEST_MESSAGE)));
    } catch {
      // Network/provider outcomes use the same accepted copy so this flow
      // cannot be used to enumerate accounts or SMTP delivery state.
      setNotice(said((_, say) => say(PASSWORD_RESET_REQUEST_MESSAGE)));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "1fr" }} className="kru-login-grid">
      <aside className="kru-login-brand" style={{ background: "var(--wash-hero)", padding: "var(--sp-9)", display: "none", flexDirection: "column", justifyContent: "center" }}>
        <BrandLogo href={t.homeHref} mascotSize={104} layout="stacked" className="kru-login-brand-logo" {...(t.homeLabel ? { ariaLabel: t.homeLabel } : {})} />
        <h2 style={{ marginTop: "var(--sp-4)", fontSize: "var(--fs-36)" }}>
          {t.brandLines[0]}
          <br />
          {t.brandLines[1]}
        </h2>
        <div style={{ display: "grid", gap: "var(--sp-4)", marginTop: "var(--sp-7)" }}>
          {t.points.map((p) => (
            <div key={p} style={{ display: "flex", alignItems: "center", gap: "var(--sp-4)", fontSize: "var(--fs-16)" }}>
              <CheckCircle2 size={20} style={{ color: "var(--purple-600)", flex: "0 0 auto" }} />
              <span>{p}</span>
            </div>
          ))}
        </div>
      </aside>

      <main style={{ padding: "var(--sp-7) var(--sp-5)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ width: "100%", maxWidth: 420, margin: "0 auto" }}>
          <BrandLogo href={t.homeHref} mascotSize={64} className="kru-login-form-brand" {...(t.homeLabel ? { ariaLabel: t.homeLabel } : {})} />
          <h1 style={{ fontSize: "var(--fs-30)" }}>{mode === "signin" ? t.signinTitle : t.signupTitle}</h1>
          <TrialInvite lang={lang} hideGuestAction />
          <p style={{ margin: "var(--sp-3) 0 var(--sp-6)", fontSize: "var(--fs-14)", color: "var(--text-muted)" }}>
            {mode === "signin" ? t.noAccount : t.haveAccount}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError(null);
                setNotice(null);
                setPassword("");
                setConfirmPassword("");
                setShowPassword(false);
                setShowConfirmPassword(false);
                setPasswordLengthError(null);
                setPasswordConfirmationError(null);
                setConfirmationHelpOpen(false);
                setJustSignedUp(false);
              }}
              style={{ color: "var(--purple-600)", fontWeight: "var(--fw-semibold)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
            >
              {mode === "signin" ? t.toSignup : t.toSignin}
            </button>
          </p>

          {notice && (
            <p role="status" aria-live="polite" style={{ fontSize: "var(--fs-14)", color: "var(--status-success-fg)", background: "var(--status-success-bg)", padding: "10px 14px", borderRadius: "var(--r-md)", marginBottom: "var(--sp-5)" }}>
              {notice[lang]}
            </p>
          )}
          {!isSupabaseConfigured && (
            <p role="status" style={{ fontSize: "var(--fs-14)", color: "var(--status-warning-fg)", background: "var(--status-warning-bg)", padding: "10px 14px", borderRadius: "var(--r-md)", marginBottom: "var(--sp-5)" }}>
              {t.notConfiguredBanner}
            </p>
          )}
          {error && (
            <p role="alert" style={{ fontSize: "var(--fs-14)", color: "var(--status-danger-fg)", background: "var(--status-danger-bg)", padding: "10px 14px", borderRadius: "var(--r-md)", marginBottom: "var(--sp-5)" }}>
              {error[lang]}
            </p>
          )}

          <Button
            type="button"
            variant="secondary"
            onClick={handleGoogle}
            loading={googleBusy}
            disabled={googleBusy}
            block
          >
            {/* Google's own "G" mark, served by Google for sign-in buttons (not redrawn here). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={GOOGLE_G_LOGO_URL}
              alt=""
              width={18}
              height={18}
              loading="eager"
              referrerPolicy="no-referrer"
              style={{ display: "inline-block", verticalAlign: "middle", marginRight: "var(--sp-3)", marginTop: -2 }}
            />
            {t.google}
          </Button>
          <div aria-hidden="true" style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)", margin: "var(--sp-5) 0", color: "var(--text-muted)", fontSize: "var(--fs-13)" }}>
            <span style={{ flex: 1, height: 1, background: "var(--border-subtle, #e5e7eb)" }} />
            <span>{t.orEmail}</span>
            <span style={{ flex: 1, height: 1, background: "var(--border-subtle, #e5e7eb)" }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "var(--sp-5)" }}>
            {mode === "signup" && (
              <Input label={t.nameLabel} icon={User} placeholder={t.namePlaceholder} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required />
            )}
            <Input label={t.emailLabel} type="email" icon={Mail} placeholder={t.emailPlaceholder} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            <div>
              <Input
                label={t.passwordLabel}
                type={showPassword ? "text" : "password"}
                icon={KeyRound}
                placeholder={mode === "signup" ? t.passwordSignupPlaceholder : t.passwordSigninPlaceholder}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordLengthError) setPasswordLengthError(null);
                  if (passwordConfirmationError) setPasswordConfirmationError(null);
                }}
                minLength={passwordMinLengthForAuthMode(mode)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                aria-invalid={passwordLengthError ? true : undefined}
                aria-describedby={passwordLengthError ? "signup-password-length-error" : undefined}
                trailing={<IconButton icon={showPassword ? EyeOff : Eye} label={showPassword ? t.hidePassword : t.showPassword} onClick={() => setShowPassword((v) => !v)} />}
              />
              {passwordLengthError && (
                <p id="signup-password-length-error" role="alert" style={{ marginTop: "var(--sp-2)", fontSize: "var(--fs-13)", color: "var(--status-danger-fg)" }}>
                  {passwordLengthError[lang]}
                </p>
              )}
            </div>
            {mode === "signup" && (
              <div>
                <Input
                  label={t.confirmLabel}
                  type={showConfirmPassword ? "text" : "password"}
                  icon={KeyRound}
                  placeholder={t.confirmPlaceholder}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordConfirmationError) setPasswordConfirmationError(null);
                  }}
                  minLength={passwordMinLengthForAuthMode(mode)}
                  autoComplete="new-password"
                  required
                  aria-invalid={passwordConfirmationError ? true : undefined}
                  aria-describedby={passwordConfirmationError ? "signup-password-confirmation-error" : undefined}
                  trailing={(
                    <IconButton
                      icon={showConfirmPassword ? EyeOff : Eye}
                      label={showConfirmPassword ? t.hideConfirm : t.showConfirm}
                      onClick={() => setShowConfirmPassword((v) => !v)}
                    />
                  )}
                />
                {passwordConfirmationError && (
                  <p id="signup-password-confirmation-error" role="alert" style={{ marginTop: "var(--sp-2)", fontSize: "var(--fs-13)", color: "var(--status-danger-fg)" }}>
                    {passwordConfirmationError[lang]}
                  </p>
                )}
              </div>
            )}
            {mode === "signin" && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--sp-3)", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmationHelpOpen(true);
                    setError(null);
                    setNotice(null);
                  }}
                  style={{ minHeight: "var(--tap-min)", color: "var(--purple-600)", fontSize: "var(--fs-14)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                >
                  {t.notConfirmed}
                </button>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetting}
                  style={{ minHeight: "var(--tap-min)", color: "var(--purple-600)", fontSize: "var(--fs-14)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                >
                  {resetting ? t.sending : t.forgotPassword}
                </button>
              </div>
            )}
            <Button size="lg" block loading={loading} disabled={!isSupabaseConfigured} type="submit">
              {mode === "signin" ? t.submitSignin : t.submitSignup}
            </Button>
          </form>

          {confirmationHelpOpen && (
            <div style={{ marginTop: "var(--sp-5)", padding: "var(--sp-4)", border: "1px solid var(--border-subtle)", borderRadius: "var(--r-md)", background: "var(--surface-brand-wash)" }}>
              <p style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-semibold)" }}>
                {justSignedUp ? t.checkEmailTitle : t.noEmailTitle}
              </p>
              <CheckEmailGuide email={email} lang={lang} />
              <p style={{ margin: "0 0 var(--sp-4)", fontSize: "var(--fs-13)", color: "var(--text-muted)" }}>
                {t.resendHint}
              </p>
              <Button
                type="button"
                variant="soft"
                size="sm"
                block
                loading={resendingConfirmation}
                disabled={!isSupabaseConfigured || !canResendSignupConfirmation(resendCooldown, resendingConfirmation)}
                onClick={handleResendConfirmation}
              >
                {resendCooldown > 0 ? t.resendIn(resendCooldown) : t.resend}
              </Button>
              <p style={{ marginTop: "var(--sp-3)", fontSize: "var(--fs-13)", color: "var(--text-muted)" }}>
                {t.contactBefore}{" "}
                <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" style={{ color: "var(--purple-600)", fontWeight: "var(--fw-semibold)" }}>
                  LINE Official Account
                </a>
              </p>
            </div>
          )}
          {t.legal && (
            <p style={{ marginTop: "var(--sp-6)", fontSize: "var(--fs-13)", color: "var(--text-muted)", textAlign: "center" }}>
              {mode === "signup" ? t.legal.before : t.legal.signinBefore}
              <Link href={lang === "en" ? "/en/terms" : "/terms"}>{t.legal.terms}</Link>
              {mode === "signup" ? t.legal.and : t.legal.signinAnd}
              <Link href={lang === "en" ? "/en/privacy" : "/privacy"}>{t.legal.privacy}</Link>
              {mode === "signup" ? "." : ""}
              {" · "}<LangButton to="th" inPlace className="kru-login-langlink">{t.legal.thai}</LangButton>
            </p>
          )}
          {t.englishLink && (
            <p style={{ marginTop: "var(--sp-6)", fontSize: "var(--fs-13)", color: "var(--text-muted)", textAlign: "center" }}>
              <LangButton to="en" inPlace className="kru-login-langlink">{t.englishLink}</LangButton>
            </p>
          )}
        </div>
      </main>
      <style>{`
        .kru-login-langlink { padding: 0; border: 0; background: none; font: inherit; color: var(--text-link); cursor: pointer; }
        .kru-login-langlink:hover { text-decoration: underline; }
        .kru-login-langlink:disabled { opacity: .6; cursor: default; }
        .kru-login-form-brand { margin: 0 auto var(--sp-7); }
        .kru-login-brand-logo .kru-brand-logo__copy strong { font-size: var(--fs-30); }
        @media (min-width: 900px) {
          .kru-login-grid { grid-template-columns: 1fr 1fr !important; }
          .kru-login-brand { display: flex !important; }
          .kru-login-form-brand { display: none; }
        }
      `}</style>
    </div>
  );
}
