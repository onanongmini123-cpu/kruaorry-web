"use client";

import { useState } from "react";
import {
  SCHOOL_PLANS,
  SCHOOL_TEXT as T,
  defaultPriceKind,
  formatBaht,
  lineOaMessageUrl,
  lineShareUrl,
  perTeacherLabel,
  planPrice,
  planQuoteMessage,
  type PriceKind,
} from "@/lib/schoolPack";
import { LineButton } from "./LineButton";

/** The four plan cards with the ราคานำร่อง / ราคาปกติ switch (the switch only while the pilot is open). */
export function PlanCards({ pilotOpen }: { pilotOpen: boolean }) {
  const [kind, setKind] = useState<PriceKind>(defaultPriceKind(pilotOpen));
  return (
    <>
      {pilotOpen && (
        <div className="kru-school-switch" role="radiogroup" aria-label="แสดงราคา">
          {(["pilot", "regular"] as const).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} className={kind === value ? "is-on" : ""} onClick={() => setKind(value)}>
              {T.kindLabel[value]}
            </button>
          ))}
        </div>
      )}
      <div className="kru-school-plans">
        {SCHOOL_PLANS.map((plan) => {
          const price = planPrice(plan, kind, pilotOpen);
          const showPilot = pilotOpen && kind === "pilot";
          return (
            <article key={plan.id} className={`kru-school-plan${plan.badge ? " is-featured" : ""}`} aria-labelledby={`plan-${plan.id}`}>
              {plan.badge && <span className="kru-school-plan__badge">{plan.badge}</span>}
              <h3 id={`plan-${plan.id}`}>{plan.name}</h3>
              <p className="kru-school-plan__price">
                {showPilot && <s aria-label={`ราคาปกติ ${formatBaht(plan.regular)} บาท`}>{formatBaht(plan.regular)}</s>}
                <strong>{formatBaht(price)}</strong> <span>{T.perYear}</span>
              </p>
              {showPilot && <p className="kru-school-plan__tag">{T.kindLabel.pilot}</p>}
              <p className="kru-school-plan__each">{perTeacherLabel(plan, price)}</p>
              <LineButton href={lineOaMessageUrl(planQuoteMessage(plan, kind, pilotOpen))} placement="plan_card" plan={plan.id} className="kru-school-line--block">
                {T.planButton}
              </LineButton>
            </article>
          );
        })}
      </div>
    </>
  );
}

/** The ready-made message for the principal: copy it, or send it on LINE. */
export function PrincipalMessage({ message }: { message: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Older browsers: select the text so the teacher can copy it by hand.
      const box = document.getElementById("kru-school-principal-text");
      const range = document.createRange();
      if (box) {
        range.selectNodeContents(box);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
      }
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };
  return (
    <>
      <p id="kru-school-principal-text" className="kru-school-principal__text">{message}</p>
      <div className="kru-school-actions">
        <button type="button" className="kru-btn kru-btn--secondary kru-school-noprint" onClick={copy} aria-live="polite">
          {copied ? T.copied : T.copy}
        </button>
        <LineButton href={lineShareUrl(message)} placement="share_principal" className="kru-school-noprint">{T.shareLine}</LineButton>
      </div>
    </>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="kru-btn kru-btn--secondary kru-school-noprint" onClick={() => window.print()}>
      🖨️ {T.print}
    </button>
  );
}
