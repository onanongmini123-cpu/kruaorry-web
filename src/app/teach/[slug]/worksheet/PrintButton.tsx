"use client";

import { Printer } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

export function PrintButton({ slug, withAnswers }: { slug: string; withAnswers: boolean }) {
  return (
    <button
      type="button"
      className="kru-btn kru-btn--primary kru-btn--lg"
      onClick={() => {
        trackEvent("worksheet_print", { slug, stage: withAnswers ? "answers" : "worksheet" });
        window.print();
      }}
    >
      <Printer size={18} aria-hidden="true" />
      {withAnswers ? "พิมพ์ใบงาน + เฉลย (2 หน้า)" : "พิมพ์ใบงาน"}
    </button>
  );
}
