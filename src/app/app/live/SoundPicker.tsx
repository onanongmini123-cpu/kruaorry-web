"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FolderOpen, Mic, RotateCcw, Trash2, Upload, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { SoundButton, formatSoundSeconds, stopAllSounds } from "@/components/live/SoundButton";
import {
  LIVE_QUIZ_SOUND_CONSENT_KEY,
  deletePicture,
  fetchMediaQuota,
  listMyFiles,
  makeSound,
  uploadPreparedSound,
  type MediaErrorCode,
  type MediaQuota,
  type MyFile,
} from "@/lib/liveQuizMedia";
import { isSoundPath } from "@/lib/liveQuizMediaPath";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import type { PreparedSound } from "@/lib/soundEncode";
import { SOUND_MAX_SECONDS } from "@/lib/soundEncode";
import { canRecord, startRecording, type Recording } from "@/lib/soundRecorder";

export type PickedSound = { snd: string } | null;
type Tab = "record" | "upload" | "mine";
type Phase = "idle" | "recording" | "processing" | "preview" | "uploading";

function readConsent(): boolean {
  try {
    return window.localStorage.getItem(LIVE_QUIZ_SOUND_CONSENT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveConsent(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(LIVE_QUIZ_SOUND_CONSENT_KEY, "1");
    else window.localStorage.removeItem(LIVE_QUIZ_SOUND_CONSENT_KEY);
  } catch {
    // Storage blocked: tick again next time.
  }
}

/**
 * Sound for a question or an answer choice (design A, 4 Dec 2026): a window of its own with
 * three tabs - record (press to start, press to stop, 30 s max), upload a file (cut to the
 * first 30 s), the teacher's own sounds. Every sound is previewed before it is uploaded, so
 * a bad take never uses up the limit. `mode="manage"` keeps the sound without picking it.
 */
export function SoundPicker({
  supabase,
  lang,
  title,
  value,
  mode = "pick",
  usage,
  onPick,
  onDeleted,
  onClose,
}: {
  supabase: SupabaseClient;
  lang: LiveLang;
  title: string;
  value?: string | null;
  mode?: "pick" | "manage";
  usage?: ReadonlyMap<string, number>;
  onPick?: (picked: PickedSound) => void;
  onDeleted?: (path: string) => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  const picking = mode === "pick" && Boolean(onPick);
  const current = isSoundPath(value) ? value : null;
  const [tab, setTab] = useState<Tab>(current ? "mine" : "record");
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [prepared, setPrepared] = useState<PreparedSound | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [quota, setQuota] = useState<MediaQuota | null>(null);
  const [sounds, setSounds] = useState<MyFile[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Closing with a recording or an unsaved sound asks first (4 Dec 2026: the teacher closed before saving). */
  const [leaving, setLeaving] = useState(false);
  const recordingRef = useRef<Recording | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const full = quota ? quota.used >= quota.max : false;
  const recordable = typeof window !== "undefined" && canRecord();

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [q, list] = await Promise.all([fetchMediaQuota(supabase), listMyFiles(supabase)]);
      if (!alive) return;
      setConsent(readConsent());
      if (q.ok) setQuota(q.value);
      if (list.ok) setSounds(list.value.filter((file) => file.kind === "sound"));
      else setLoadFailed(true);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [supabase]);

  // Free the microphone, the timer and the preview when the window closes.
  useEffect(() => () => {
    recordingRef.current?.cancel();
    if (timerRef.current) window.clearInterval(timerRef.current);
    stopAllSounds();
  }, []);
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const errorText = (code: MediaErrorCode) =>
    code === "quota" ? t.quotaFull(quota?.max ?? 10)
      : code === "type" ? t.soundErrType
        : code === "empty" ? t.soundErrEmpty
          : code === "size" ? t.soundErrSize
            : code === "auth" ? t.soundErrAuth
              : t.soundErrNetwork;

  const resetPreview = () => {
    stopAllSounds();
    setPrepared(null);
    setPreviewUrl(null);
    setNote(null);
    setPhase("idle");
    setElapsed(0);
  };

  const process = async (source: Blob | null) => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    recordingRef.current = null;
    if (!source) {
      setPhase("idle");
      return;
    }
    setPhase("processing");
    const made = await makeSound(source);
    if (!made.ok) {
      setPhase("idle");
      setMessage(errorText(made.code));
      return;
    }
    setPrepared(made.value);
    setPreviewUrl(URL.createObjectURL(made.value.blob));
    setNote(made.value.trimmed ? t.soundTrimmed : null);
    setPhase("preview");
  };

  const guard = (): boolean => {
    if (!consent) {
      setMessage(t.soundConsentNeeded);
      return false;
    }
    if (full) {
      setMessage(t.quotaFull(quota?.max ?? 10));
      return false;
    }
    return true;
  };

  const startRec = async () => {
    setMessage(null);
    if (!guard()) return;
    resetPreview();
    const started = await startRecording((blob) => void process(blob));
    if (!started.ok) {
      setMessage(started.code === "denied" ? t.micDenied : t.micUnsupported);
      return;
    }
    recordingRef.current = started.value;
    setElapsed(0);
    setPhase("recording");
    timerRef.current = window.setInterval(() => setElapsed((seconds) => Math.min(SOUND_MAX_SECONDS, seconds + 0.2)), 200);
  };

  const stopRec = async () => {
    const recording = recordingRef.current;
    if (!recording) return;
    setPhase("processing");
    await process(await recording.stop());
  };

  const chooseFile = async (file: File | undefined) => {
    setMessage(null);
    if (!file || !guard()) return;
    resetPreview();
    await process(file);
  };

  const acceptSound = async () => {
    if (!prepared) return;
    setMessage(null);
    if (!guard()) return;
    setPhase("uploading");
    const result = await uploadPreparedSound(supabase, prepared);
    if (!result.ok) {
      setPhase("preview");
      setMessage(errorText(result.code));
      if (result.code === "quota") setQuota((q) => (q ? { ...q, used: q.max } : q));
      return;
    }
    setQuota((q) => (q ? { ...q, used: q.used + 1 } : q));
    setSounds((list) => [{ path: result.value.path, kind: "sound", createdAt: new Date().toISOString(), bytes: prepared.blob.size }, ...(list ?? [])]);
    resetPreview();
    if (picking) onPick?.({ snd: result.value.path });
    else {
      setNote(t.soundSaved);
      setTab("mine");
    }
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
    setSounds((list) => (list ?? []).filter((file) => file.path !== path));
    setQuota((q) => (q ? { ...q, used: Math.max(0, q.used - 1) } : q));
    onDeleted?.(path);
  };

  const switchTab = (next: Tab) => {
    if (phase === "recording") recordingRef.current?.cancel();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    recordingRef.current = null;
    resetPreview();
    setMessage(null);
    setConfirming(null);
    setTab(next);
  };

  const requestClose = () => {
    if (phase === "recording" || phase === "preview" || phase === "processing") {
      setLeaving(true);
      return;
    }
    if (phase === "uploading") return;
    onClose();
  };

  const quotaLine = quota && (
    <div className="kru-live-quota">
      <span>{t.quotaUsed(quota.used, quota.max)}</span>
      <span className="kru-live-quota__bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, quota.max > 0 ? (quota.used / quota.max) * 100 : 100)}%` }} />
      </span>
    </div>
  );

  const consentBox = (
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
      <span><b>{t.soundConsentTitle}</b> {t.soundConsentText}</span>
    </label>
  );

  const preview = prepared && previewUrl && (phase === "preview" || phase === "uploading") && (
    <div className="kru-live-rec__preview">
      <p className="kru-live-rec__step">② {t.recordPreview}</p>
      <div className="kru-live-rec__player">
        <SoundButton src={previewUrl} label={t.playSound} stopLabel={t.stopSound} variant="tile" />
        <span className="kru-live-rec__len">{formatSoundSeconds(prepared.seconds)}</span>
      </div>
      <div className="kru-live-rec__actions">
        <Button
          variant="ghost"
          icon={RotateCcw}
          disabled={phase === "uploading"}
          onClick={() => (tab === "record" ? resetPreview() : fileRef.current?.click())}
        >
          {tab === "record" ? t.recordAgain : t.chooseAgain}
        </Button>
        <Button icon={Check} onClick={() => void acceptSound()} loading={phase === "uploading"}>
          {picking ? t.useSound : t.keepSound}
        </Button>
      </div>
    </div>
  );

  return (
    <div
      className="kru-live-picker__backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(event) => { if (event.key === "Escape") requestClose(); }}
    >
      <div className="kru-live-picker kru-live-sound">
        <div className="kru-live-picker__head">
          <h2>{title}</h2>
          <button type="button" className="kru-live-icon" onClick={requestClose} aria-label={t.close}><X size={20} aria-hidden="true" /></button>
        </div>

        {leaving && (
          <div className="kru-live-sound__leave" role="alertdialog" aria-label={phase === "recording" ? t.unsavedRecording : t.unsavedSound}>
            <p>{phase === "recording" ? t.unsavedRecording : t.unsavedSound}</p>
            <div>
              {phase === "recording" ? (
                <Button size="sm" variant="secondary" onClick={() => setLeaving(false)}>{t.keepRecording}</Button>
              ) : (
                <Button
                  size="sm"
                  icon={Check}
                  disabled={!prepared}
                  onClick={() => {
                    setLeaving(false);
                    void acceptSound();
                  }}
                >
                  {picking ? t.useSound : t.keepSound}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={onClose}>{t.closeAnyway}</Button>
            </div>
          </div>
        )}

        <div className="kru-live-picker__modes" role="tablist" aria-label={title}>
          {([
            { id: "record", label: t.tabRecord, icon: Mic },
            { id: "upload", label: t.tabUploadSound, icon: Upload },
            { id: "mine", label: t.tabMyFiles(sounds?.length ?? 0), icon: FolderOpen },
          ] as const).map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => switchTab(item.id)}>
              <item.icon size={18} aria-hidden="true" /> {item.label}
            </button>
          ))}
        </div>

        {tab === "record" && (
          <>
            <div className="kru-live-rec">
              {phase !== "preview" && phase !== "uploading" && (
                <div className="kru-live-rec__box">
                  <p className="kru-live-rec__step">① {phase === "recording" ? t.recording : t.recordReady}</p>
                  <button
                    type="button"
                    className="kru-live-rec__button"
                    data-recording={phase === "recording" ? "true" : "false"}
                    disabled={phase === "processing" || !recordable}
                    onClick={() => void (phase === "recording" ? stopRec() : startRec())}
                    aria-label={phase === "recording" ? t.recordStop : t.recordStart}
                  >
                    <i aria-hidden="true" />
                  </button>
                  <p className="kru-live-rec__timer" aria-live="polite">
                    {formatSoundSeconds(elapsed)} <small>/ {formatSoundSeconds(SOUND_MAX_SECONDS)}</small>
                  </p>
                  <p className="kru-live-hint">{phase === "processing" ? t.soundProcessing : recordable ? t.recordHint : t.micUnsupported}</p>
                </div>
              )}
              {preview}
            </div>
            {consentBox}
            {quotaLine}
          </>
        )}

        {tab === "upload" && (
          <>
            {phase !== "preview" && phase !== "uploading" && (
              <div className="kru-live-drop" data-disabled={!consent || full || phase === "processing" ? "true" : undefined}>
                <Upload size={40} aria-hidden="true" />
                <b>{phase === "processing" ? t.soundProcessing : t.uploadSoundTitle}</b>
                <span>{t.uploadSoundHint}</span>
                <Button onClick={() => fileRef.current?.click()} disabled={!consent || full} loading={phase === "processing"}>{t.uploadSoundButton}</Button>
              </div>
            )}
            {preview}
            {consentBox}
            {quotaLine}
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg"
          hidden
          onChange={(event) => {
            void chooseFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {tab === "mine" && (
          <>
            {quotaLine}
            {sounds === null && !loadFailed && <p className="kru-live-hint" role="status">{t.mineLoading}</p>}
            {loadFailed && <p className="kru-live-error">{t.mineLoadError}</p>}
            {sounds && sounds.length === 0 && <p className="kru-live-hint">{t.mySoundsEmpty}</p>}
            {sounds && sounds.length > 0 && (
              <ul className="kru-live-sounds">
                {sounds.map((sound, index) => {
                  const used = usage?.get(sound.path) ?? 0;
                  return (
                    <li key={sound.path} data-current={sound.path === current ? "true" : undefined}>
                      <SoundButton path={sound.path} label={t.playSound} stopLabel={t.stopSound} variant="mini" />
                      <span className="kru-live-sounds__name">
                        <b>{t.kindSound} {sounds.length - index}</b>
                        <small>{t.mineUsed(used)}</small>
                      </span>
                      {picking && (
                        <Button size="sm" variant={sound.path === current ? "primary" : "secondary"} onClick={() => onPick?.({ snd: sound.path })}>
                          {t.pickSound}
                        </Button>
                      )}
                      <button
                        type="button"
                        className="kru-live-icon kru-live-icon--danger"
                        aria-label={t.deleteFile}
                        title={t.deleteFile}
                        disabled={busy}
                        onClick={() => setConfirming(sound.path)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                      {confirming === sound.path && (
                        <span className="kru-live-sounds__confirm" role="alert">
                          <span>{t.confirmDeleteFile(used)}</span>
                          <Button size="sm" className="kru-live-mine__yes" onClick={() => void remove(sound.path)} loading={busy}>{t.confirmDeleteYes}</Button>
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

        {note && <p className="kru-live-hint" role="status">{note}</p>}
        {message && <p className="kru-live-error" role="alert">{message}</p>}

        {picking && current && (
          <div className="kru-live-picker__foot">
            <Button variant="ghost" icon={Trash2} onClick={() => onPick?.(null)}>{t.removeSound}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
