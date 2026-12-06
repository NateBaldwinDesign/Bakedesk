/**
 * Gives this admin device its own Firebase sign-in and asks the shop to list it, so later cards can read the
 * shop's data straight from Firestore (FB-04, D-168). Quiet: if anything fails, the app keeps using the shop script
 * and tries again next time it opens.
 */
import { useEffect } from 'react';
import { firebaseSignUp, type FirebaseDevice } from '../../api/client';
import { deviceDataSchema } from '../../logic/contracts';
import { FIREBASE_API_KEY, FIREBASE_PROJECT_ID } from '../../config';
import { adminCall } from './authApi';
import { readFirebaseDevice, readSessionToken, saveFirebaseDevice } from './session';

export interface LinkDeps {
  signUp: () => Promise<FirebaseDevice>;
  link: (uid: string) => Promise<{ linked: boolean }>;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** `already` when this session already listed the device; `off` when the shop hasn't set up Firebase. */
export async function linkThisDevice(shopId: string, token: string, deps: LinkDeps): Promise<'linked' | 'already' | 'off'> {
  const linkedFor = await sha256Hex(token);
  const stillSignedIn = () => readSessionToken(shopId) === token;
  let device = readFirebaseDevice(shopId);
  if (device?.linkedFor === linkedFor) return 'already';
  if (!device) {
    device = await deps.signUp();
    if (!stillSignedIn()) return 'off';
    saveFirebaseDevice(shopId, device);
  }
  const { linked } = await deps.link(device.uid);
  if (!linked) return 'off';
  if (stillSignedIn()) saveFirebaseDevice(shopId, { ...device, linkedFor });
  return 'linked';
}

/** One try at a time per shop, so React running the effect twice doesn't make two Firebase sign-ins. */
const running = new Map<string, Promise<unknown>>();

/** Links this device once per sign-in, when the site has a Firebase project and web key. */
export function useFirebaseDevice(shopId: string, token: string): void {
  useEffect(() => {
    const apiKey = FIREBASE_API_KEY;
    if (!apiKey || !FIREBASE_PROJECT_ID || running.has(shopId)) return;
    const attempt = linkThisDevice(shopId, token, {
      signUp: () => firebaseSignUp(apiKey),
      link: async (uid) => (await adminCall(shopId, 'auth.device', { schema: deviceDataSchema, payload: { uid } })).data,
    })
      .catch(() => 'off')
      .finally(() => running.delete(shopId));
    running.set(shopId, attempt);
  }, [shopId, token]);
}
