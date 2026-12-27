/**
 * The only module that touches localStorage and sessionStorage (plan Section 14.1, lint rule 2).
 * Every call is wrapped so private browsing or a full disk never crashes the app.
 */
import type { ZodType } from 'zod';

const PREFIX = 'bakedesk:';

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readString(key: string): string | null {
  try {
    return store()?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string): void {
  try {
    store()?.setItem(PREFIX + key, value);
  } catch {
    // Storage is full or blocked; the app keeps working without the saved value.
  }
}

export function removeItem(key: string): void {
  try {
    store()?.removeItem(PREFIX + key);
  } catch {
    // Ignore, as above.
  }
}

/** Reads a JSON value and returns it only if it still matches the schema. */
export function readJson<T>(key: string, schema: ZodType<T>): T | null {
  const raw = readString(key);
  if (raw === null) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  writeString(key, JSON.stringify(value));
}

/** Calls `onChange` when another tab changes `key`. Returns an unsubscribe function. */
export function subscribe(key: string, onChange: (value: string | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: StorageEvent) => {
    if (event.storageArea === store() && event.key === PREFIX + key) onChange(event.newValue);
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

function sessionStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Like `readJson`, but from this tab's sessionStorage, which clears when the tab closes. */
export function readSessionJson<T>(key: string, schema: ZodType<T>): T | null {
  try {
    const raw = sessionStore()?.getItem(PREFIX + key) ?? null;
    if (raw === null) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSessionJson(key: string, value: unknown): void {
  try {
    sessionStore()?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // As above: the cart still works in memory.
  }
}

/*
 * Photos waiting to upload (D-215). They are too big for localStorage, so they wait in IndexedDB until Drive has them.
 * If IndexedDB can't open (some private browsing), they wait in memory and only survive while the app stays open.
 */
const PHOTO_DB = 'bakedesk-photos';
const PHOTO_STORE = 'photos';
const memoryPhotos = new Map<string, string>();
let photoDb: Promise<IDBDatabase | null> | null = null;

function openPhotoDb(): Promise<IDBDatabase | null> {
  photoDb ??= new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const request = indexedDB.open(PHOTO_DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(PHOTO_STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return photoDb;
}

async function photoRequest<T>(mode: IDBTransactionMode, run: (photos: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await openPhotoDb();
  if (!db) throw new Error('No IndexedDB');
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(PHOTO_STORE, mode).objectStore(PHOTO_STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
  });
}

/** Keeps a shrunk photo (JPEG base64) on this device until it uploads. */
export async function writePhoto(key: string, base64: string): Promise<void> {
  try {
    await photoRequest('readwrite', (photos) => photos.put(base64, key));
  } catch {
    memoryPhotos.set(key, base64);
  }
}

export async function readPhoto(key: string): Promise<string | null> {
  const remembered = memoryPhotos.get(key);
  if (remembered !== undefined) return remembered;
  try {
    const found = await photoRequest<unknown>('readonly', (photos) => photos.get(key));
    return typeof found === 'string' ? found : null;
  } catch {
    return null;
  }
}

export async function removePhoto(key: string): Promise<void> {
  memoryPhotos.delete(key);
  try {
    await photoRequest('readwrite', (photos) => photos.delete(key));
  } catch {
    // Nothing more to clean up.
  }
}
