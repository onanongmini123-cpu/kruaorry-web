"use client";

import Link from "next/link";
import { ArrowRight, School } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { SCHOOL_PATH, SCHOOL_PILOT_OPEN, formatBaht, schoolPackSavings } from "@/lib/schoolPack";
import "./SchoolPackCard.css";

export type SchoolPackCardPlacement = "pricing" | "membership_wizard";

/**
 * The school-pack card right under Teacher Pro, on the home pricing and in the membership wizard.
 * The whole card is one link to /school. Every number comes from src/lib/schoolPack.ts.
 */
export function SchoolPackCard({ placement, pilotOpen = SCHOOL_PILOT_OPEN, className = "" }: {
  placement: SchoolPackCardPlacement;
  pilotOpen?: boolean;
  className?: string;
}) {
  const s = schoolPackSavings(pilotOpen);
  return (
    <Link
      href={SCHOOL_PATH}
      className={`kru-school-card-cta ${className}`.trim()}
      data-placement={placement}
      onClick={() => trackEvent("school_cta_click", { placement })}
    >
      <span className="kru-school-card-cta__head">
        <span className="kru-school-card-cta__title"><School size={22} aria-hidden="true" /> แพ็กโรงเรียน</span>
        <span className="kru-school-card-cta__badge">ประหยัดสูงสุด {s.maxSavingPercent}%</span>
      </span>
      <span className="kru-school-card-cta__lead">ครูทั้งโรงเรียนใช้ Pro ทั้งปี</span>
      <span className="kru-school-card-cta__price">
        เฉลี่ยเหลือคนละ {formatBaht(s.minEach)}–{formatBaht(s.maxEach)} บาท/ปี
      </span>
      <span className="kru-school-card-cta__was">
        จากปกติคนละ <s>{formatBaht(s.single)}</s> บาท
      </span>
      <span className="kru-school-card-cta__fine">คิดเมื่อใช้ครบจำนวนที่นั่งในแพ็ก</span>
      <span className="kru-school-card-cta__example">
        <strong>ครู {s.example.teachers} คน</strong>
        <span>
          ซื้อรายคน {formatBaht(s.example.singleTotal)} → แพ็ก {formatBaht(s.example.pack)}
          <br />
          <b>ประหยัด {formatBaht(s.example.save)} บาท</b>
        </span>
      </span>
      <span className="kru-school-card-cta__button">
        ดูแพ็กโรงเรียน <ArrowRight size={18} aria-hidden="true" />
      </span>
    </Link>
  );
}
