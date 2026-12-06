import type { LiveLang } from "@/lib/liveQuizText";
import { CHECK_EMAIL_TIPS, CONFIRMATION_EMAIL_SENDER, type CheckEmailTip } from "@/lib/checkEmailGuide";
import { PASSWORD_MIN_LENGTH, PASSWORD_MIN_LENGTH_HINT, PASSWORD_MIN_LENGTH_MESSAGE } from "@/lib/passwordPolicy";
import { SIGNUP_PASSWORD_MISMATCH_MESSAGE } from "@/lib/signupConfirmation";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES,
  GENERIC_AUTH_MESSAGES,
  PASSWORD_RESET_REQUEST_MESSAGE,
  RESEND_CONFIRMATION_SUCCESS_MESSAGE,
  RESEND_CONFIRMATION_UNAVAILABLE_MESSAGE,
  SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE,
  SIGNUP_PENDING_MESSAGE,
} from "@/lib/signupEmailConfirmation";

/*
 * Wording of the sign-in / sign-up and set-a-new-password pages in Thai (/login, /reset-password)
 * and English (/en/login, /en/reset-password) (ครูเลือก 5 ธ.ค.: ใช้ได้ทั่วโลก ขั้น 5).
 * The Thai wording is the pages' wording before this change, word for word.
 */

export interface AuthText {
  homeHref: string;
  /** The logo's label; null keeps the logo's own (Thai) label. */
  homeLabel: string | null;
  loading: string;
  brandLines: [string, string];
  points: string[];
  confirmationLinkFailed: string;
  notConfigured: string;
  notConfiguredBanner: string;
  connectFailed: string;
  emailBeforeResend: string;
  emailBeforeReset: string;
  signinTitle: string;
  signupTitle: string;
  noAccount: string;
  haveAccount: string;
  toSignup: string;
  toSignin: string;
  google: string;
  googleFailed: string;
  orEmail: string;
  nameLabel: string;
  namePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordSignupPlaceholder: string;
  passwordSigninPlaceholder: string;
  hidePassword: string;
  showPassword: string;
  confirmLabel: string;
  confirmPlaceholder: string;
  hideConfirm: string;
  showConfirm: string;
  notConfirmed: string;
  sending: string;
  forgotPassword: string;
  submitSignin: string;
  submitSignup: string;
  checkEmailTitle: string;
  noEmailTitle: string;
  resendHint: string;
  resendIn: (seconds: number) => string;
  resend: string;
  contactBefore: string;
  /** English only: the line under the form with the terms, privacy and Thai links. */
  legal: { before: string; terms: string; and: string; privacy: string; thai: string; signinBefore: string; signinAnd: string } | null;
  /** Thai only: the "English" link under the form (the English page has its Thai link in `legal`). */
  englishLink: string | null;
  checkEmail: { sentTo: string; tips: readonly CheckEmailTip[] };
  reset: {
    title: string;
    badLink: string;
    mismatch: string;
    done: string;
    confirmHint: string;
    confirmButton: string;
    newPassword: string;
    confirmNewPassword: string;
    save: string;
  };
}

