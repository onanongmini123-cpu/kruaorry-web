"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Camera, ImageIcon, Mic, Smile, Star, Trash2, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";
import { isPicture } from "@/lib/liveQuiz";
import {
  LIVE_QUIZ_MEDIA_CONSENT_KEY,
  deletePicture,
  fetchMediaQuota,
  listMyFiles,
  uploadPicture,
  type MediaQuota,
  type MyPicture,
} from "@/lib/liveQuizMedia";
import { isMediaPath } from "@/lib/liveQuizMediaPath";
import { PICTURE_GROUPS } from "@/lib/liveQuizPictures";
import { liveText, type LiveLang } from "@/lib/liveQuizText";

export type PickedPicture = { pic: string } | { img: string } | null;
type Tab = "emoji" | "upload" | "mine";

function readConsent(): boolean {
  try {
    return window.localStorage.getItem(LIVE_QUIZ_MEDIA_CONSENT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveConsent(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(LIVE_QUIZ_MEDIA_CONSENT_KEY, "1");
    else window.localStorage.removeItem(LIVE_QUIZ_MEDIA_CONSENT_KEY);
  } catch {
    // Storage blocked: the box simply has to be ticked again next time.
  }
}

/**
 * Picture for a question or an answer choice (design A, 4 Dec 2026): three tabs -
 * emoji library, upload a picture, the teacher's own pictures (with delete to free the quota).
 * `mode="manage"` is the "รูปของฉัน" window from the live quiz home page (no picking).
 */
export function PicturePicker({
  supabase,
  lang,
  title,
  value,
  allowEmoji = true,
  mode = "pick",
  usage,
  onPick,
  onDeleted,
  onRecordSound,
  onClose,
}: {
  supabase: SupabaseClient;
  lang: LiveLang;
  title: string;
  value?: { pic?: string; img?: string | null };
  allowEmoji?: boolean;
  mode?: "pick" | "manage";
  /** How many of the teacher's sets use each picture. */
  usage?: ReadonlyMap<string, number>;
  onPick?: (picked: PickedPicture) => void;
  /** A picture was deleted for good: drop it from anything still pointing at it. */
  onDeleted?: (path: string) => void;
  /** "ไฟล์ของฉัน" (manage mode, 076): open the sound window to record or upload a sound. */
  onRecordSound?: () => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  const picking = mode === "pick" && Boolean(onPick);
  const currentImg = isMediaPath(value?.img) ? value?.img : undefined;
  const [tab, setTab] = useState<Tab>(() => (currentImg || mode === "manage" ? "mine" : value?.pic && allowEmoji ? "emoji" : "upload"));
  const [groupId, setGroupId] = useState(PICTURE_GROUPS[0].id);
  const [own, setOwn] = useState("");
  const [quota, setQuota] = useState<MediaQuota | null>(null);
  const [pictures, setPictures] = useState<MyPicture[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<"all" | "picture" | "sound">("all");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const group = PICTURE_GROUPS.find((item) => item.id === groupId) ?? PICTURE_GROUPS[0];
  const ownOk = isPicture(own);
  const full = quota ? quota.used >= quota.max : false;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [q, list] = await Promise.all([fetchMediaQuota(supabase), listMyFiles(supabase)]);
      if (!alive) return;
      setConsent(readConsent());
      if (q.ok) setQuota(q.value);
      // Picking: pictures only. "ไฟล์ของฉัน" (manage): pictures and sounds (076).
      if (list.ok) setPictures(mode === "manage" ? list.value : list.value.filter((file) => file.kind === "picture"));
      else setLoadFailed(true);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [supabase, mode]);

  const errorText = (code: string) =>
    code === "quota" ? t.quotaFull(quota?.max ?? 10)
      : code === "type" ? t.uploadErrType
        : code === "size" ? t.uploadErrSize
          : code === "auth" ? t.uploadErrAuth
            : t.uploadErrNetwork;

  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    if (!consent) {
      setMessage(t.consentNeeded);
      return;
    }
    if (full) {
      setMessage(t.quotaFull(quota?.max ?? 10));
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await uploadPicture(supabase, file);
    setBusy(false);
    if (!result.ok) {
      setMessage(errorText(result.code));
      if (result.code === "quota") setQuota((current) => (current ? { ...current, used: current.max } : current));
      return;
    }
    const added: MyPicture = { path: result.value, kind: "picture", createdAt: new Date().toISOString(), bytes: 0 };
    setPictures((current) => [added, ...(current ?? [])]);
    setQuota((current) => (current ? { ...current, used: current.used + 1 } : current));
    if (picking) onPick?.({ img: result.value });
    else setTab("mine");
  };

  const remove = async (path: string) => {
    setBusy(true);
    setMessage(null);
    const result = await deletePicture(supabase, path);
    setBusy(false);
    setConfirming(null);
    if (!result.ok) {
      setMessage(t.pictureDeleteError);
      return;
    }
    setPictures((current) => (current ?? []).filter((picture) => picture.path !== path));
    setQuota((current) => (current ? { ...current, used: Math.max(0, current.used - 1) } : current));
    onDeleted?.(path);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void upload(event.dataTransfer.files?.[0]);
  };

  const tabs: { id: Tab; label: string; icon: typeof Smile }[] = [
    ...(allowEmoji && mode === "pick" ? [{ id: "emoji" as const, label: t.tabEmoji, icon: Smile }] : []),
    { id: "upload", label: t.tabUpload, icon: Camera },
    { id: "mine", label: mode === "manage" ? t.tabMyFiles(pictures?.length ?? quota?.used ?? 0) : t.tabMine(pictures?.length ?? quota?.used ?? 0), icon: ImageIcon },
  ];

  const quotaLine = quota && (
    <div className="kru-live-quota">
      <span>{t.quotaUsed(quota.used, quota.max)}</span>
      <span className="kru-live-quota__bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, quota.max > 0 ? (quota.used / quota.max) * 100 : 100)}%` }} />
      </span>
    </div>
  );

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

        <div className="kru-live-picker__modes" role="tablist" aria-label={t.pictureLibrary}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => { setTab(item.id); setMessage(null); setConfirming(null); }}
            >
              <item.icon size={18} aria-hidden="true" /> {item.label}
            </button>
          ))}
        </div>

        {tab === "emoji" && (
          <>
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
                    aria-pressed={picture === value?.pic}
                    aria-label={picture}
                    onClick={() => onPick?.({ pic: picture })}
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
              <Button variant="secondary" onClick={() => onPick?.({ pic: own.trim() })} disabled={!ownOk}>{t.pictureUse}</Button>
              {own.trim() && !ownOk && <span className="kru-live-error">{t.pictureInvalid}</span>}
            </div>
          </>
        )}

        {tab === "upload" && (
          <>
            <div
              className="kru-live-drop"
              data-dragging={dragging ? "true" : undefined}
              data-disabled={!consent || full || busy ? "true" : undefined}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <Camera size={40} aria-hidden="true" />
              <b>{busy ? t.uploading : t.uploadTitle}</b>
              <span>{t.uploadHint}</span>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  void upload(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Button onClick={() => fileRef.current?.click()} disabled={!consent || full} loading={busy}>{t.uploadButton}</Button>
            </div>
            <label className="kru-live-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => {
                  setConsent(event.target.checked);
                  saveConsent(event.target.checked);
                  if (event.target.checked) setMessage(null);
                }}
              />
              <span><b>{t.consentTitle}</b> {t.consentText}</span>
            </label>
            {quotaLine}
            {full && <p className="kru-live-hint">{t.quotaFull(quota?.max ?? 10)}{(quota?.max ?? 10) <= 10 ? ` · ${t.quotaPaidHint}` : ""}</p>}
          </>
        )}

        {tab === "mine" && (
          <>
            {quotaLine}
            {mode === "manage" && pictures && (
              <div className="kru-live-files__bar">
                <div className="kru-live-picker__tabs" role="tablist" aria-label={t.myPictures}>
                  {([
                    ["all", t.filterAll(pictures.length)],
                    ["picture", t.filterPictures(pictures.filter((file) => file.kind === "picture").length)],
                    ["sound", t.filterSounds(pictures.filter((file) => file.kind === "sound").length)],
                  ] as const).map(([id, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>{label}</button>
                  ))}
                </div>
                {onRecordSound && <Button variant="secondary" size="sm" icon={Mic} onClick={onRecordSound}>{t.recordSoundButton}</Button>}
              </div>
            )}
            {pictures === null && !loadFailed && <p className="kru-live-hint" role="status">{t.mineLoading}</p>}
            {loadFailed && <p className="kru-live-error">{t.mineLoadError}</p>}
            {pictures && pictures.length === 0 && <p className="kru-live-hint">{mode === "manage" ? t.filesEmpty : t.mineEmpty}</p>}
            {pictures && pictures.length > 0 && (
              <ul className="kru-live-mine">
                {pictures.filter((file) => filter === "all" || file.kind === filter).map((picture) => {
                  const used = usage?.get(picture.path) ?? 0;
                  return (
                    <li key={picture.path} data-current={picture.path === currentImg ? "true" : undefined}>
                      {picture.kind === "sound" ? (
                        <span className="kru-live-mine__sound">
                          <span className="kru-live-mine__kind">{t.kindSound}</span>
                          <SoundButton path={picture.path} label={t.playSound} stopLabel={t.stopSound} variant="tile" />
                        </span>
                      ) : (
                      <button
                        type="button"
                        className="kru-live-mine__pick"
                        aria-pressed={picture.path === currentImg}
                        aria-label={picking ? t.pickPicture : t.myPictures}
                        disabled={!picking}
                        onClick={() => onPick?.({ img: picture.path })}
                      >
                        <QuizImage path={picture.path} />
                        {picture.path === currentImg && <Star size={16} fill="currentColor" aria-hidden="true" className="kru-live-mine__on" />}
                        {mode === "manage" && <span className="kru-live-mine__kind">{t.kindPicture}</span>}
                      </button>
                      )}
                      <span className="kru-live-mine__used">{t.mineUsed(used)}</span>
                      <button
                        type="button"
                        className="kru-live-mine__delete"
                        aria-label={mode === "manage" ? t.deleteFile : t.deletePicture}
                        title={mode === "manage" ? t.deleteFile : t.deletePicture}
                        disabled={busy}
                        onClick={() => setConfirming(picture.path)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                      {confirming === picture.path && (
                        <span className="kru-live-mine__confirm" role="alert">
                          <span>{mode === "manage" ? t.confirmDeleteFile(used) : t.confirmDelete(used)}</span>
                          <Button size="sm" className="kru-live-mine__yes" onClick={() => void remove(picture.path)} loading={busy}>{t.confirmDeleteYes}</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>{t.cancel}</Button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="kru-live-hint">{t.mineNote}</p>
          </>
        )}

        {message && <p className="kru-live-error" role="alert">{message}</p>}

        {picking && (value?.pic || currentImg) && (
          <div className="kru-live-picker__foot">
            <Button variant="ghost" icon={Trash2} onClick={() => onPick?.(null)}>{t.removePicture}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
