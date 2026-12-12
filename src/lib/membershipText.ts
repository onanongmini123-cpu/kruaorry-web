import type { UpgradeRequest } from "@/lib/data";
import type { MemberSubscription } from "@/lib/memberAccount";
import { MEMBERSHIP_CHECK_LABEL_EN, failedMembershipChecksMessage, planCheckLabel, type MembershipCheckKey } from "@/lib/membershipChecks";
import { formatThaiDate, isTestCleanupReason, resolvedStatusCopy } from "@/lib/membershipCopy";
import { founderApplicationConversionConfirmation, membershipDisplayError, membershipPlanChangeConfirmation, type MembershipJourneyPlanId } from "@/lib/membershipJourney";
import {
  PLAN_CARD_COPY,
  START_HINT,
  TEACHER_BILLING_OPTIONS,
  TRIAL_BUTTON_LABEL,
  TRIAL_HINT,
  TRIAL_SIGNED_OUT_HINT,
  membershipPlanWithInterval,
  planBenefitLines,
  trialUnavailableMessage,
  type MembershipBillingInterval,
} from "@/lib/membershipPlanCopy";
import { MEMBERSHIP_SCHEMA_UNAVAILABLE_MESSAGE } from "@/lib/membershipSchemaReadiness";
import { MEMBERSHIP_STEPS } from "@/lib/membershipSteps";
import { planDisplayName } from "@/lib/planDisplay";
import { TRIAL_NUDGE_BUTTON, trialNudgeCopy, type TrialNudge } from "@/lib/trialNudge";
import type { SiteLang } from "@/lib/siteLang";

/*
 * Words of the membership page (/membership; ครูเลือก 6 ธ.ค.: หน้าสมัครอังกฤษ = ขั้นตอนเดียวกับหน้าไทย
 * ทุกอย่าง รวมราคาบาท). The same wizard in both languages: the same steps, plans, amounts in baht and
 * payment by transfer to a Thai account. Thai words are the ones the page always had (the Thai
 * helpers below simply call the existing Thai functions); English is a translation. Amounts in
 * English are written from the same numbers (a test checks every English price line has exactly
 * the numbers of its Thai line).
 */

