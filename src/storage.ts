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
