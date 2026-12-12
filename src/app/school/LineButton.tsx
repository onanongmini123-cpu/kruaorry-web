import type { ReactNode } from "react";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import type { LinePlacement, SchoolPlanId } from "@/lib/schoolPack";

/** Every LINE link on /school: LINE green, opens LINE, reports school_line_click with where it sat. */
export function LineButton({ href, placement, plan, className = "", children }: {
  href: string;
  placement: LinePlacement;
  plan?: SchoolPlanId;
  className?: string;
  children: ReactNode;
}) {
  return (
    <TrackedAnchor
      href={href}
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
