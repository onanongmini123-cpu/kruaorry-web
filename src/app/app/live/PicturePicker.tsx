"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui";
import { isPicture } from "@/lib/liveQuiz";
import { PICTURE_GROUPS } from "@/lib/liveQuizPictures";
import { liveText, type LiveLang } from "@/lib/liveQuizText";

/** Picture library for one question: emoji grouped by topic, or the teacher's own emoji. */
export function PicturePicker({
  lang,
  title,
  value,
  onPick,
  onClose,
}: {
  lang: LiveLang;
  title: string;
  value: string | undefined;
  onPick: (picture: string | undefined) => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  const [groupId, setGroupId] = useState(PICTURE_GROUPS[0].id);
  const [own, setOwn] = useState("");
  const group = PICTURE_GROUPS.find((item) => item.id === groupId) ?? PICTURE_GROUPS[0];
  const ownOk = isPicture(own);

  return (
    <div
      className="kru-live-picker__backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
    >
      <div className="kru-live-picker">
        <div className="kru-live-picker__head">
          <h2>{title}</h2>
          <button type="button" className="kru-live-icon" onClick={onClose} aria-label={t.close}><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="kru-live-picker__tabs" role="tablist" aria-label={t.pictureLibrary}>
          {PICTURE_GROUPS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === group.id}
              onClick={() => setGroupId(item.id)}
            >
              <span aria-hidden="true">{item.pictures[0]}</span> {item.name[lang]}
            </button>
          ))}
        </div>
        <ul className="kru-live-picker__grid" role="tabpanel" aria-label={group.name[lang]}>
          {group.pictures.map((picture) => (
            <li key={picture}>
              <button
                type="button"
                className="kru-pic"
                aria-pressed={picture === value}
                aria-label={picture}
                onClick={() => onPick(picture)}
              >
                {picture}
              </button>
            </li>
          ))}
        </ul>
        <div className="kru-live-picker__own">
          <label htmlFor="live-own-picture">{t.pictureOwn}</label>
          <input
            id="live-own-picture"
            className="kru-input"
            value={own}
            maxLength={16}
            placeholder={t.pictureOwnHint}
            onChange={(event) => setOwn(event.target.value)}
          />
          <Button variant="secondary" onClick={() => onPick(own.trim())} disabled={!ownOk}>{t.pictureUse}</Button>
          {own.trim() && !ownOk && <span className="kru-live-error">{t.pictureInvalid}</span>}
        </div>
        {value && (
          <div className="kru-live-picker__foot">
            <Button variant="ghost" icon={Trash2} onClick={() => onPick(undefined)}>{t.removePicture}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
