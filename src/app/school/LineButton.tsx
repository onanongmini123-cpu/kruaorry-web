"use client";

import type { ReactNode } from "react";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { fillQuoteHref, segmentQuoteHref, type LinePlacement, type SchoolPlanId } from "@/lib/schoolPack";
import { useQuoteSchool } from "./QuoteFill";
import { useSchoolSegment } from "./SchoolSegment";

/**
 * Every LINE link on /school: LINE green, opens LINE, reports school_line_click with where it sat.
 * A quote message gets the member's own school filled in when known (see QuoteFill); the school is
 * never part of the event. The quote message also follows the chosen chip (รอบ 5), and every click
 * reports that segment.
 */
export function LineButton({ href, placement, plan, className = "", children }: {
  href: string;
  placement: LinePlacement;
  plan?: SchoolPlanId;
  className?: string;
  children: ReactNode;
}) {
  const school = useQuoteSchool();
  const segment = useSchoolSegment();
  return (
    <TrackedAnchor
      href={fillQuoteHref(segmentQuoteHref(href, segment), school)}
      target="_blank"
      rel="noopener noreferrer"
      className={`kru-school-line ${className}`.trim()}
      data-placement={placement}
      events={[{ name: "school_line_click", properties: plan ? { placement, plan, segment } : { placement, segment } }]}
    >
      <span className="kru-school-line__logo" aria-hidden="true">LINE</span>
      <span>{children}</span>
    </TrackedAnchor>
  );
}
