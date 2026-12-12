"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { School, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { SchoolInfoForm } from "@/components/SchoolInfoForm";
import { trackEvent } from "@/lib/analytics";
import {
  clearMySchoolInfo,
  dismissSchoolPrompt,
  fetchMySchoolInfo,
  schoolDisplay,
  shouldShowSchoolPrompt,
  siteUsedOnThisDevice,
  type MySchoolInfo,
} from "@/lib/memberSchool";
import { friendlyErrorMessage } from "@/lib/userMessages";

/**
 * (ก) The small "คุณครูสอนที่โรงเรียนไหนคะ?" card on the member home.
 * It loads its own data after the page is up and renders nothing unless
 * `shouldShowSchoolPrompt` says so — including when 091 is not applied yet.
 */
export function SchoolPromptCard({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const [info, setInfo] = useState<MySchoolInfo | null>(null);
  const [visible, setVisible] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [busy, setBusy] = useState(false);
  const shownFor = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchMySchoolInfo(supabase).then((loaded) => {
      if (cancelled) return;
      setInfo(loaded);
      const show = shouldShowSchoolPrompt(loaded, siteUsedOnThisDevice());
      setVisible(show);
      if (show && shownFor.current !== userId) {
        shownFor.current = userId;
        trackEvent("school_prompt_shown");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  const later = async () => {
    setBusy(true);
    trackEvent("school_prompt_dismissed");
    try {
      await dismissSchoolPrompt(supabase);
    } catch {
      // Hiding still wins; at worst the card comes back next visit.
    } finally {
      setBusy(false);
      setVisible(false);
    }
  };

  if (thanks) {
    return (
      <p role="status" className="kru-school-card__thanks">
        ขอบคุณค่ะ บันทึกโรงเรียนแล้ว แก้หรือลบได้ที่หน้าโปรไฟล์
      </p>
    );
  }
  if (!visible) return null;

  return (
    <section className="kru-school-card" aria-labelledby="school-card-title">
      <div className="kru-school-card__head">
        <span className="kru-school-card__icon" aria-hidden="true"><School size={22} /></span>
        <div>
          <h2 id="school-card-title">คุณครูสอนที่โรงเรียนไหนคะ?</h2>
          <p>เพื่อแนะนำสื่อที่เพื่อนครูในจังหวัดเดียวกันใช้</p>
        </div>
      </div>
      <SchoolInfoForm
        supabase={supabase}
        initial={info}
        disabled={busy}
        onSaved={() => {
          trackEvent("school_prompt_saved");
          setVisible(false);
          setThanks(true);
        }}
        secondaryActions={
          <Button type="button" variant="ghost" onClick={() => void later()} disabled={busy}>
            ไว้ทีหลัง
          </Button>
        }
      />
      <style jsx>{`
        .kru-school-card { display: grid; gap: var(--sp-5); margin-top: var(--sp-6); padding: var(--sp-6); border: 1px solid var(--border-brand); border-radius: var(--r-card); background: var(--surface-card); box-shadow: var(--shadow-xs); min-width: 0; }
        .kru-school-card__head { display: flex; align-items: flex-start; gap: var(--sp-3); }
        .kru-school-card__icon { flex: 0 0 auto; display: grid; place-items: center; width: 40px; height: 40px; border-radius: var(--r-pill); background: var(--brand-soft); color: var(--brand); }
        .kru-school-card h2 { font-size: var(--fs-20); color: var(--text-strong); }
        .kru-school-card p { margin-top: var(--sp-1); color: var(--text-muted); font-size: var(--fs-14); }
        @media (max-width: 560px) { .kru-school-card { padding: var(--sp-5); } }
      `}</style>
      <style jsx global>{`
        .kru-school-card__thanks { margin-top: var(--sp-6); padding: var(--sp-4); border-radius: var(--r-md); background: var(--status-success-bg); color: var(--status-success-fg); }
      `}</style>
    </section>
  );
}

/**
 * (ข) "โรงเรียนของฉัน" on the profile page: same fields plus ตำแหน่ง, and a
 * button that deletes it all. Renders nothing until 091 is live.
 */
export function MySchoolSection({ supabase }: { supabase: SupabaseClient }) {
  const [info, setInfo] = useState<MySchoolInfo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchMySchoolInfo(supabase).then((value) => {
      if (cancelled) return;
      setInfo(value);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  if (!loaded || !info) return null;
  const current = schoolDisplay(info);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await clearMySchoolInfo(supabase);
      setInfo(await fetchMySchoolInfo(supabase));
      setFormKey((k) => k + 1);
      setMessage("ลบข้อมูลโรงเรียนแล้ว");
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "ลบข้อมูลโรงเรียนไม่สำเร็จ"));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <section className="kru-my-school" aria-labelledby="my-school-heading">
      <div className="kru-my-school__head">
        <School size={22} aria-hidden="true" />
        <div>
          <h2 id="my-school-heading">โรงเรียนของฉัน</h2>
          <p>{current ? `${current.name}${current.province ? ` · ${current.province}` : ""}` : "ยังไม่ได้ระบุ (ไม่บังคับ)"}</p>
        </div>
      </div>
      <SchoolInfoForm
        key={formKey}
        supabase={supabase}
        initial={info}
        showJobRole
        disabled={busy}
        onSaved={(saved) => {
          if (saved) setInfo(saved);
          setError(null);
          setMessage("บันทึกข้อมูลโรงเรียนแล้ว");
        }}
        secondaryActions={
          current &&
          (confirming ? (
            <span className="kru-my-school__confirm">
              <span>ลบข้อมูลโรงเรียนทั้งหมด?</span>
              <Button type="button" variant="secondary" icon={Trash2} onClick={() => void remove()} loading={busy}>
                ยืนยันลบ
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                ยกเลิก
              </Button>
            </span>
          ) : (
            <Button type="button" variant="ghost" icon={Trash2} onClick={() => { setConfirming(true); setMessage(null); }} disabled={busy}>
              ลบข้อมูลโรงเรียน
            </Button>
          ))
        }
      />
      {error && <p role="alert" className="kru-my-school__error">{error}</p>}
      {message && <p role="status" className="kru-my-school__success">{message}</p>}
      <style jsx>{`
        .kru-my-school { display: grid; gap: var(--sp-5); padding: var(--sp-6); border: 1px solid var(--border-subtle); border-radius: var(--r-card); background: var(--surface-card); box-shadow: var(--shadow-xs); min-width: 0; }
        .kru-my-school__head { display: flex; align-items: flex-start; gap: var(--sp-3); color: var(--brand); }
        .kru-my-school h2 { font-size: var(--fs-18); color: var(--text-strong); }
        .kru-my-school__head p { margin-top: var(--sp-1); color: var(--text-muted); font-size: var(--fs-14); }
        .kru-my-school__confirm { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
        .kru-my-school__confirm > span { font-size: var(--fs-14); color: var(--status-danger-fg); }
        .kru-my-school__error, .kru-my-school__success { padding: var(--sp-4); border-radius: var(--r-md); }
        .kru-my-school__error { background: var(--status-danger-bg); color: var(--status-danger-fg); }
        .kru-my-school__success { background: var(--status-success-bg); color: var(--status-success-fg); }
        @media (max-width: 560px) { .kru-my-school { padding: var(--sp-5); } }
      `}</style>
    </section>
  );
}
