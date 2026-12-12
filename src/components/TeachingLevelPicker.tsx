"use client";

import { useId, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import {
  TEACHING_LEVEL_GROUPS,
  initiallyOpenGroups,
  legacyLevelsFor,
  teachingGroupSummary,
  toggleTeachingGroup,
} from "@/lib/memberSchool";

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
};

/**
 * "สอนชั้น" as folding groups (closed by default; a group with something
 * ticked starts open). Used by both the member-area card and the profile page
 * through SchoolInfoForm.
 */
export function TeachingLevelPicker({ value, onChange, disabled = false }: Props) {
  const baseId = useId();
  const [open, setOpen] = useState<string[]>(() => initiallyOpenGroups(value));
  // Legacy chips stay visible until the form is left, so an untick can be undone.
  const [savedLegacy] = useState<string[]>(() => value);

  const toggleOpen = (id: string) => setOpen((cur) => (cur.includes(id) ? cur.filter((g) => g !== id) : [...cur, id]));
  const toggleLevel = (level: string) => onChange(value.includes(level) ? value.filter((l) => l !== level) : [...value, level]);

  return (
    <fieldset className="kru-levels" disabled={disabled}>
      <legend className="kru-school-form__field-label">สอนชั้น (เลือกได้หลายชั้น)</legend>
      <div className="kru-levels__groups">
        {TEACHING_LEVEL_GROUPS.map((group) => {
          const isOpen = open.includes(group.id);
          const panelId = `${baseId}-${group.id}`;
          const summary = teachingGroupSummary(group, value);
          const all = group.levels.every((l) => value.includes(l));
          const legacy = legacyLevelsFor(group.id, savedLegacy);
          return (
            <div key={group.id} className="kru-levels__group" data-open={isOpen || undefined}>
              <button
                type="button"
                className="kru-levels__head"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleOpen(group.id)}
              >
                <ChevronRight size={18} aria-hidden="true" className="kru-levels__caret" />
                <span className="kru-levels__name">{group.label}</span>
                <span className="kru-levels__summary">{summary}</span>
              </button>
              <div id={panelId} className="kru-levels__panel" hidden={!isOpen} role="group" aria-label={group.label}>
                {legacy.map((l) => (
                  <Chip key={l.value} label={l.label} pressed={value.includes(l.value)} onClick={() => toggleLevel(l.value)} />
                ))}
                {group.levels.map((level) => (
                  <Chip key={level} label={level} pressed={value.includes(level)} onClick={() => toggleLevel(level)} />
                ))}
                <button type="button" className="kru-levels__all" onClick={() => onChange(toggleTeachingGroup(group.id, value))}>
                  {all ? "ล้าง" : "เลือกทั้งหมด"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function Chip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" className="kru-levels__chip" aria-pressed={pressed} onClick={onClick}>
      {pressed && <Check size={15} strokeWidth={3} aria-hidden="true" />}
      {label}
    </button>
  );
}
