/** The admin session token for this device (plan Section 5.3), kept through src/storage.ts. */
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { readJson, readString, removeItem, subscribe, writeJson, writeString } from '../../storage';
import { firebaseUidSchema } from '../../logic/contracts';

const key = (shopId: string) => `session:${shopId}`;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const readSessionToken = (shopId: string) => readString(key(shopId));

export function saveSessionToken(shopId: string, token: string) {
  writeString(key(shopId), token);
  notify();
}

/** Where this device keeps its copy of the shop's orders and payments (FB-08, src/admin/local/records.ts). */
export const recordsKey = (shopId: string) => `records:${shopId}`;

export function clearSessionToken(shopId: string) {
  removeItem(key(shopId));
  removeItem(deviceKey(shopId));
  removeItem(recordsKey(shopId));
  notify();
}

const deviceKey = (shopId: string) => `firebase:${shopId}`;

/**
 * This device's own Firebase sign-in (FB-04, D-168). `linkedFor` is the SHA-256 of the session token the shop
 * last listed it under, so the app asks only once per sign-in. Cleared with the session.
 */
const firebaseDeviceSchema = z.object({
  uid: firebaseUidSchema,
  refreshToken: z.string().min(1),
  linkedFor: z.string().optional(),
});
export type StoredFirebaseDevice = z.infer<typeof firebaseDeviceSchema>;

export const readFirebaseDevice = (shopId: string) => readJson(deviceKey(shopId), firebaseDeviceSchema);

export const saveFirebaseDevice = (shopId: string, device: StoredFirebaseDevice) => writeJson(deviceKey(shopId), device);

/** Drops this device's Firebase sign-in after Firebase refused it, so the app makes a new one next time (FB-05). */
export const forgetFirebaseDevice = (shopId: string) => removeItem(deviceKey(shopId));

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
