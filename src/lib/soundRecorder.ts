/**
 * Microphone recording for "สร้างเกมเอง" sounds (076): press to start, press to stop, and it
 * stops by itself at 30 seconds. The result is whatever the browser records (WebM/Opus or
 * MP4/AAC); prepareSound() turns it into a small MP3.
 */
import { SOUND_MAX_SECONDS } from "@/lib/soundEncode";

export type RecorderError = "unsupported" | "denied" | "error";

export interface Recording {
  /** Stops and returns the recording (resolves once, also after the 30 s auto-stop). */
  stop: () => Promise<Blob | null>;
  /** Stops without keeping anything and frees the microphone. */
  cancel: () => void;
}

export function canRecord(): boolean {
  return typeof window !== "undefined"
    && typeof window.MediaRecorder !== "undefined"
    && Boolean(navigator.mediaDevices?.getUserMedia);
}

export async function startRecording(onAutoStop: (blob: Blob | null) => void): Promise<{ ok: true; value: Recording } | { ok: false; code: RecorderError }> {
  if (!canRecord()) return { ok: false, code: "unsupported" };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (error) {
    const name = (error as { name?: string })?.name ?? "";
    return { ok: false, code: name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error" };
  }
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return { ok: false, code: "unsupported" };
  }
  const chunks: Blob[] = [];
  let cancelled = false;
  let settle: ((blob: Blob | null) => void) | null = null;
  const finished = new Promise<Blob | null>((resolve) => { settle = resolve; });
  recorder.ondataavailable = (event) => { if (event.data && event.data.size > 0) chunks.push(event.data); };
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    settle?.(cancelled || chunks.length === 0 ? null : new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || "audio/webm" }));
  };
  const timer = window.setTimeout(() => {
    if (recorder.state !== "inactive") {
      recorder.stop();
      void finished.then(onAutoStop);
    }
  }, SOUND_MAX_SECONDS * 1000);
  recorder.start(250);
  const stop = () => {
    window.clearTimeout(timer);
    if (recorder.state !== "inactive") recorder.stop();
    return finished;
  };
  return {
    ok: true,
    value: {
      stop,
      cancel: () => {
        cancelled = true;
        void stop();
      },
    },
  };
}
