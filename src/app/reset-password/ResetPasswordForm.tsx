"use client";

import { navigateAfterAuthChange } from "@/lib/authNavigation";
import { ENGLISH_MEMBER_HOME, MEMBER_HOME } from "@/lib/authReturnPath";
import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { Button, Input } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  PASSWORD_MIN_LENGTH,
  validateNewPasswordLength,
} from "@/lib/passwordPolicy";
import { authMessage, authText } from "@/lib/authText";
import type { LiveLang } from "@/lib/liveQuizText";
import { rememberLiveLang } from "@/lib/useLiveLang";
import {
  RECOVERY_LINK_ERROR_MESSAGE,
  RECOVERY_PASSWORD_ERROR_MESSAGE,
  scrubRecoverySecrets,
  updateRecoveryPassword,
  verifyRecoveryCredential,
} from "./recovery";

/** This page's own messages, in English (the shared ones are in authText). */
const EN_RECOVERY_MESSAGES: ReadonlyMap<string, string> = new Map([
  [RECOVERY_LINK_ERROR_MESSAGE, "This link has expired or was already used. Please ask for a new link on the sign-in page."],
  [RECOVERY_PASSWORD_ERROR_MESSAGE, "We couldn't save the new password. Please try again or ask for a new link."],
]);

export function LoadingSpinner() {
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <span className="kru-spin" aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 999, border: "3px solid var(--border-subtle)", borderTopColor: "var(--brand)" }} />
    </div>
  );
}

type Stage = "confirm" | "verifying" | "verified" | "error";

/** Set a new password. /reset-password is Thai; /en/reset-password is the same form in English (ขั้น 5). */
export function ResetPasswordForm({ lang = "th" }: { lang?: LiveLang }) {
  const t = authText(lang).reset;
  const say = (message: string) => authMessage(lang, message, EN_RECOVERY_MESSAGES);
  const searchParams = useSearchParams();
  useEffect(() => {
    // "Make your own" (/app/live), where an English member lands next, follows this page's language.
    if (lang === "en") rememberLiveLang("en");
  }, [lang]);
  const supabase = useMemo(() => createClient(), []);
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const [stage, setStage] = useState<Stage>(tokenHash || code ? "confirm" : "error");
  const [error, setError] = useState<string | null>(
    tokenHash || code ? null : t.badLink
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Verification only runs after an explicit human click, never automatically on
  // page load — the Supabase recovery link is single-use, and if the page
  // verified it on mount, an email client's automated link-prescan (which
  // fetches the URL to check it's safe) would silently burn the token before
  // the person ever clicks it, showing "otp_expired" on their real attempt.
  const handleConfirmLink = async () => {
    setStage("verifying");
    setError(null);
    const result = await verifyRecoveryCredential(supabase.auth, tokenHash, code);
    scrubRecoverySecrets(window.history, lang === "en" ? "/en/reset-password" : "/reset-password");
    if (!result.ok) {
      setPassword("");
      setConfirmPassword("");
      setError(say(result.message));
      setStage("error");
      return;
    }
    setStage("verified");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const passwordLengthError = validateNewPasswordLength(password);
    if (passwordLengthError) {
      setError(say(passwordLengthError));
      return;
    }
    if (password !== confirmPassword) {
      setError(t.mismatch);
      return;
    }
    const result = await updateRecoveryPassword(supabase.auth, password, setLoading);
    if (result.clearPasswords) {
      setPassword("");
      setConfirmPassword("");
    }
    if (!result.ok) {
      setError(say(result.message));
      return;
    }
    setDone(true);
    window.setTimeout(() => {
      navigateAfterAuthChange(lang === "en" ? ENGLISH_MEMBER_HOME : MEMBER_HOME);
    }, 1500);
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "var(--sp-5)" }}>
      <Mascot size={56} decorative={lang === "en"} />
      <div style={{ width: "100%", maxWidth: 420, marginTop: "var(--sp-6)" }}>
        <h1 style={{ fontSize: "var(--fs-30)", textAlign: "center" }}>{t.title}</h1>

        {error && (
          <p id="reset-password-error" role="alert" style={{ marginTop: "var(--sp-5)", fontSize: "var(--fs-14)", color: "var(--status-danger-fg)", background: "var(--status-danger-bg)", padding: "10px 14px", borderRadius: "var(--r-md)" }}>
            {error}
          </p>
        )}
        {done && (
          <p style={{ marginTop: "var(--sp-5)", fontSize: "var(--fs-14)", color: "var(--status-success-fg)", background: "var(--status-success-bg)", padding: "10px 14px", borderRadius: "var(--r-md)" }}>
            {t.done}
          </p>
        )}

        {stage === "confirm" && (
          <div style={{ marginTop: "var(--sp-6)" }}>
            <p style={{ fontSize: "var(--fs-14)", color: "var(--text-muted)", marginBottom: "var(--sp-5)" }}>{t.confirmHint}</p>
            <Button size="lg" block icon={ShieldCheck} onClick={handleConfirmLink}>
              {t.confirmButton}
            </Button>
          </div>
        )}

        {stage === "verifying" && (
          <div style={{ marginTop: "var(--sp-8)", display: "grid", placeItems: "center" }}>
            <span className="kru-spin" aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 999, border: "3px solid var(--border-subtle)", borderTopColor: "var(--brand)" }} />
          </div>
        )}

        {stage === "verified" && !done && (
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "var(--sp-5)", marginTop: "var(--sp-6)" }}>
            <Input label={t.newPassword} type="password" icon={KeyRound} placeholder={authText(lang).passwordSignupPlaceholder} value={password} onChange={(e) => setPassword(e.target.value)} minLength={PASSWORD_MIN_LENGTH} autoComplete="new-password" required aria-invalid={error ? true : undefined} aria-describedby={error ? "reset-password-error" : undefined} />
            <Input label={t.confirmNewPassword} type="password" icon={KeyRound} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={PASSWORD_MIN_LENGTH} autoComplete="new-password" required aria-invalid={error ? true : undefined} aria-describedby={error ? "reset-password-error" : undefined} />
            <Button size="lg" block loading={loading} type="submit">
              {t.save}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
