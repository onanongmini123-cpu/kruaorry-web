/**
 * Turns a recording or an uploaded sound file into a small MP3 for "สร้างเกมเอง" (076):
 * first 30 seconds only, quiet start/end cut off, mono, 22 kHz, about 48 kbit/s (30 s is
 * about 180 kB - under the bucket's 300 kB limit and light on students' mobile data).
 * MP3 plays on every phone, unlike the formats browsers record in (WebM/Opus, MP4/AAC).
 *
 * The pure helpers are unit-tested; prepareSound() needs a browser (Web Audio).
 * The encoder (@breezystack/lamejs, LGPL-3.0, unmodified) is loaded only when needed.
 */

export const SOUND_MAX_SECONDS = 30;
export const SOUND_RATE = 22050;
export const SOUND_KBPS = 48;
/** Shorter than this after trimming = nothing was recorded. */
export const SOUND_MIN_SECONDS = 0.3;

/** Sample range [start, end) without the quiet lead-in and tail (keeps a short pad). */
export function trimSilence(samples: Float32Array, rate: number, threshold = 0.015, padSeconds = 0.15): [number, number] {
  let first = -1;
  let last = -1;
  for (let index = 0; index < samples.length; index += 1) {
    if (Math.abs(samples[index]) >= threshold) {
      if (first < 0) first = index;
      last = index;
    }
  }
  if (first < 0) return [0, 0];
  const pad = Math.round(padSeconds * rate);
  return [Math.max(0, first - pad), Math.min(samples.length, last + 1 + pad)];
}

/** Gain that brings the loudest sample to ~-1 dB, at most x4 (quiet phone recordings). */
export function normalizeGain(samples: Float32Array): number {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) peak = Math.max(peak, Math.abs(samples[index]));
  if (peak <= 0) return 1;
  return Math.min(4, 0.89 / peak);
}

export function floatToInt16(samples: Float32Array, gain = 1): Int16Array {
  const out = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] * gain));
    out[index] = value < 0 ? Math.round(value * 0x8000) : Math.round(value * 0x7fff);
  }
  return out;
}

/** MP3 bytes for mono 16-bit samples. */
export async function encodeMp3(samples: Int16Array, rate = SOUND_RATE, kbps = SOUND_KBPS): Promise<Uint8Array> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, rate, kbps);
  const parts: Uint8Array[] = [];
  const frame = 1152;
  for (let start = 0; start < samples.length; start += frame) {
    const chunk = encoder.encodeBuffer(samples.subarray(start, start + frame));
    if (chunk.length > 0) parts.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
  }
  const tail = encoder.flush();
  if (tail.length > 0) parts.push(new Uint8Array(tail.buffer, tail.byteOffset, tail.byteLength));
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

export interface PreparedSound {
  blob: Blob;
  /** Length of the finished sound, rounded to 0.1 s. */
  seconds: number;
  /** The source was longer than 30 s and was cut to the first 30 s. */
  trimmed: boolean;
}

export type PrepareError = "type" | "empty";

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | null {
  if (typeof window === "undefined") return null;
  return (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext) ?? null;
}

async function decode(blob: Blob): Promise<AudioBuffer> {
  const Context = audioContextClass();
  if (!Context) throw new Error("no web audio");
  const context = new Context();
  try {
    const data = await blob.arrayBuffer();
    return await new Promise<AudioBuffer>((resolve, reject) => {
      // Callback form too: older Safari ignores the promise.
      const maybe = context.decodeAudioData(data, resolve, reject);
      if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
    });
  } finally {
    void context.close().catch(() => undefined);
  }
}

/** Mono, SOUND_RATE, at most `maxSeconds` from the start of `buffer`. */
async function resampleMono(buffer: AudioBuffer, maxSeconds: number): Promise<Float32Array> {
  const seconds = Math.min(buffer.duration, maxSeconds);
  const length = Math.max(1, Math.ceil(seconds * SOUND_RATE));
  const Offline = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const offline = new Offline(1, length, SOUND_RATE);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0).slice(0, length);
}

/** Browser only. Cuts, trims, evens the volume and encodes; errors: "type" (cannot read), "empty" (silent). */
export async function prepareSound(source: Blob): Promise<{ ok: true; value: PreparedSound } | { ok: false; code: PrepareError }> {
  let buffer: AudioBuffer;
  try {
    buffer = await decode(source);
  } catch {
    return { ok: false, code: "type" };
  }
  const trimmed = buffer.duration > SOUND_MAX_SECONDS + 0.05;
  let samples: Float32Array;
  try {
    samples = await resampleMono(buffer, SOUND_MAX_SECONDS);
  } catch {
    return { ok: false, code: "type" };
  }
  const [start, end] = trimSilence(samples, SOUND_RATE);
  if ((end - start) / SOUND_RATE < SOUND_MIN_SECONDS) return { ok: false, code: "empty" };
  const part = samples.subarray(start, end);
  const pcm = floatToInt16(part, normalizeGain(part));
  const bytes = await encodeMp3(pcm);
  return {
    ok: true,
    value: {
      blob: new Blob([bytes as BlobPart], { type: "audio/mpeg" }),
      seconds: Math.round((part.length / SOUND_RATE) * 10) / 10,
      trimmed,
    },
  };
}