const TH = {
  dateLocale: "th-TH",
  numberLocale: "th-TH",
  baht: (n: number) => `${n.toLocaleString("th-TH")} บาท`,
  backToResource: "กลับไปเปิดสื่อ",
  goToLibrary: "ไปที่คลังสื่อ",
  founderRenewOrTeacher: "กรุณาต่ออายุ 599 บาท/ปี หรือเลือก Teacher Pro",
  founderRenewOnly: "สื่อนี้รองรับเฉพาะสิทธิ์ Founder เดิม กรุณาใช้ขั้นตอนต่ออายุ 599 บาท/ปี",
  confirmTrial: "เริ่มทดลอง Teacher Pro ฟรี 7 วันเลยไหม?\n\nใช้ได้ทุกอย่างเหมือนสมาชิก ไม่ต้องโอนเงิน ครบ 7 วันกลับเป็นบัญชีฟรีเอง และได้ครั้งเดียวต่อบัญชี",
  trialFailed: "เริ่มทดลองใช้ไม่สำเร็จ กรุณาลองใหม่",
  founderChecksBlocked: "ยังตรวจสอบประวัติ Founder หรือจำนวนสิทธิ์ไม่ได้ จึงยังไม่รับใบสมัครหรือการชำระ กรุณาลองตรวจสอบอีกครั้ง",
  statusUnknownNoResend: "ยังตรวจสอบสถานะสมาชิกไม่ได้ จึงปิดการส่งใบสมัครซ้ำชั่วคราว กรุณาลองใหม่",
  pendingExists: "มีใบสมัครที่รอดำเนินการอยู่แล้ว กรุณาใช้เลขอ้างอิงเดิม",
  founderUsed299: (alternative: string) => `บัญชีนี้เคยได้รับสิทธิ์ Founder ปีแรก 299 บาทแล้ว ${alternative}`,
  alreadyMember: "บัญชีนี้มีสิทธิ์สมาชิกที่ใช้งานอยู่แล้ว ไม่จำเป็นต้องส่งใบสมัครซ้ำ",
  founderSeatsUnknown: "ยังตรวจสอบจำนวนสิทธิ์ Founder ไม่ได้ จึงปิดการส่งใบสมัครชั่วคราว",
  founderFullChooseTeacher: "สิทธิ์ Founder ครบแล้ว กรุณาเลือกแพ็ก Teacher Pro 699 บาท/ปี",
  founderFullTeacherCannot: "สิทธิ์ Founder ครบแล้ว และ Teacher Pro ไม่สามารถเปิดสื่อรายการนี้ได้",
  latestUnknownNoResend: "ยังตรวจสอบใบสมัครล่าสุดไม่ได้ กรุณาอย่าส่งซ้ำและลองใหม่",
  founderUsed: (alternative: string) => `บัญชีนี้เคยได้รับสิทธิ์ Founder ปีแรกแล้ว ${alternative}`,
  applyFailed: "ส่งใบสมัครไม่สำเร็จ กรุณาลองอีกครั้ง",
  latestUnknownNoChange: "ยังตรวจสอบใบสมัครล่าสุดไม่ได้ จึงปิดการเปลี่ยนแพ็กชั่วคราว",
  teacherCannotUnlock: "สื่อนี้ไม่รองรับแพ็ก Teacher Pro จึงไม่สามารถเปลี่ยนใบสมัครเป็น Teacher Pro เพื่อปลดล็อกรายการนี้",
  changeFailed: (reason: string) => `เปลี่ยนแพ็กไม่สำเร็จ: ${reason}`,
  noApplicationReturned: "ระบบไม่ได้ส่งข้อมูลใบสมัครกลับมา",
  copyReferenceFailed: "คัดลอกเลขอ้างอิงไม่สำเร็จ กรุณาแตะค้างที่เลขแล้วคัดลอกด้วยตนเอง",
  lineOpenedWithMessage: "กำลังเปิด LINE — ข้อความถูกเตรียมไว้ในแชตแล้ว แนบรูปสลิปแล้วกดส่ง",
  copyMessageFailed: "คัดลอกข้อความไม่สำเร็จ แตะค้างที่ข้อความด้านล่างเพื่อคัดลอก แล้ววางในแชต",
  openingLine: "กำลังเปิด LINE…",
  messageCopied: "คัดลอกข้อความแล้ว วางในแชตได้เลย",
  blocked: {
    memberStatus: "ยังตรวจสอบสิทธิ์สมาชิกไม่ได้",
    applications: "ยังตรวจสอบใบสมัครล่าสุดไม่ได้",
    founderChecks: "ยังตรวจสอบประวัติ Founder หรือจำนวนสิทธิ์ไม่ได้",
    resourceChecking: "กำลังตรวจสอบแพ็กที่ใช้เปิดสื่อนี้",
    planMismatch: (plan: string) => `ใบสมัคร ${plan} นี้ไม่สามารถเปิดสื่อที่เลือกได้`,
    noSellablePlan: "สื่อนี้ไม่มีแพ็กที่เปิดจำหน่ายรองรับ",
    founderUsed: "บัญชีนี้ใช้สิทธิ์ Founder ปีแรกแล้ว",
    founderFull: "Founder ครบ 100 สิทธิ์ก่อนการยืนยันยอด",
    memberStatusText: "ระบบปิดปุ่ม LINE การแจ้งชำระ และการเปลี่ยนแพ็กไว้จนกว่าจะตรวจสอบสิทธิ์สมาชิกสำเร็จ",
    applicationsText: "ระบบปิดปุ่ม LINE การแจ้งชำระ และการเปลี่ยนแพ็กเพื่อไม่ให้ใช้รายการเก่าที่อาจมีสถานะเปลี่ยนไปแล้ว",
    founderChecksText: "ระบบปิดปุ่ม LINE และการแจ้งชำระสำหรับใบสมัคร Founder ไว้จนกว่าจะตรวจสอบข้อมูลสำเร็จ",
    convertToTeacher: "ยืนยันเปลี่ยนเป็น Teacher Pro 699 บาท/ปี",
    resourceCheckingText: "ระบบปิดการแจ้งชำระไว้จนกว่าจะตรวจสอบสิทธิ์ของสื่อสำเร็จ กรุณาลองใหม่อีกครั้ง",
    noSellablePlanText: "ระบบปิดปุ่ม LINE การแจ้งชำระ และการเปลี่ยนแพ็ก เพราะไม่มีแพ็กที่เปิดจำหน่ายใดเปิดสื่อนี้ได้",
    founderConvertText: "ใบสมัคร Founder นี้ไม่สามารถส่งต่อเพื่อยืนยันได้ เปลี่ยนเป็น Teacher Pro 699 บาท/ปีโดยใช้เลขอ้างอิงเดิมได้",
    planMismatchText: "ระบบปิดการแจ้งชำระเพื่อป้องกันการชำระแพ็กที่เปิดสื่อนี้ไม่ได้ กรุณาติดต่อทีมงานเพื่อจัดการใบสมัครเดิมก่อนเลือกแพ็กที่รองรับ",
    founderOnlyText: "สื่อที่ต้องการรองรับเฉพาะ Founder จึงไม่เสนอให้เปลี่ยนเป็น Teacher Pro ซึ่งจะเปิดสื่อนี้ไม่ได้ กรุณาใช้ขั้นตอนต่ออายุ 599 บาท/ปีหากมีสิทธิ์ Founder เดิม",
  },
  retryCheck: "ลองตรวจสอบอีกครั้ง",
  retry: "ลองอีกครั้ง",
  firstYearUsed: "ใช้สิทธิ์ปีแรกแล้ว",
  full: "เต็มแล้ว",
  checkingAccount: "กำลังตรวจสอบสิทธิ์ของบัญชี…",
  onlyFounderFailed: "ยังเลือก Teacher Pro ได้ตามปกติ ส่วน Founder ต้องตรวจสอบให้สำเร็จก่อน",
  connectionFailed: "เกิดจากการเชื่อมต่อไม่สำเร็จ ไม่ได้แปลว่าสิทธิ์ของคุณหายไป ระบบยังไม่แก้ไขข้อมูลใด ๆ",
  founderOnceOnly: (alternative: string) => `สิทธิ์ Founder 299 บาทใช้ได้เฉพาะปีแรกและครั้งแรกเท่านั้น ${alternative}`,
  founderFullNew: "Founder ครบ 100 สิทธิ์แล้ว กรุณาเลือก Teacher Pro เพื่อสร้างใบสมัครใหม่",
  founderFullNoTeacher: "Founder ครบ 100 สิทธิ์แล้ว และ Teacher Pro ไม่สามารถเปิดสื่อรายการนี้ได้",
  homeAria: "กลับหน้าแรก KruAorry",
  menu: "เมนูสมาชิก",
  language: "ภาษา",
  home: " หน้าแรก",
  backToResources: " กลับไปดูสื่อ",
  memberArea: "พื้นที่สมาชิก",
  signInToCheck: "เข้าสู่ระบบตรวจสอบสิทธิ์",
  signInOrUp: "เข้าสู่ระบบ / สมัครบัญชี",
  trialActive: (until: string) => `🎁 กำลังทดลอง Teacher Pro ฟรี ใช้ได้ถึง ${until} · ถ้าชอบ สมัครแพ็กด้านล่างได้เลย (สิทธิ์ต่อเนื่องทันทีที่ครูอรรี่ตรวจยอด)`,
  needsRenewal: "ต้องต่ออายุสมาชิก",
  active: "สิทธิ์สมาชิกใช้งานอยู่",
  currentPlan: (name: string, trial: boolean) => `แพ็กปัจจุบัน: ${name}${trial ? " (ทดลองฟรี 7 วัน)" : ""}`,
  periodEnds: (date: string) => `สิ้นสุดรอบสมาชิก ${date}`,
  askRenewal: " ขอเลขอ้างอิงต่ออายุ",
  checkingApplication: "กำลังตรวจสอบสถานะใบสมัคร…",
  signInToContinue: "เข้าสู่ระบบ / สมัครฟรี เพื่อไปต่อ",
  applyThisPlan: "สมัครแพ็กนี้",
  notReady: "ระบบสมาชิกยังไม่พร้อมใช้งาน กรุณากลับมาใหม่ภายหลัง",
  checkingSystem: "กำลังตรวจสอบความพร้อมของระบบสมัครสมาชิก…",
  systemUnavailable: MEMBERSHIP_SCHEMA_UNAVAILABLE_MESSAGE,
  checkingMember: "กำลังตรวจสอบบัญชีสมาชิก…",
  legacySignInText: "สื่อนี้ไม่มีแพ็กที่เปิดจำหน่ายซึ่งใช้ปลดล็อกได้ เข้าสู่ระบบด้วยบัญชีสมาชิกเดิมเพื่อตรวจสอบสิทธิ์ Plus, Lifetime หรือสิทธิ์เฉพาะของคุณ",
  legacySignIn: "เข้าสู่ระบบเพื่อตรวจสอบสิทธิ์เดิม",
  legacyNote: "สื่อนี้ไม่มีแพ็กที่เปิดจำหน่ายซึ่งใช้ปลดล็อกได้ ระบบจึงไม่แสดงปุ่มสมัครหรือ LINE สำหรับรายการนี้ กรุณาตรวจสอบด้วยบัญชีที่มีสิทธิ์เดิม",
  updating: (plan: string) => `ระบบอนุมัติแพ็ก ${plan} แล้ว กำลังอัปเดตสิทธิ์เปิดสื่อให้บัญชีนี้…`,
  founderBlockedAll: "ยังตรวจสอบประวัติ Founder หรือจำนวนสิทธิ์ไม่ได้ ระบบจึงปิดใบสมัครและการชำระไว้ชั่วคราว",
  statusBlockedAll: "ยังตรวจสอบสถานะสมาชิกหรือใบสมัครล่าสุดไม่ได้ ระบบจึงปิดการดำเนินการไว้ชั่วคราว",
  footer: "KruAorry — ระบบสมาชิกสำหรับครูไทย",
  terms: "เงื่อนไขการใช้งาน",
  privacy: "นโยบายความเป็นส่วนตัว",
  /* Wizard steps */
  choosePlan: "เลือกแพ็กที่ต้องการ",
  choosePlanAria: "เลือกแพ็กสมาชิก",
  chooseBilling: "เลือกรอบการชำระ",
  yourApplication: "ใบสมัครของคุณ",
  goTransfer: "ไปโอนเงิน",
  transferTitle: "โอนเงิน",
  transferredNext: "โอนแล้ว ไปส่งสลิป",
  back: "ย้อนกลับ",
  alreadySent: "ส่งสลิปแล้ว? ดูสถานะ",
  legacyReported: (date: string) => `ระบบมีสถานะแจ้งชำระเดิมเมื่อ ${date} · ยังไม่ถือว่าทีมงานรับสลิป และยังต้องรอยืนยันยอดจริง`,
  slipTitle: "ส่งสลิป",
  slipLead: "โอนแล้ว เลือกรูปสลิปจากเครื่อง แล้วกดส่งได้เลย",
  pickSlip: "📎 เลือกรูปสลิป",
  sendSlip: "ส่งสลิป",
  changeSlip: "เปลี่ยนรูป",
  sendingSlip: "กำลังส่ง…",
  slipDone: "ส่งสลิปแล้ว ✓",
  slipPreviewAlt: "ตัวอย่างรูปสลิปที่เลือก",
  orLine: "หรือส่งทาง LINE",
  slipOpenError: "เปิดรูปนี้ไม่ได้ ลองแคปหน้าจอสลิปแล้วเลือกใหม่ หรือส่งทาง LINE",
  slipNetworkError: "ส่งไม่สำเร็จ ลองอีกครั้ง หรือส่งทาง LINE",
  slipLimitError: "ส่งครบ 3 ครั้งแล้ว ทัก LINE @202btsbl ได้เลยค่ะ",
  slipClosedError: "คำขอนี้ปิดแล้ว รีเฟรชหน้าเพื่อดูสถานะ",
  openLine: "เปิด LINE ส่งสลิป",
  slipSent: "ฉันส่งสลิปใน LINE แล้ว",
  slipPrivacy: "ใช้ตรวจการโอนเท่านั้น · ลบอัตโนมัติใน 30 วัน",
  backToAccount: "ย้อนกลับไปดูเลขบัญชี",
  waitTitle: "รอครูอรรี่ตรวจสลิป",
  waitLead: "ครูอรรี่จะตรวจสอบภายใน 1 วันทำการ หน้านี้จะอัปเดตเอง",
  slipReceived: (date: string) => `ทีมงานบันทึกสลิปจาก LINE ไว้เมื่อ ${date} · กำลังตรวจยอดจริง`,
  webSlipReceived: (date: string) => `ได้รับสลิปแล้ว เมื่อ ${date} ✓ ครูอรรี่จะตรวจภายใน 1 วันทำการ`,
  notAttached: "ยังไม่ได้แนบสลิปในแชต? กลับไปส่ง",
  celebrate: (plan: string) => `🎉 ยินดีด้วย ใช้งาน ${plan} ได้แล้ว`,
  planActive: (plan: string) => `สิทธิ์ ${plan} ใช้งานอยู่`,
  rejected: "ใบสมัครนี้ไม่ผ่าน กรุณาทักครูอรรี่ทาง LINE",
  messageOnLine: "ทักครูอรรี่ทาง LINE",
  startOver: "สมัครใหม่",
  history: (n: number) => `ประวัติใบสมัคร (${n})`,
  /* Payment */
  stepsAria: "ขั้นตอนสมัคร Teacher Pro",
  exactAmount: "โอนให้ตรงทุกบาท",
  reference: "เลขอ้างอิง ",
  copyReference: (code: string) => `คัดลอกเลขอ้างอิง ${code}`,
  copied: "คัดลอกแล้ว",
  copy: "คัดลอก",
  preparingMethods: "กำลังเตรียมช่องทางโอนเงิน…",
  notOpenOnWeb: "ยังไม่เปิดให้โอนผ่านเว็บ กรุณาแจ้งเลขอ้างอิงทาง LINE เพื่อรับรายละเอียดการโอน",
  methodsFailed: "แสดงช่องทางโอนเงินไม่ได้ในขณะนี้ กรุณาลองใหม่ หรือแจ้งเลขอ้างอิงทาง LINE เพื่อรับรายละเอียดการโอน",
  promptPayAria: "โอนผ่านพร้อมเพย์",
  scanPromptPay: "สแกน QR พร้อมเพย์",
  qrAria: (amount: number) => `QR พร้อมเพย์ ยอด ${amount} บาท`,
  accountName: "ชื่อบัญชี",
  bankAria: "โอนเข้าบัญชีธนาคาร",
  orBank: "หรือโอนเข้าบัญชีธนาคาร",
  bank: "โอนเข้าบัญชีธนาคาร",
  bankName: "ธนาคาร",
  accountNumber: "เลขบัญชี",
  copyAccount: (number: string) => `คัดลอกเลขบัญชี ${number}`,
  otherMethodFailed: "ช่องทางโอนอีกแบบแสดงไม่ได้ในขณะนี้ ใช้ช่องทางที่แสดงอยู่ หรือแจ้งเลขอ้างอิงทาง LINE",
  /** English only: what to say when a helper returns its own Thai message. */
  genericError: "",
  /** English only: the Thai account and baht, said where the amount is shown. */
  thaiTransferNote: "",
};

