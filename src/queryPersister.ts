/** Saves the TanStack Query cache through src/storage.ts so the admin can be read offline (plan Section 11, D-024). */
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import type { Query } from '@tanstack/react-query';
import { APP_BUILD, APP_VERSION } from './config';
import { readString, removeItem, writeString } from './storage';

const KEY = 'query-cache';
export const CACHE_MAX_AGE = 7 * 24 * 60 * 60_000;
/** Saved data from another deploy is dropped, since its shape may be out of date. */
export const CACHE_BUSTER = `${APP_VERSION}+${APP_BUILD}`;

/** Writes at most once per `delayMs`, so a burst of cache changes is one write. */
export function createQueryPersister(delayMs = 1000): Persister {
  let pending: PersistedClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    persistClient: (client) => {
      pending = client;
      timer ??= setTimeout(() => {
        timer = null;
        if (pending) writeString(KEY, JSON.stringify(pending));
        pending = null;
      }, delayMs);
    },
    restoreClient: () => {
      const raw = readString(KEY);
      if (!raw) return undefined;
      try {
        return JSON.parse(raw) as PersistedClient;
      } catch {
        return undefined;
      }
    },
    removeClient: () => {
      pending = null;
      removeItem(KEY);
    },
  };
}

/** Save only finished queries, and never the session check (its key holds the token).
 * The storefront keeps its own copy that survives site updates (`saveStorefrontCopy`). */
export const shouldSaveQuery = (query: Query) =>
  query.state.status === 'success' && !['session', 'storefront', 'storefront-published'].includes(String(query.queryKey[0]));
