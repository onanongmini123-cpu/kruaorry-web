import { parseBoardState, type BoardState } from "./model";

/*
 * Where a member's board lives (รอบ 1: in this browser only, never on the server):
 *   - the pages: localStorage "ka-wb-v1:<user id>" (shares of the paper, small);
 *   - pictures: IndexedDB "ka-wb-v1", store "images", key "<user id>:<picture id>" (a JPEG Blob).
 * A different member on the same browser has a different key, so boards never mix.
 */

export const BOARD_KEY_PREFIX = "ka-wb-v1:";
export const UI_KEY = "ka-wb-ui";
const DB_NAME = "ka-wb-v1";
const STORE = "images";

export function boardKey(userId: string): string {
  return `${BOARD_KEY_PREFIX}${userId}`;
}

export function loadBoard(userId: string): BoardState | null {
  try {
    const raw = window.localStorage.getItem(boardKey(userId));
    return raw ? parseBoardState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** False when the browser refused (storage full or blocked). */
export function saveBoard(userId: string, state: BoardState): boolean {
  try {
    window.localStorage.setItem(boardKey(userId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** The first-open welcome shows once per member on this browser. */
export const WELCOME_KEY_PREFIX = "ka-wb-welcome:";

export function welcomeSeen(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${WELCOME_KEY_PREFIX}${userId}`) === "1";
  } catch {
    return true; // storage blocked: do not show it on every visit
  }
}

export function markWelcomeSeen(userId: string): void {
  try {
    window.localStorage.setItem(`${WELCOME_KEY_PREFIX}${userId}`, "1");
  } catch {
    // Only a convenience.
  }
}

export interface UiPrefs { foldBar: boolean; foldSide: boolean }

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UI_KEY) ?? "{}") as Record<string, unknown>;
    return { foldBar: raw.fb === true, foldSide: raw.fs === true };
  } catch {
    return { foldBar: false, foldSide: false };
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    window.localStorage.setItem(UI_KEY, JSON.stringify({ fb: prefs.foldBar, fs: prefs.foldSide }));
  } catch {
    // A remembered layout is a convenience only.
  }
}

/* ---------- pictures (IndexedDB) ---------- */

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no IndexedDB"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? request.error ?? new Error("IndexedDB failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB aborted"));
  }));
}

export function saveImage(userId: string, id: string, blob: Blob): Promise<void> {
  return run("readwrite", (store) => store.put(blob, `${userId}:${id}`)).then(() => undefined);
}

export function loadImage(userId: string, id: string): Promise<Blob | null> {
  return run<unknown>("readonly", (store) => store.get(`${userId}:${id}`))
    .then((value) => (value instanceof Blob ? value : null))
    .catch(() => null);
}

/** Removes this member's pictures that no page uses any more. */
export async function pruneImages(userId: string, keep: ReadonlySet<string>): Promise<void> {
  try {
    const keys = await run<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
    const prefix = `${userId}:`;
    const unused = keys.filter((key): key is string => typeof key === "string" && key.startsWith(prefix) && !keep.has(key.slice(prefix.length)));
    if (unused.length === 0) return;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      for (const key of unused) tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Tidying up is best effort.
  }
}

/** A new picture id (letters, digits and dashes only, as parseBoardState expects). */
export function newImageId(): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return random.toLowerCase();
}

/** True when an error means the browser's storage is full. */
export function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED");
}

/**
 * A picture from a file or the clipboard, made at most 1400 px on its long side and saved as a
 * JPEG (quality 0.85) on a white background, like the prototype.
 */
export async function shrinkImage(file: Blob, maxSide = 1400): Promise<{ blob: Blob; ar: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("image decode failed"));
      image.src = url;
    });
    const w0 = img.naturalWidth;
    const h0 = img.naturalHeight;
    if (!w0 || !h0) throw new Error("empty image");
    const k = Math.min(1, maxSide / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * k));
    canvas.height = Math.max(1, Math.round(h0 * k));
    const g = canvas.getContext("2d");
    if (!g) throw new Error("no canvas");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.85));
    return { blob, ar: canvas.width / canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
