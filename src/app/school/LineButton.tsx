"use client";

import type { ReactNode } from "react";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { fillQuoteHref, type LinePlacement, type SchoolPlanId } from "@/lib/schoolPack";
import { useQuoteSchool } from "./QuoteFill";

/**
 * Every LINE link on /school: LINE green, opens LINE, reports school_line_click with where it sat.
 * A quote message gets the member's own school filled in when known (see QuoteFill); the school is
 * never part of the event.
 */
export function LineButton({ href, placement, plan, className = "", children }: {
  href: string;
  placement: LinePlacement;
  plan?: SchoolPlanId;
  className?: string;
  children: ReactNode;
}) {
  const school = useQuoteSchool();
  return (
    <TrackedAnchor
      href={fillQuoteHref(href, school)}
      target="_blank"
      rel="noopener noreferrer"
      className={`kru-school-line ${className}`.trim()}
      data-placement={placement}
      events={[{ name: "school_line_click", properties: plan ? { placement, plan } : { placement } }]}
    >
      <span className="kru-school-line__logo" aria-hidden="true">LINE</span>
      <span>{children}</span>
    </TrackedAnchor>
  );
}