const TH: AuthText = {
  homeHref: "/",
  homeLabel: null,
  loading: "กำลังโหลด...",
  brandLines: ["ครูมีงานเยอะพออยู่แล้ว", "ให้ครูอรรี่ช่วย"],
  points: [
    "สื่อพร้อมสอนภาษาไทย ใช้ได้ทันที ไม่ต้องทำเอง",
    "เทมเพลต Google Sheets/Docs/Slides และฟอร์มพร้อมใช้งาน",
    "เครื่องมือในห้องเรียน จับเวลา สุ่มชื่อ จับกลุ่ม",
  ],
  confirmationLinkFailed:
    "ลิงก์ยืนยันอีเมลนี้เปิดไม่สำเร็จ ถ้าคุณกดลิงก์ในอีเมลแล้ว ลองเข้าสู่ระบบด้วยอีเมลและรหัสผ่านที่สมัครไว้ได้เลย หากยังเข้าไม่ได้ ให้กรอกอีเมลแล้วส่งอีเมลยืนยันอีกครั้ง",
  notConfigured: "ระบบสมาชิกยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
  notConfiguredBanner: "ระบบสมาชิกยังไม่พร้อมใช้งาน กรุณากลับมาใหม่ภายหลัง",
  connectFailed: "เชื่อมต่อระบบสมาชิกไม่สำเร็จ กรุณาลองอีกครั้ง",
  emailBeforeResend: "กรอกอีเมลให้ถูกต้องก่อนส่งอีเมลยืนยัน",
  emailBeforeReset: "กรอกอีเมลให้ถูกต้องก่อนกดลืมรหัสผ่าน",
  signinTitle: "เข้าสู่ระบบ",
  signupTitle: "สมัครสมาชิกครู",
  noAccount: "ยังไม่มีบัญชี? ",
  haveAccount: "มีบัญชีอยู่แล้ว? ",
  toSignup: "สมัครสมาชิก",
  toSignin: "เข้าสู่ระบบ",
  google: "ดำเนินการต่อด้วย Google",
  googleFailed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง หรือใช้อีเมลและรหัสผ่านแทน",
  orEmail: "หรือใช้อีเมล",
  nameLabel: "ชื่อ-นามสกุล",
  namePlaceholder: "ครูนภา ใจดี",
  emailLabel: "อีเมล",
  emailPlaceholder: "napha@school.ac.th",
  passwordLabel: "รหัสผ่าน",
  passwordSignupPlaceholder: PASSWORD_MIN_LENGTH_HINT,
  passwordSigninPlaceholder: "กรอกรหัสผ่าน",
  hidePassword: "ซ่อนรหัสผ่าน",
  showPassword: "แสดงรหัสผ่าน",
  confirmLabel: "ยืนยันรหัสผ่าน",
  confirmPlaceholder: "กรอกรหัสผ่านเดิมอีกครั้ง",
  hideConfirm: "ซ่อนรหัสผ่านในช่องยืนยัน",
  showConfirm: "แสดงรหัสผ่านในช่องยืนยัน",
  notConfirmed: "ยังไม่ได้ยืนยันอีเมล?",
  sending: "กำลังส่ง...",
  forgotPassword: "ลืมรหัสผ่าน?",
  submitSignin: "เข้าสู่ระบบ",
  submitSignup: "สมัครสมาชิก",
  checkEmailTitle: "📬 เช็กอีเมลของคุณ เพื่อยืนยันก่อนเข้าสู่ระบบ",
  noEmailTitle: "ยังไม่ได้รับอีเมลยืนยัน?",
  resendHint: "กรอกอีเมลด้านบน แล้วลองส่งใหม่ได้โดยไม่ต้องสมัครซ้ำ",
  resendIn: (seconds) => `ส่งใหม่ได้ใน ${seconds} วินาที`,
  resend: "ส่งอีเมลยืนยันอีกครั้ง",
  contactBefore: "หากยังไม่ได้รับอีเมล กรุณาติดต่อทีมงานทาง",
  legal: null,
  englishLink: "English",
  checkEmail: { sentTo: "ลิงก์ยืนยันส่งไปที่", tips: CHECK_EMAIL_TIPS },
  reset: {
    title: "ตั้งรหัสผ่านใหม่",
    badLink: "ลิงก์ไม่ถูกต้อง กรุณาขอลิงก์ใหม่จากหน้าเข้าสู่ระบบ",
    mismatch: "รหัสผ่านทั้งสองช่องไม่ตรงกัน",
    done: "ตั้งรหัสผ่านใหม่สำเร็จ กำลังพาไปหน้าแอป...",
    confirmHint: "กดยืนยันเพื่อดำเนินการตั้งรหัสผ่านใหม่",
    confirmButton: "ยืนยันลิงก์",
    newPassword: "รหัสผ่านใหม่",
    confirmNewPassword: "ยืนยันรหัสผ่านใหม่",
    save: "บันทึกรหัสผ่านใหม่",
  },
};