export type MembershipText = typeof TH;

const EN: MembershipText = {
  dateLocale: "en-GB",
  numberLocale: "en-US",
  baht: (n: number) => `${n.toLocaleString("en-US")} baht`,
  backToResource: "Back to the resource",
  goToLibrary: "Go to the library",
  founderRenewOrTeacher: "Please renew at 599 baht/year or choose Teacher Pro.",
  founderRenewOnly: "This resource is only for existing Founder members. Please renew at 599 baht/year.",
  confirmTrial: "Start your free 7-day Teacher Pro trial now?\n\nYou can use everything members can. No transfer needed. After 7 days it goes back to a free account by itself, and each account gets it once.",
  trialFailed: "We couldn't start your trial. Please try again.",
  founderChecksBlocked: "We can't check your Founder history or the number of places yet, so applications and payments are on hold. Please check again.",
  statusUnknownNoResend: "We can't check your membership yet, so sending another application is paused. Please try again.",
  pendingExists: "You already have an application waiting. Please use the same reference code.",
  founderUsed299: (alternative: string) => `This account has already had the Founder first year at 299 baht. ${alternative}`,
  alreadyMember: "This account already has an active membership. There's no need to apply again.",
  founderSeatsUnknown: "We can't check the number of Founder places yet, so applications are paused for now.",
  founderFullChooseTeacher: "Founder places are all taken. Please choose Teacher Pro at 699 baht/year.",
  founderFullTeacherCannot: "Founder places are all taken, and Teacher Pro can't open this resource.",
  latestUnknownNoResend: "We can't check your latest application yet. Please don't send it again; try again shortly.",
  founderUsed: (alternative: string) => `This account has already had the Founder first year. ${alternative}`,
  applyFailed: "We couldn't send your application. Please try again.",
  latestUnknownNoChange: "We can't check your latest application yet, so changing plans is paused for now.",
  teacherCannotUnlock: "Teacher Pro can't open this resource, so the application can't be changed to Teacher Pro for it.",
  changeFailed: (reason: string) => `We couldn't change the plan: ${reason}`,
  noApplicationReturned: "the application details didn't come back",
  copyReferenceFailed: "We couldn't copy the reference code. Please press and hold it to copy it yourself.",
  lineOpenedWithMessage: "Opening LINE. The message is ready in the chat: attach your slip and send.",
  copyMessageFailed: "We couldn't copy the message. Press and hold the message below to copy it, then paste it in the chat.",
  openingLine: "Opening LINE…",
  messageCopied: "Message copied. Paste it in the chat.",
  blocked: {
    memberStatus: "We can't check your membership yet",
    applications: "We can't check your latest application yet",
    founderChecks: "We can't check your Founder history or the number of places yet",
    resourceChecking: "Checking which plan opens this resource",
    planMismatch: (plan: string) => `This ${plan} application can't open the resource you chose`,
    noSellablePlan: "No plan on sale opens this resource",
    founderUsed: "This account has already used the Founder first year",
    founderFull: "All 100 Founder places were taken before your payment was confirmed",
    memberStatusText: "LINE, payment reports and plan changes are closed until we can check your membership.",
    applicationsText: "LINE, payment reports and plan changes are closed so an old application whose status may have changed isn't used.",
    founderChecksText: "LINE and payment reports for Founder applications are closed until the details are checked.",
    convertToTeacher: "Change to Teacher Pro 699 baht/year",
    resourceCheckingText: "Payment reports are closed until we can check this resource. Please try again.",
    noSellablePlanText: "LINE, payment reports and plan changes are closed because no plan on sale opens this resource.",
    founderConvertText: "This Founder application can't go on to confirmation. You can change it to Teacher Pro 699 baht/year with the same reference code.",
    planMismatchText: "Payment reports are closed so you don't pay for a plan that can't open this resource. Please contact the team about your current application before choosing a plan that can.",
    founderOnlyText: "This resource is only for Founder members, so changing to Teacher Pro (which can't open it) isn't offered. If you have an existing Founder membership, please renew at 599 baht/year.",
  },
  retryCheck: "Check again",
  retry: "Try again",
  firstYearUsed: "First year used",
  full: "Full",
  checkingAccount: "Checking your account…",
  onlyFounderFailed: "You can still choose Teacher Pro. Founder needs the check to work first.",
  connectionFailed: "This is a connection problem. It doesn't mean you've lost anything, and nothing has been changed.",
  founderOnceOnly: (alternative: string) => `The Founder price of 299 baht is for the first year and the first time only. ${alternative}`,
  founderFullNew: "All 100 Founder places are taken. Please choose Teacher Pro to make a new application.",
  founderFullNoTeacher: "All 100 Founder places are taken, and Teacher Pro can't open this resource.",
  homeAria: "Back to the KruAorry home page",
  menu: "Member menu",
  language: "Language",
  home: " Home",
  backToResources: " Back to resources",
  memberArea: "Member area",
  signInToCheck: "Log in to check your plan",
  signInOrUp: "Log in / Sign up",
  trialActive: (until: string) => `🎁 You're on the free Teacher Pro trial until ${until}. If you like it, choose a plan below (your access continues as soon as Kru Aorry confirms the payment).`,
  needsRenewal: "Renewal due",
  active: "Membership active",
  currentPlan: (name: string, trial: boolean) => `Current plan: ${name}${trial ? " (7-day free trial)" : ""}`,
  periodEnds: (date: string) => `Membership ends ${date}`,
  askRenewal: " Ask for a renewal reference code",
  checkingApplication: "Checking your application…",
  signInToContinue: "Log in / Sign up free to continue",
  applyThisPlan: "Apply for this plan",
  notReady: "Membership isn't available right now. Please come back later.",
  checkingSystem: "Checking the membership system…",
  systemUnavailable: "Membership sign-up is being updated for a while. Applications, payment reports, confirmations and renewals are paused; your existing items are safe. Please come back later.",
  checkingMember: "Checking your account…",
  legacySignInText: "No plan on sale opens this resource. Log in with your existing member account to check Plus, Lifetime or your own special access.",
  legacySignIn: "Log in to check your existing access",
  legacyNote: "No plan on sale opens this resource, so no apply or LINE button is shown for it. Please check with the account that has the access.",
  updating: (plan: string) => `Your ${plan} plan is approved. Updating your access to resources…`,
  founderBlockedAll: "We can't check your Founder history or the number of places yet, so applications and payments are paused.",
  statusBlockedAll: "We can't check your membership or latest application yet, so everything is paused for now.",
  footer: "KruAorry — membership for teachers",
  terms: "Terms of use",
  privacy: "Privacy policy",
  choosePlan: "Choose a plan",
  choosePlanAria: "Choose a membership plan",
  chooseBilling: "Choose how often to pay",
  yourApplication: "Your application",
  goTransfer: "Go to transfer",
  transferTitle: "Transfer",
  transferredNext: "I've transferred, send the slip",
  back: "Back",
  alreadySent: "Already sent your slip? See the status",
  legacyReported: (date: string) => `An earlier payment report was made on ${date}. That isn't a slip received by the team, and the payment still has to be confirmed.`,
  slipTitle: "Send your slip",
  slipLead: "Once you've transferred, choose a picture of your slip and send it.",
  pickSlip: "📎 Choose slip picture",
  sendSlip: "Send slip",
  changeSlip: "Change picture",
  sendingSlip: "Sending…",
  slipDone: "Slip sent ✓",
  slipPreviewAlt: "Preview of the chosen slip picture",
  orLine: "Or send it on LINE",
  slipOpenError: "Can't open this picture. Try a screenshot of the slip and choose it again, or send it on LINE.",
  slipNetworkError: "Couldn't send it. Try again, or send it on LINE.",
  slipLimitError: "You've sent 3 slips. Message us on LINE @202btsbl.",
  slipClosedError: "This application is closed. Refresh the page to see its status.",
  openLine: "Open LINE to send the slip",
  slipSent: "I've sent my slip on LINE",
  slipPrivacy: "Used only to check the transfer · deleted automatically after 30 days",
  backToAccount: "Back to the account details",
  waitTitle: "Waiting for Kru Aorry to check your slip",
  waitLead: "Kru Aorry checks it within 1 working day. This page updates by itself.",
  slipReceived: (date: string) => `The team recorded your slip from LINE on ${date} and is checking the payment.`,
  webSlipReceived: (date: string) => `Slip received on ${date} ✓ Kru Aorry checks it within 1 working day.`,
  notAttached: "Haven't attached your slip in the chat? Go back and send it",
  celebrate: (plan: string) => `🎉 Congratulations, ${plan} is ready to use`,
  planActive: (plan: string) => `${plan} is active`,
  rejected: "This application wasn't approved. Please message Kru Aorry on LINE",
  messageOnLine: "Message Kru Aorry on LINE",
  startOver: "Apply again",
  history: (n: number) => `Application history (${n})`,
  stepsAria: "Steps to join Teacher Pro",
  exactAmount: "Transfer the exact amount",
  reference: "Reference ",
  copyReference: (code: string) => `Copy reference code ${code}`,
  copied: "Copied",
  copy: "Copy",
  preparingMethods: "Getting the transfer details ready…",
  notOpenOnWeb: "Transfers through the website aren't open yet. Please send your reference code on LINE to get the transfer details.",
  methodsFailed: "We can't show the transfer details right now. Please try again, or send your reference code on LINE to get them.",
  promptPayAria: "Transfer by PromptPay",
  scanPromptPay: "Scan the PromptPay QR code",
  qrAria: (amount: number) => `PromptPay QR code for ${amount} baht`,
  accountName: "Account name",
  bankAria: "Transfer to the bank account",
  orBank: "Or transfer to the bank account",
  bank: "Transfer to the bank account",
  bankName: "Bank",
  accountNumber: "Account number",
  copyAccount: (number: string) => `Copy account number ${number}`,
  otherMethodFailed: "The other transfer option can't be shown right now. Use the one shown, or send your reference code on LINE.",
  genericError: "Something went wrong. Please try again.",
  thaiTransferNote: "Payment is a transfer in Thai baht to a Thai account (PromptPay or bank). Cards and payments from abroad aren't accepted yet.",
};

