/** Sign-in calls to the shop script (plan Section 6, auth actions). */
import type { ZodType } from 'zod';
import { ApiError, callShop, type CallOptions, type ShopResult } from '../../api/client';
import {
  emptyDataSchema,
  pairCodeDataSchema,
  sessionCheckDataSchema,
  sessionDataSchema,
  setupReportSchema,
} from '../../logic/contracts';
import { actionKind } from '../../logic/actionKinds';
import { saveQueue } from '../sync/saveQueue';
import { tryLocalRead } from '../local/localGate';
import { clearSessionToken, readSessionToken } from './session';

/**
 * Calls an admin action with this device's token. A refused token is removed, which shows the sign-in screen.
 * Reads and changes wait for the save list first (D-134), so a reload never shows data from before the baker's own
 * changes, and a change (like a photo for a good added a moment ago) reaches the shop after what it depends on (D-215).
 */
export async function adminCall<T>(
  shopId: string,
  action: string,
  options: Omit<CallOptions<T>, 'token'> & { schema: ZodType<T> },
): Promise<ShopResult<T>> {
  if (actionKind(action) !== 'none') await saveQueue.waitUntilSent(shopId);
  const token = readSessionToken(shopId);
  if (!token) throw new ApiError('UNAUTHORIZED');
  if (actionKind(action) === 'read') {
    const local = await tryLocalRead({ shopId, token, action, payload: options.payload, schema: options.schema, signal: options.signal });
    if (local) return local;
  }
  try {
    return await callShop(shopId, action, { ...options, token });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'UNAUTHORIZED') clearSessionToken(shopId);
    throw error;
  }
}

export const signInWithGoogle = (shopId: string, idToken: string, deviceLabel: string) =>
  callShop(shopId, 'auth.login', { schema: sessionDataSchema, payload: { idToken, deviceLabel } });

export const signInWithPairCode = (shopId: string, code: string, deviceLabel: string) =>
  callShop(shopId, 'auth.pairRedeem', { schema: sessionDataSchema, payload: { code, deviceLabel } });

export const checkSession = (shopId: string, signal?: AbortSignal) =>
  adminCall(shopId, 'auth.session', { schema: sessionCheckDataSchema, signal });

export const createPairCode = (shopId: string) => adminCall(shopId, 'auth.pairCreate', { schema: pairCodeDataSchema });

export const setUpSheet = (shopId: string) => adminCall(shopId, 'setup.run', { schema: setupReportSchema });

export const signOut = (shopId: string) => adminCall(shopId, 'auth.logout', { schema: emptyDataSchema });

/** The shop's own message for errors it explains (for example "Only the shop owner can sign in"), else a friendly one. */
export const signInErrorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Sign-in did not work. Try again.';

/** True inside the app added to the iPhone Home Screen, which keeps its own storage apart from Safari. */
export const isHomeScreenApp = () =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** A name for this device in the shop's Sessions tab. */
export const deviceLabel = () => (isHomeScreenApp() ? 'Home Screen app' : 'Browser');