const EN: AuthText = {
  homeHref: "/en",
  homeLabel: "KruAorry home",
  loading: "Loading...",
  brandLines: ["Teachers have enough to do.", "Let KruAorry help."],
  points: [
    "Make your own quiz games and play them live with your class",
    "Free games from other teachers, ready to play on the board",
    "Print any game as a worksheet",
  ],
  confirmationLinkFailed:
    "This confirmation link didn't open. If you already pressed the link in the email, try signing in with the email and password you signed up with. If you still can't sign in, enter your email and send the confirmation email again.",
  notConfigured: "Sign-in isn't available right now. Please contact us.",
  notConfiguredBanner: "Sign-in isn't available right now. Please come back later.",
  connectFailed: "We couldn't connect. Please try again.",
  emailBeforeResend: "Enter a valid email before sending the confirmation email.",
  emailBeforeReset: "Enter a valid email before pressing \"Forgot password?\".",
  signinTitle: "Sign in",
  signupTitle: "Create a free teacher account",
  noAccount: "No account yet? ",
  haveAccount: "Already have an account? ",
  toSignup: "Sign up",
  toSignin: "Sign in",
  google: "Continue with Google",
  googleFailed: "Google sign-in didn't work. Try again, or use your email and password.",
  orEmail: "or use email",
  nameLabel: "Full name",
  namePlaceholder: "Jane Smith",
  emailLabel: "Email",
  emailPlaceholder: "jane@school.edu",
  passwordLabel: "Password",
  passwordSignupPlaceholder: `At least ${PASSWORD_MIN_LENGTH} characters`,
  passwordSigninPlaceholder: "Enter your password",
  hidePassword: "Hide password",
  showPassword: "Show password",
  confirmLabel: "Confirm password",
  confirmPlaceholder: "Enter the same password again",
  hideConfirm: "Hide the confirmed password",
  showConfirm: "Show the confirmed password",
  notConfirmed: "Email not confirmed?",
  sending: "Sending...",
  forgotPassword: "Forgot password?",
  submitSignin: "Sign in",
  submitSignup: "Sign up",
  checkEmailTitle: "📬 Check your email to confirm your account before signing in",
  noEmailTitle: "Didn't get the confirmation email?",
  resendHint: "Enter your email above and send it again. No need to sign up again.",
  resendIn: (seconds) => `Send again in ${seconds} seconds`,
  resend: "Send the confirmation email again",
  contactBefore: "Still no email? Contact us on",
  legal: { before: "By signing up you agree to the ", terms: "Terms of Use", and: " and the ", privacy: "Privacy Policy", thai: "ภาษาไทย", signinBefore: "", signinAnd: " · " },
  englishLink: null,
  checkEmail: {
    sentTo: "The confirmation link was sent to",
    tips: [
      {
        title: "Your inbox",
        detail: `Look for an email from ${CONFIRMATION_EMAIL_SENDER} with "KruAorry.com" in the subject (it may start in Thai), then press the purple button.`,
      },
      { title: "Gmail", detail: 'Check the "Promotions" or "Updates" tab and the "Spam" folder.' },
      { title: "Hotmail / Outlook / iCloud", detail: 'Check the "Junk" folder.' },
      { title: "Not there after 5 minutes?", detail: "Check that the email is spelled right, then send the confirmation email again below." },
    ],
  },
  reset: {
    title: "Set a new password",
    badLink: "This link isn't valid. Please ask for a new link on the sign-in page.",
    mismatch: "The two passwords don't match.",
    done: "Your new password is saved. Taking you to the app...",
    confirmHint: "Press confirm to set a new password.",
    confirmButton: "Confirm the link",
    newPassword: "New password",
    confirmNewPassword: "Confirm the new password",
    save: "Save the new password",
  },
};

export function authText(lang: LiveLang): AuthText {
  return lang === "en" ? EN : TH;
}

/**
 * Messages that come from the shared sign-up / sign-in / reset code are written in Thai. The
 * English pages show each of them in English; anything unknown gets a plain generic line.
 */
const EN_MESSAGES: ReadonlyMap<string, string> = new Map<string, string>([
  [SIGNUP_PENDING_MESSAGE, "Thanks! If this email can be used to sign up, we'll send a confirmation link. Please check your inbox and spam folder."],
  [SIGNUP_CONFIRMATION_LINK_UNAVAILABLE_MESSAGE, "We couldn't prepare the confirmation link. Please try again later or contact us."],
  [RESEND_CONFIRMATION_SUCCESS_MESSAGE, "If this email has an account waiting to be confirmed, we'll send the confirmation email again. Please check your inbox and spam folder."],
  [RESEND_CONFIRMATION_UNAVAILABLE_MESSAGE, "We can't send the confirmation email right now. Please try again later or contact us."],
  [PASSWORD_RESET_REQUEST_MESSAGE, "If this email has an account, we'll send a link to set a new password. Please check your inbox and spam folder."],
  [AUTH_RATE_LIMIT_MESSAGE, "Too many requests. Please wait a little and try again."],
  [GENERIC_AUTH_MESSAGES.signin, "Wrong email or password, or the email hasn't been confirmed yet."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.weak_password, "This password isn't strong enough. Please use a longer password that is harder to guess."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.email_address_invalid, "This email doesn't look right. Please check it and try again."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.validation_failed, "Some details aren't right yet. Please check what you entered and try again."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.captcha_failed, "The security check didn't pass. Please try again."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.signup_disabled, "New sign-ups are paused for now. Please contact us."],
  [DEFINITIVE_PRE_ACCOUNT_SIGNUP_MESSAGES.email_provider_disabled, "Signing up with email isn't available right now. Please contact us."],
  [PASSWORD_MIN_LENGTH_MESSAGE, `Your password needs at least ${PASSWORD_MIN_LENGTH} characters.`],
  [SIGNUP_PASSWORD_MISMATCH_MESSAGE, "The two passwords don't match."],
]);

export const EN_GENERIC_AUTH_ERROR = "Something went wrong. Please try again.";

/** Adds the set-a-new-password page's own messages (kept next to that page) to the English table. */
export function authMessage(lang: LiveLang, message: string, extra?: ReadonlyMap<string, string>): string {
  if (lang === "th") return message;
  return EN_MESSAGES.get(message) ?? extra?.get(message) ?? EN_GENERIC_AUTH_ERROR;
}

/** For tests: every Thai message the shared auth code can show. */
export const TRANSLATED_AUTH_MESSAGES: readonly string[] = [...EN_MESSAGES.keys()];