export function membershipText(lang: SiteLang): MembershipText {
  return lang === "en" ? EN : TH;
}

/**
 * A message kept in both languages, so a message already on screen (an error,
 * "LINE is opening…") follows the language switch instead of staying in the
 * language it was made in.
 */
export type Words = Record<SiteLang, string>;

export function both(pick: (t: MembershipText, lang: SiteLang) => string): Words {
  return { th: pick(TH, "th"), en: pick(EN, "en") };
}

const THAI_LETTERS = /[\u0E00-\u0E7F]/;

/**
 * An action's error in both languages. Thai keeps the page's existing wording
 * (known rules in Thai, anything else the Thai fallback). The server's rules are
 * written in Thai, so English shows its own fallback whenever the Thai helper
 * would have shown Thai words.
 */
export function errorWords(error: string | null | undefined, pick: (t: MembershipText) => string): Words {
  const th = membershipDisplayError(error, pick(TH));
  const en = membershipDisplayError(error, pick(EN));
  return { th, en: THAI_LETTERS.test(en) ? pick(EN) : en };
}

/* ---------------------------------------------------------- plans and prices */

const PLAN_CARD_EN = {
  founder: { title: "Founder 100", price: "299 baht first year", priceNote: "(599 a year after)" },
  teacher: { title: "Teacher Pro", price: "699 baht/year", priceNote: "or 79 baht/month" },
} as const;

