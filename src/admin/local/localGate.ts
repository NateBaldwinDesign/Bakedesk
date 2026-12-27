/**
 * Decides whether an admin read may be answered on this device from Firestore (FB-05, D-169), and only then
 * loads that code. Anything missing (Firebase not set up, this device not listed for this sign-in, the code
 * not loading) means the shop script answers, as before.
 */
import type { ZodType } from 'zod';
import type { ShopResult } from '../../api/client';
import { FIREBASE_API_KEY, FIREBASE_PROJECT_ID } from '../../config';
import { readFirebaseDevice } from '../auth/session';
import { sha256Hex } from '../auth/sha256';

/** The reads the device can answer. Must match `LOCAL_HANDLERS` in localReads.ts (tested). */
export const LOCAL_READ_ACTIONS: ReadonlySet<string> = new Set([
  'categories.list',
  'tags.list',
  'faq.list',
  'drops.list',
  'messages.list',
  'gallery.list',
  'reviews.list',
  'adjustments.list',
  'blocked.list',
  'goods.list',
  'schedule.get',
  'orders.list',
  'orders.get',
  'orders.editorData',
  'reports.orders',
]);

export interface LocalReadRequest<T> {
  shopId: string;
  token: string;
  action: string;
  payload?: unknown;
  schema: ZodType<T>;
  signal?: AbortSignal;
}

/** The device's answer, or null when the shop script should answer. Rethrows only a cancel. */
export async function tryLocalRead<T>(request: LocalReadRequest<T>): Promise<ShopResult<T> | null> {
  const { shopId, token, action, payload, schema, signal } = request;
  const projectId = FIREBASE_PROJECT_ID;
  const apiKey = FIREBASE_API_KEY;
  if (!projectId || !apiKey || !LOCAL_READ_ACTIONS.has(action)) return null;
  const device = readFirebaseDevice(shopId);
  if (!device?.linkedFor || device.linkedFor !== (await sha256Hex(token))) return null;
  let readOnDevice: typeof import('./deviceReads').readOnDevice;
  try {
    ({ readOnDevice } = await import('./deviceReads'));
  } catch {
    return null;
  }
  return readOnDevice({ shopId, projectId, apiKey, device, action, payload, schema, signal });
}

/** Each copied tab's change number, read on this device (FB-06); null when the device can't read Firestore. */
export async function tryReadChanges(shopId: string, token: string, signal?: AbortSignal): Promise<Record<string, number> | null> {
  const projectId = FIREBASE_PROJECT_ID;
  const apiKey = FIREBASE_API_KEY;
  if (!projectId || !apiKey) return null;
  const device = readFirebaseDevice(shopId);
  if (!device?.linkedFor || device.linkedFor !== (await sha256Hex(token))) return null;
  let readChangesOnDevice: typeof import('./deviceReads').readChangesOnDevice;
  try {
    ({ readChangesOnDevice } = await import('./deviceReads'));
  } catch {
    return null;
  }
  return readChangesOnDevice({ shopId, projectId, apiKey, device, signal });
}
