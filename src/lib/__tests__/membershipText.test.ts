import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UpgradeRequest } from "@/lib/data";
import { founderSeatsBadge } from "@/lib/founderCapacity";
import { lineSlipMessage } from "@/lib/lineSlipLink";
import { failedMembershipChecksMessage, planCheckLabel } from "@/lib/membershipChecks";
import { formatThaiDate, resolvedStatusCopy } from "@/lib/membershipCopy";
import { PLAN_CARD_COPY, START_HINT, TEACHER_BILLING_OPTIONS, TRIAL_BUTTON_LABEL, TRIAL_HINT, TRIAL_SIGNED_OUT_HINT, membershipPlanWithInterval, planBenefitLines, trialUnavailableMessage } from "@/lib/membershipPlanCopy";
import { MEMBERSHIP_SCHEMA_UNAVAILABLE_MESSAGE } from "@/lib/membershipSchemaReadiness";
import { MEMBERSHIP_STEPS } from "@/lib/membershipSteps";
import {
  billingOptions,
  both,
  errorWords,
  failedChecksWords,
  membershipDate,
  membershipText,
  planBenefits,
  planCardCopy,
  planCheckWords,
  planWithInterval,
  resolvedStatusWords,
  startHint,
  trialNudgeWords,
  trialUnavailable,
  trialWords,
  wizardSteps,
} from "@/lib/membershipText";
import { TRIAL_NUDGE_BUTTON, trialNudgeCopy } from "@/lib/trialNudge";
import { resolvePaymentView, type BankPayment, type MethodState, type QrPayment } from "@/lib/paymentMethods";
import { MembershipStepper, PaymentDetailsView, ReferenceLine, TransferAmount } from "@/app/membership/PaymentFlow";
import { ApplicationHistory, ApprovedPanel, PendingSummary, PlanStep, RejectedPanel, SlipStep, TransferStep, WaitingStep } from "@/app/membership/WizardSteps";

// หน้าสมัครสมาชิกภาษาอังกฤษ = wizard เดียวกับหน้าไทย แปลข้อความเท่านั้น (สเปก 6 ธ.ค.): ราคาบาท ช่องทางจ่ายและขั้นอนุมัติเหมือนเดิม.
const THAI = /[฀-๿]/;
const numbers = (text: string) => (text.replace(/,(?=\d{3})/g, "").match(/\d+/g) ?? []).sort();
const el = React.createElement;
const h = renderToStaticMarkup;
const noop = () => {};
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Every message of a dictionary, functions called with the same sample values in both languages. */
function messages(dictionary: object, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(dictionary)) {
    const name = prefix + key;
    if (typeof value === "string") out.set(name, value);
    else if (typeof value === "function") out.set(name, String((value as (...args: unknown[]) => unknown)(...(value.length === 2 ? ["Teacher Pro", true] : value.length === 1 ? [name === "baht" || name === "qrAria" || name === "history" ? 699 : "X1"] : []))));
    else if (value && typeof value === "object") for (const [k, v] of messages(value, `${name}.`)) out.set(k, v);
  }
  return out;
}

