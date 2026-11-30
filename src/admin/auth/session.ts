/** The admin session token for this device (plan Section 5.3), kept through src/storage.ts. */
import { useSyncExternalStore } from 'react';
import { readString, removeItem, subscribe, writeString } from '../../storage';

const key = (shopId: string) => `session:${shopId}`;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const readSessionToken = (shopId: string) => readString(key(shopId));

export function saveSessionToken(shopId: string, token: string) {
  writeString(key(shopId), token);
  notify();
}

export function clearSessionToken(shopId: string) {
  removeItem(key(shopId));
  notify();
}

/** The stored token, updated when this tab or another tab signs in or out. */
export function useSessionToken(shopId: string): string | null {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      const stop = subscribe(key(shopId), onChange);
      return () => {
        listeners.delete(onChange);
        stop();
      };
    },
    () => readSessionToken(shopId),
  );
}
