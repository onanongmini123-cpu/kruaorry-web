"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  DEFAULT_SCHOOL_SEGMENT,
  SCHOOL_SEGMENTS,
  parseSchoolSegment,
  schoolSteps,
  schoolStepsDetailTitle,
  type SchoolSegment,
} from "@/lib/schoolPack";

type SegmentState = { segment: SchoolSegment; choose: (next: SchoolSegment) => void };

const SegmentContext = createContext<SegmentState>({ segment: DEFAULT_SCHOOL_SEGMENT, choose: () => {} });

export function useSchoolSegment(): SchoolSegment {
  return useContext(SegmentContext).segment;
}

/**
 * /school is a static file, so the server never reads `?type=`. The browser does, once, after the
 * page loads: ?type=private / ?type=tutor picks that chip (โรงเรียนรัฐ until then and otherwise).
 * A chip press keeps the address in step (no reload), so a printed sheet or a copied link matches.
 */
export function SchoolSegmentProvider({ children }: { children: ReactNode }) {
  const [segment, setSegment] = useState<SchoolSegment>(DEFAULT_SCHOOL_SEGMENT);
  useEffect(() => {
    const fromUrl = parseSchoolSegment(window.location.search);
    // Reading the address once after load: the page itself is built without it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fromUrl !== DEFAULT_SCHOOL_SEGMENT) setSegment(fromUrl);
  }, []);
  const choose = (next: SchoolSegment) => {
    setSegment(next);
    trackEvent("school_segment_select", { segment: next });
    try {
      const url = new URL(window.location.href);
      if (next === DEFAULT_SCHOOL_SEGMENT) url.searchParams.delete("type");
      else url.searchParams.set("type", next);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {
      // The chip still works without changing the address.
    }
  };
  return <SegmentContext.Provider value={{ segment, choose }}>{children}</SegmentContext.Provider>;
}

/** The three chips under "ขั้นตอนจัดซื้อ" (hidden on paper). */
export function SegmentChips() {
  const { segment, choose } = useContext(SegmentContext);
  return (
    <div className="kru-school-segments kru-school-noprint" role="group" aria-label="ประเภทผู้ซื้อ">
      {SCHOOL_SEGMENTS.map((s) => (
        <button key={s.id} type="button" className="kru-school-segment" aria-pressed={segment === s.id} onClick={() => choose(s.id)}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** The short steps as a flow (4 for โรงเรียนรัฐ, 3 for เอกชน / กวดวิชา). */
export function SchoolStepsFlow() {
  const steps = schoolSteps(useSchoolSegment());
  return (
    <ol className="kru-school-flow" data-count={steps.length}>
      {steps.map((step) => (
        <li key={step.short}><span aria-hidden="true">{step.icon}</span>{step.short}</li>
      ))}
    </ol>
  );
}

/** The detailed steps inside the accordion (and on paper), for the chosen chip. */
export function SchoolStepsDetail() {
  const segment = useSchoolSegment();
  return (
    <section aria-labelledby="school-d-steps" className="print-keep">
      <h3 id="school-d-steps">{schoolStepsDetailTitle(segment)}</h3>
      <ol className="kru-school-list kru-school-list--num">
        {schoolSteps(segment).map((step) => <li key={step.short}>{step.detail}</li>)}
      </ol>
    </section>
  );
}
