"use client";

import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Search, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import {
  JOB_ROLES,
  SCHOOL_SEARCH_MIN_CHARS,
  TEACHING_LEVELS,
  THAI_PROVINCES,
  normalizeSchoolQuery,
  saveMySchoolInfo,
  schoolInputError,
  schoolResultLabel,
  searchSchools,
  type JobRole,
  type MySchoolInfo,
  type SchoolSearchResult,
} from "@/lib/memberSchool";
import { friendlyErrorMessage } from "@/lib/userMessages";
import "./SchoolInfoForm.css";

export const SCHOOL_PRIVACY_NOTE = "ใช้เพื่อแนะนำสื่อและแพ็กโรงเรียนเท่านั้น ไม่เปิดเผยต่อผู้อื่น แก้หรือลบได้ที่หน้าโปรไฟล์";

type Props = {
  supabase: SupabaseClient;
  initial: MySchoolInfo | null;
  /** The profile page also asks ตำแหน่ง; the short card does not. */
  showJobRole?: boolean;
  onSaved: (info: MySchoolInfo | null) => void;
  /** Extra buttons next to บันทึก (ไว้ทีหลัง on the card, ลบข้อมูลโรงเรียน on the profile). */
  secondaryActions?: ReactNode;
  disabled?: boolean;
  saveLabel?: string;
};

function initialSelected(info: MySchoolInfo | null): SchoolSearchResult | null {
  if (!info?.schoolId || !info.schoolName) return null;
  return { id: info.schoolId, name: info.schoolName, amphoe: info.amphoe, province: info.province ?? "", districtOffice: info.districtOffice };
}

export function SchoolInfoForm({ supabase, initial, showJobRole = false, onSaved, secondaryActions, disabled = false, saveLabel = "บันทึก" }: Props) {
  const listId = useId();
  const [selected, setSelected] = useState<SchoolSearchResult | null>(() => initialSelected(initial));
  const [custom, setCustom] = useState(() => Boolean(initial?.schoolNameCustom && !initial.schoolId));
  const [customName, setCustomName] = useState(initial?.schoolNameCustom ?? "");
  const [province, setProvince] = useState(initial && !initial.schoolId ? initial.province ?? "" : "");
  const [levels, setLevels] = useState<string[]>(initial?.teachingLevels ?? []);
  const [jobRole, setJobRole] = useState<JobRole | "">(initial?.jobRole ?? "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SchoolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchSeq = useRef(0);

  const q = normalizeSchoolQuery(query);
  const longEnough = Array.from(q).length >= SCHOOL_SEARCH_MIN_CHARS;

  useEffect(() => {
    if (selected || custom || !longEnough) return;
    const seq = ++searchSeq.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const found = await searchSchools(supabase, q);
      if (seq !== searchSeq.current) return;
      setResults(found);
      setSearched(true);
      setSearching(false);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [q, longEnough, selected, custom, supabase]);

  const toggleLevel = (level: string) =>
    setLevels((current) => (current.includes(level) ? current.filter((l) => l !== level) : [...current, level]));

  const choose = (school: SchoolSearchResult) => {
    setSelected(school);
    setQuery("");
    setResults([]);
    setSearched(false);
    setError(null);
  };

  const save = async () => {
    const input = {
      schoolId: custom ? null : selected?.id ?? null,
      schoolNameCustom: custom ? customName : null,
      province: custom ? province || null : null,
      teachingLevels: levels,
      jobRole: jobRole || null,
    };
    const problem = schoolInputError(input);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(await saveMySchoolInfo(supabase, input));
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "บันทึกข้อมูลโรงเรียนไม่สำเร็จ ลองใหม่อีกครั้งนะคะ"));
    } finally {
      setSaving(false);
    }
  };

  const busy = disabled || saving;
  const showList = !selected && !custom && longEnough && (results.length > 0 || (searched && !searching));

  return (
    <div className="kru-school-form">
      {custom ? (
        <div className="kru-school-form__custom">
          <Input label="ชื่อโรงเรียน" value={customName} maxLength={200} onChange={(e) => setCustomName(e.target.value)} disabled={busy} placeholder="เช่น โรงเรียนบ้าน…" />
          <Select
            label="จังหวัด"
            value={province}
            onChange={setProvince}
            disabled={busy}
            options={[{ value: "", label: "เลือกจังหวัด" }, ...THAI_PROVINCES.map((p) => ({ value: p, label: p }))]}
          />
          <button type="button" className="kru-school-form__link" onClick={() => { setCustom(false); setError(null); }} disabled={busy}>
            กลับไปค้นหาจากรายชื่อ
          </button>
        </div>
      ) : selected ? (
        <div className="kru-school-form__chosen">
          <span className="kru-school-form__field-label">โรงเรียน</span>
          <div className="kru-school-form__chosen-box">
            <strong>{selected.name}</strong>
            <span>{[selected.amphoe, selected.province].filter(Boolean).join(" · ")}</span>
            <button type="button" className="kru-school-form__change" onClick={() => setSelected(null)} disabled={busy} aria-label="เปลี่ยนโรงเรียน">
              <X size={16} aria-hidden="true" /> เปลี่ยน
            </button>
          </div>
        </div>
      ) : (
        <div className="kru-school-form__search">
          <Input
            label="ค้นหาโรงเรียน"
            icon={Search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="พิมพ์ชื่อโรงเรียน อย่างน้อย 2 ตัวอักษร"
            disabled={busy}
            autoComplete="off"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
          />
          {showList && (
            <ul id={listId} className="kru-school-form__results" role="listbox" aria-label="ผลการค้นหาโรงเรียน">
              {results.map((school) => (
                <li key={school.id} role="option" aria-selected={false}>
                  <button type="button" onClick={() => choose(school)} disabled={busy}>
                    {schoolResultLabel(school)}
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="kru-school-form__empty">ไม่พบโรงเรียนชื่อนี้</li>}
            </ul>
          )}
          <button type="button" className="kru-school-form__link" onClick={() => { setCustom(true); setCustomName(customName || q); setError(null); }} disabled={busy}>
            หาโรงเรียนไม่เจอ
          </button>
        </div>
      )}

      <fieldset className="kru-school-form__levels" disabled={busy}>
        <legend className="kru-school-form__field-label">สอนชั้น (เลือกได้หลายชั้น)</legend>
        <div className="kru-school-form__chips">
          {TEACHING_LEVELS.map((level) => (
            <button key={level} type="button" className="kru-school-form__chip" aria-pressed={levels.includes(level)} onClick={() => toggleLevel(level)}>
              {level}
            </button>
          ))}
        </div>
      </fieldset>

      {showJobRole && (
        <Select
          label="ตำแหน่ง"
          value={jobRole}
          onChange={(v) => setJobRole(v as JobRole | "")}
          disabled={busy}
          options={[{ value: "", label: "ไม่ระบุ" }, ...JOB_ROLES.map((r) => ({ value: r.value, label: r.label }))]}
        />
      )}

      {error && <p role="alert" className="kru-school-form__error">{error}</p>}

      <div className="kru-school-form__actions">
        <Button type="button" onClick={() => void save()} loading={saving} disabled={disabled}>
          {saveLabel}
        </Button>
        {secondaryActions}
      </div>
      <p className="kru-school-form__note">{SCHOOL_PRIVACY_NOTE}</p>
    </div>
  );
}