describe("the English words", () => {
  const th = messages(membershipText("th"));
  const en = messages(membershipText("en"));

  it("cover every Thai message, with no Thai left in them", () => {
    expect([...en.keys()].sort()).toEqual([...th.keys()].sort());
    for (const [key, text] of en) expect(text, key).not.toMatch(THAI);
  });

  it("say the same amounts, days and counts as the Thai ones (prices in baht, unchanged)", () => {
    for (const [key, thai] of th) {
      if (key === "dateLocale" || key === "numberLocale" || thai === "") continue;
      expect(numbers(en.get(key) ?? ""), `${key}: ${thai} / ${en.get(key)}`).toEqual(numbers(thai));
    }
    for (const id of ["founder", "teacher"] as const) {
      const thaiCard = PLAN_CARD_COPY[id];
      const card = planCardCopy(id, "en");
      expect(card.title).toBe(thaiCard.title);
      expect(numbers(`${card.price} ${card.priceNote}`)).toEqual(numbers(`${thaiCard.price} ${thaiCard.priceNote}`));
      expect(`${card.price} ${card.priceNote}`).toMatch(/baht/);
    }
    expect(billingOptions("en").map((option) => option.value)).toEqual(TEACHER_BILLING_OPTIONS.map((option) => option.value));
    billingOptions("en").forEach((option, index) => {
      expect(numbers(`${option.label} ${option.note}`)).toEqual(numbers(`${TEACHER_BILLING_OPTIONS[index].label} ${TEACHER_BILLING_OPTIONS[index].note}`));
    });
    expect(membershipText("en").baht(1299)).toBe("1,299 baht");
  });

  it("say clearly that payment is a transfer in baht to a Thai account, and add no other way to pay", () => {
    const note = membershipText("en").thaiTransferNote;
    expect(note).toContain("Thai baht");
    expect(note).toContain("Thai account");
    expect(note).toMatch(/Cards and payments from abroad aren't accepted yet/);
    expect(membershipText("th").thaiTransferNote).toBe("");
    for (const text of en.values()) expect(text).not.toMatch(/credit card|PayPal|Stripe|pay by card/i);
  });
});

describe("Thai stays exactly as it was", () => {
  const request = { id: "a", referenceCode: "KA-1", planId: "teacher", status: "approved", quotedAmountThb: 699, resolutionReasonCode: null, createdAt: "2099-01-01T00:00:00.000Z" } as unknown as UpgradeRequest;

  it("the Thai helpers return the page's existing words", () => {
    expect(planCardCopy("teacher", "th")).toBe(PLAN_CARD_COPY.teacher);
    expect(planBenefits("founder", "th")).toEqual(planBenefitLines("founder"));
    expect(startHint("th")).toBe(START_HINT);
    expect(billingOptions("th")).toBe(TEACHER_BILLING_OPTIONS);
    expect(planWithInterval("Teacher Pro", "month", "th")).toBe(membershipPlanWithInterval("Teacher Pro", "month"));
    expect(trialWords("th")).toEqual({ button: TRIAL_BUTTON_LABEL, hint: TRIAL_HINT, signedOutHint: TRIAL_SIGNED_OUT_HINT });
    expect(trialUnavailable("unconfirmed", "th")).toBe(trialUnavailableMessage("unconfirmed"));
    expect(trialNudgeWords({ kind: "ending", daysLeft: 2 }, "th")).toEqual({ ...trialNudgeCopy({ kind: "ending", daysLeft: 2 }), button: TRIAL_NUDGE_BUTTON });
    expect(wizardSteps("th")).toBe(MEMBERSHIP_STEPS);
    expect(membershipDate("2099-01-01T00:00:00.000Z", "th")).toBe(formatThaiDate("2099-01-01T00:00:00.000Z"));
    expect(resolvedStatusWords(request, "th")).toEqual(resolvedStatusCopy(request));
    expect(planCheckWords(true, "th")).toBe(planCheckLabel(true));
    expect(failedChecksWords(["applications"], "th")).toBe(failedMembershipChecksMessage(["applications"]));
    expect(membershipText("th").systemUnavailable).toBe(MEMBERSHIP_SCHEMA_UNAVAILABLE_MESSAGE);
    expect(founderSeatsBadge({ isFull: false, remaining: 5 })).toBe(founderSeatsBadge({ isFull: false, remaining: 5 }, "th"));
    expect(lineSlipMessage({ planName: "Teacher Pro", referenceCode: "KA-1", amountThb: 699 })).toBe("ส่งสลิปสมัคร Teacher Pro เลขอ้างอิง KA-1 ยอด 699 บาท");
  });
});

describe("messages already on screen follow the switch", () => {
  it("are kept in both languages", () => {
    const shown = both((t) => t.pendingExists);
    expect(shown.th).toBe("มีใบสมัครที่รอดำเนินการอยู่แล้ว กรุณาใช้เลขอ้างอิงเดิม");
    expect(shown.en).not.toMatch(THAI);
  });

  it("server errors: Thai as before, English never shows Thai", () => {
    const unknown = errorWords("zzz", (t) => t.applyFailed);
    expect(unknown.th).toBe(membershipText("th").applyFailed);
    expect(unknown.en).toBe(membershipText("en").applyFailed);
    // A rule the Thai page explains in Thai: English shows its own words for the action instead.
    const network = errorWords("Failed to fetch", (t) => t.applyFailed);
    expect(network.th).toMatch(THAI);
    expect(network.en).toBe(membershipText("en").applyFailed);
  });
});

describe("the English wizard screens", () => {
  const application = { id: "11111111-2222-4333-8444-555555555555", referenceCode: "KA-00000005", quotedAmountThb: 699, planId: "teacher" };
  const qr: MethodState<QrPayment> = { status: "ready", amountThb: 699, accountName: "ชื่อพร้อมเพย์", referenceCode: "KA-00000005", qrSvg: "<svg data-qr></svg>" };
  const bank: MethodState<BankPayment> = { status: "ready", bankName: "ธนาคารตัวอย่าง", accountNumber: "123-4-56789-0", accountName: "ชื่อบัญชีธนาคาร", amountThb: 699, referenceCode: "KA-00000005" };
  const ownerData = new Set(["ชื่อพร้อมเพย์", "ธนาคารตัวอย่าง", "ชื่อบัญชีธนาคาร"]);
  const cards = (["founder", "teacher"] as const).map((id) => ({ id, ...planCardCopy(id, "en"), badge: id === "founder" ? founderSeatsBadge({ isFull: false, remaining: 12 }, "en") : null, unavailableLabel: null, selected: id === "teacher" }));
  const screens: Record<string, string> = {
    stepper: h(el(MembershipStepper, { current: 1, lang: "en" })),
    "step 1": h(el(PlanStep, {
      cards, benefits: planBenefits("teacher", "en"),
      billing: { value: "month", options: billingOptions("en"), onChange: noop },
      cta: { kind: "button", label: membershipText("en").applyThisPlan, loading: false, disabled: false, onClick: noop },
      trial: { label: trialWords("en").button, hint: trialWords("en").hint, loading: false, onClick: noop },
      onSelect: noop, focusHeading: false, lang: "en",
    })),
    pending: h(el(PendingSummary, { planLabel: "Teacher Pro", amountThb: 699, onContinue: noop, focusHeading: false, lang: "en" })),
    "step 2": h(el(TransferStep, { application, referenceCopied: false, legacyReportedAt: "2099-01-01T00:00:00.000Z", onCopyReference: noop, onBack: noop, onNext: noop, onAlreadySent: noop, focusHeading: false, lang: "en" })),
    methods: h(el(PaymentDetailsView, { view: resolvePaymentView(qr, bank), accountCopied: false, onCopyAccount: noop, lang: "en" })),
    "step 3": h(el(SlipStep, { href: "https://line.me/R/oaMessage/@abc1234d/?x", copyFirst: false, feedback: null, fallbackMessage: null, onOpenLine: noop, onSent: noop, onBack: noop, focusHeading: false, lang: "en" })),
    "step 4": h(el(WaitingStep, { referenceCode: "KA-00000005", referenceCopied: true, slipReceivedAt: "2099-01-02T00:00:00.000Z", legacyReportedAt: null, onCopyReference: noop, onBackToSlip: noop, focusHeading: false, lang: "en" })),
    approved: h(el(ApprovedPanel, { planName: "Teacher Pro", celebrate: true, periodEnd: "2099-02-01T00:00:00.000Z", href: "/en/app", actionLabel: membershipText("en").goToLibrary, lang: "en" })),
    rejected: h(el(RejectedPanel, { onStartOver: noop, focusHeading: false, lang: "en" })),
    history: h(el(ApplicationHistory, { applications: [{ id: "b", referenceCode: "KA-2", planId: "teacher", status: "approved", quotedAmountThb: 79, resolutionReasonCode: null, createdAt: "2099-01-01T00:00:00.000Z" } as unknown as UpgradeRequest], lang: "en" })),
    amount: h(el(TransferAmount, { amountThb: 699, lang: "en" })) + h(el(ReferenceLine, { referenceCode: "KA-1", copied: false, onCopy: noop, lang: "en" })),
  };

  it("have no Thai apart from the owner's own account details", () => {
    for (const [name, html] of Object.entries(screens)) {
      const thai = (textOf(html).match(/[฀-๿][฀-๿\s]*/g) ?? []).map((part) => part.trim()).filter((part) => !ownerData.has(part));
      expect(thai, name).toEqual([]);
      expect(html.replace(/<style[\s\S]*?<\/style>/g, ""), name).not.toMatch(/aria-label="[^"]*[฀-๿]/);
    }
  });

  it("are the same steps, amounts and buttons as Thai", () => {
    expect(textOf(screens.stepper)).toBe("1 Choose a plan 2 Transfer 3 Send slip 4 Approval");
    expect(textOf(screens["step 1"])).toContain("Monthly 79 baht");
    expect(textOf(screens["step 1"])).toContain("Yearly 699 baht");
    expect(textOf(screens["step 1"])).toContain("12 places left");
    expect(textOf(screens["step 2"])).toContain("699 baht Transfer the exact amount");
    expect(textOf(screens["step 2"])).toContain(membershipText("en").thaiTransferNote);
    expect(textOf(screens.methods)).toContain("Scan the PromptPay QR code");
    expect(textOf(screens.methods)).toContain("123-4-56789-0");
    expect(screens["step 3"]).toContain('href="https://line.me/R/oaMessage/@abc1234d/?x"');
    expect(textOf(screens.history)).toContain("Payment confirmed");
    expect(textOf(screens.history)).toContain("79 baht");
  });

  it("send the LINE slip message in English, with the same reference and amount", () => {
    const message = lineSlipMessage({ planName: planWithInterval("Teacher Pro", "month", "en"), referenceCode: "KA-00000005", amountThb: 79, lang: "en" });
    expect(message).toBe("Slip for Teacher Pro monthly · reference KA-00000005 · 79 baht");
  });
});