export function planCardCopy(planId: MembershipJourneyPlanId, lang: SiteLang): { title: string; price: string; priceNote: string | null } {
  return lang === "en" ? PLAN_CARD_EN[planId] : PLAN_CARD_COPY[planId];
}

export function planBenefits(planId: MembershipJourneyPlanId, lang: SiteLang): string[] {
  if (lang !== "en") return planBenefitLines(planId);
  const lines = ["Pro games and resources included with this plan", "Pro file downloads", "Unlimited favourites"];
  return planId === "founder" ? [...lines, "Founder badge"] : lines;
}

export function startHint(lang: SiteLang): string {
  return lang === "en" ? "Your access starts once Kru Aorry has confirmed the payment." : START_HINT;
}

export function billingOptions(lang: SiteLang): { value: MembershipBillingInterval; label: string; note: string }[] {
  if (lang !== "en") return TEACHER_BILLING_OPTIONS;
  return [
    { value: "year", label: "Yearly 699 baht", note: "Better value, save 249 baht" },
    { value: "month", label: "Monthly 79 baht", note: "Pay month by month" },
  ];
}

export function planWithInterval(planLabel: string, interval: MembershipBillingInterval | null | undefined, lang: SiteLang): string {
  if (lang !== "en") return membershipPlanWithInterval(planLabel, interval);
  return interval === "month" ? `${planLabel} monthly` : planLabel;
}

