"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { Button, IconButton, Input } from "@/components/ui";
import { changeMemberPassword } from "@/lib/accountPassword";
import { PASSWORD_MIN_LENGTH, PASSWORD_MIN_LENGTH_HINT } from "@/lib/passwordPolicy";
import { authMessage } from "@/lib/authText";

type Props = {
  supabase: SupabaseClient;
  email: string;
  disabled?: boolean;
  /** "en" on the English member area (/en/app, เว็บ 2 ภาษา). */
  lang?: "th" | "en";
};

const PASSWORD_TH = {
  changed: "เปลี่ยนรหัสผ่านแล้ว",
  title: "เปลี่ยนรหัสผ่าน",
  lead: "ตรวจรหัสผ่านปัจจุบันก่อน และคงการเข้าระบบในอุปกรณ์นี้ไว้",
  current: "รหัสผ่านปัจจุบัน",
  hideCurrent: "ซ่อนรหัสผ่านปัจจุบัน",
  showCurrent: "แสดงรหัสผ่านปัจจุบัน",
  next: "รหัสผ่านใหม่",
  minHint: PASSWORD_MIN_LENGTH_HINT,
  hideNext: "ซ่อนรหัสผ่านใหม่",
  showNext: "แสดงรหัสผ่านใหม่",
  confirm: "ยืนยันรหัสผ่านใหม่",
  hideConfirm: "ซ่อนรหัสผ่านในช่องยืนยัน",
  showConfirm: "แสดงรหัสผ่านในช่องยืนยัน",
  submit: "เปลี่ยนรหัสผ่าน",
};

const PASSWORD_EN: typeof PASSWORD_TH = {
  changed: "Password changed.",
  title: "Change password",
  lead: "We check your current password first, and you stay signed in on this device.",
  current: "Current password",
  hideCurrent: "Hide current password",
  showCurrent: "Show current password",
  next: "New password",
  minHint: `At least ${PASSWORD_MIN_LENGTH} characters`,
  hideNext: "Hide new password",
  showNext: "Show new password",
  confirm: "Confirm new password",
  hideConfirm: "Hide the confirmed password",
  showConfirm: "Show the confirmed password",
  submit: "Change password",
};

export function ChangePasswordCard({ supabase, email, disabled = false, lang = "th" }: Props) {
  const T = lang === "en" ? PASSWORD_EN : PASSWORD_TH;
  // Messages from the shared password helper are Thai; English pages show the English ones.
  const say = (message: string | null) => (message && lang === "en" ? authMessage("en", message) : message);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept as said by the helper (Thai) and as "changed", then put in the language on screen,
  // so a message already showing follows the in-place ไทย | English switch.
  const [changed, setChanged] = useState(false);

  const clearFeedback = () => {
    setError(null);
    setChanged(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || disabled) return;

    clearFeedback();
    setSaving(true);
    const result = await changeMemberPassword(supabase.auth, email, {
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setSaving(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setChanged(true);
    setError(result.warning);
  };

  const describedBy = error ? "change-password-error" : undefined;

  return (
    <section className="kru-change-password" aria-labelledby="change-password-heading">
      <div>
        <h2 id="change-password-heading">{T.title}</h2>
        <p>{T.lead}</p>
      </div>

      <form onSubmit={handleSubmit} className="kru-change-password__form">
        <Input
          label={T.current}
          type={showCurrentPassword ? "text" : "password"}
          icon={KeyRound}
          value={currentPassword}
          onChange={(event) => {
            setCurrentPassword(event.target.value);
            clearFeedback();
          }}
          autoComplete="current-password"
          required
          disabled={saving || disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          trailing={(
            <IconButton
              icon={showCurrentPassword ? EyeOff : Eye}
              label={showCurrentPassword ? T.hideCurrent : T.showCurrent}
              onClick={() => setShowCurrentPassword((visible) => !visible)}
              disabled={saving || disabled}
            />
          )}
        />
        <Input
          label={T.next}
          type={showNewPassword ? "text" : "password"}
          icon={KeyRound}
          placeholder={T.minHint}
          value={newPassword}
          onChange={(event) => {
            setNewPassword(event.target.value);
            clearFeedback();
          }}
          minLength={PASSWORD_MIN_LENGTH}
          autoComplete="new-password"
          required
          disabled={saving || disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          trailing={(
            <IconButton
              icon={showNewPassword ? EyeOff : Eye}
              label={showNewPassword ? T.hideNext : T.showNext}
              onClick={() => setShowNewPassword((visible) => !visible)}
              disabled={saving || disabled}
            />
          )}
        />
        <Input
          label={T.confirm}
          type={showConfirmPassword ? "text" : "password"}
          icon={KeyRound}
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            clearFeedback();
          }}
          minLength={PASSWORD_MIN_LENGTH}
          autoComplete="new-password"
          required
          disabled={saving || disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          trailing={(
            <IconButton
              icon={showConfirmPassword ? EyeOff : Eye}
              label={showConfirmPassword ? T.hideConfirm : T.showConfirm}
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              disabled={saving || disabled}
            />
          )}
        />

        {error && <p id="change-password-error" role="alert" aria-live="assertive" className="kru-change-password__error">{say(error)}</p>}
        {changed && <p role="status" aria-live="polite" className="kru-change-password__success">{T.changed}</p>}

        <Button type="submit" loading={saving} disabled={disabled}>
          {T.submit}
        </Button>
      </form>

      <style jsx>{`
        .kru-change-password { padding: var(--sp-6); border: 1px solid var(--border-subtle); border-radius: var(--r-card); background: var(--surface-card); box-shadow: var(--shadow-xs); display: grid; gap: var(--sp-5); }
        .kru-change-password h2 { font-size: var(--fs-18); }
        .kru-change-password > div > p { margin-top: var(--sp-2); color: var(--text-muted); font-size: var(--fs-14); line-height: var(--lh-relaxed); }
        .kru-change-password__form { display: grid; gap: var(--sp-5); }
        .kru-change-password__form :global(.kru-btn) { width: fit-content; }
        .kru-change-password__error, .kru-change-password__success { padding: var(--sp-4); border-radius: var(--r-md); }
        .kru-change-password__error { background: var(--status-danger-bg); color: var(--status-danger-fg); }
        .kru-change-password__success { background: var(--status-success-bg); color: var(--status-success-fg); }
        @media (max-width: 560px) {
          .kru-change-password__form :global(.kru-btn) { width: 100%; }
        }
      `}</style>
    </section>
  );
}