export function trialWords(lang: SiteLang): { button: string; hint: string; signedOutHint: string } {
  if (lang !== "en") return { button: TRIAL_BUTTON_LABEL, hint: TRIAL_HINT, signedOutHint: TRIAL_SIGNED_OUT_HINT };
  return {
    button: "Free 7-day trial",
    hint: "Everything Teacher Pro has · no transfer needed · back to a free account by itself after 7 days · once per account",
    signedOutHint: "New members can try Teacher Pro free for 7 days: sign up free, then press the trial button.",
  };
}

export function trialUnavailable(status: string | null, lang: SiteLang): string | null {
  if (lang !== "en") return trialUnavailableMessage(status);
  return status === "unconfirmed" ? "Confirm your email first, then you can start the free 7-day trial." : null;
}

export function trialNudgeWords(nudge: TrialNudge, lang: SiteLang): { title: string; body: string; button: string } {
  if (lang !== "en") return { ...trialNudgeCopy(nudge), button: TRIAL_NUDGE_BUTTON };
  const plan = PLAN_CARD_EN.teacher.title;
  const choices = billingOptions("en").map((option) => option.label).join(" or ");
  return nudge.kind === "ending"
    ? {
      title: `⏳ ${nudge.daysLeft} ${nudge.daysLeft === 1 ? "day" : "days"} of your free trial left`,
      body: `Like it? Carry on with ${plan}: ${choices} · nothing is charged automatically: you choose a plan and transfer yourself, and your access continues once Kru Aorry confirms the payment.`,
      button: `Choose ${plan}`,
    }
    : {
      title: "Your free trial has ended",
      body: `Your account is a free account again, and everything you made is still there · come back to ${plan}: ${choices} · nothing is charged automatically.`,
      button: `Choose ${plan}`,
    };
}

/* --------------------------------------------------------------- the rest */

export function wizardSteps(lang: SiteLang): readonly string[] {
  return lang === "en" ? ["Choose a plan", "Transfer", "Send slip", "Approval"] : MEMBERSHIP_STEPS;
}

export function membershipDate(value: string, lang: SiteLang): string {
  if (lang !== "en") return formatThaiDate(value);
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

export function resolvedStatusWords(application: UpgradeRequest, lang: SiteLang): ReturnType<typeof resolvedStatusCopy> {
  if (lang !== "en") return resolvedStatusCopy(application);
  if (application.status === "approved") return { label: "Payment confirmed", tone: "success", detail: "Kru Aorry confirmed the payment. Your membership counts from this approved application." };
  if (isTestCleanupReason(application.resolutionReasonCode)) return { label: "Test item cancelled", tone: "neutral", detail: "This was test data from the site owner and has been cancelled. No access or Founder place was used." };
  return { label: "Not approved", tone: "neutral", detail: "This application didn't give access. For details, please contact Kru Aorry on LINE." };
}

export function planCheckWords(loading: boolean, lang: SiteLang): string {
  if (lang !== "en") return planCheckLabel(loading);
  return loading ? "Checking your plan…" : "Check failed";
}

export function failedChecksWords(failed: readonly MembershipCheckKey[], lang: SiteLang): string {
  if (lang !== "en") return failedMembershipChecksMessage(failed);
  return `Couldn't check: ${failed.map((key) => MEMBERSHIP_CHECK_LABEL_EN[key]).join(", ")}`;
}

export function planChangeConfirmWords(subscription: MemberSubscription | null, target: MembershipJourneyPlanId, lang: SiteLang): string | null {
  if (lang !== "en") return membershipPlanChangeConfirmation(subscription, target);
  if (!subscription || subscription.planId === target) return null;
  const warnings = [`When the team approves ${planDisplayName(target, target === "founder" ? "Founder" : null)}, your current plan may end at once`];
  if (subscription.planId === "founder") warnings.push("Your Founder price ends and can't be brought back");
  if (subscription.source === "legacy" || subscription.billingInterval === "one_time") warnings.push("Legacy or lifetime access may not be brought back");
  return `Please check before changing plans:\n\n• ${warnings.join("\n• ")}\n\nSend the application?`;
}

export function conversionConfirmWords(subscription: MemberSubscription | null, lang: SiteLang): string {
  if (lang !== "en") return founderApplicationConversionConfirmation(subscription);
  const warning = planChangeConfirmWords(subscription, "teacher", "en");
  if (warning) return `Change your waiting Founder application to Teacher Pro 699 baht/year with the same reference code\n\n${warning}`;
  return "Change only your waiting Founder application to Teacher Pro 699 baht/year with the same reference code? Your current membership doesn't change until the team approves it.";
}
