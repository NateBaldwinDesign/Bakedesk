/**
 * Answers admin reads on this device from the shop's Firestore (FB-05, D-169). Loaded only when this device
 * has a Firebase sign-in the shop listed. Returns null whenever the shop script should answer instead, so a
 * problem here only ever costs the old, slower path.
 */
import type { ZodType } from 'zod';
import { ApiError, firebaseRenew, firestoreChangedSince, firestoreGet, serverClockOffset, type FirebasePass, type ShopResult } from '../../api/client';
import { ShopError } from '../../../apps-script/src/Env';
import { decodeFields } from '../../../apps-script/src/FirestoreRest';
import { changesDocPath, type StoredDoc } from '../../../apps-script/src/FirestoreTabs';
import { SHOP_DATA_PATH } from '../../logic/publishedMenu';
import { forgetFirebaseDevice, readFirebaseDevice, saveFirebaseDevice, type StoredFirebaseDevice } from '../auth/session';
import { browserEnv, runLocalRead } from './localReads';
import { ScriptOnly } from './scriptOnly';
import { forgetRecordCache, loadRecordCache, recordRows, storeRecordCache, refreshRecords, type FetchChanged, type RecordCache } from './records';
import { emptySnapshotCache, readSnapshot, type FetchDocs, type SnapshotCache } from './snapshot';

/** After a failure, the script answers everything for this long before the device tries again. */
export const PAUSE_MS = 60_000;
/** A pass is renewed this long before it runs out. */
const RENEW_EARLY_MS = 5 * 60_000;
/** Firestore reads at most this many documents per request here. */
const BATCH = 100;

export interface DeviceReadDeps {
  renew: typeof firebaseRenew;
  get: typeof firestoreGet;
  changedSince: typeof firestoreChangedSince;
  /** This device's clock, in milliseconds. */
  now: () => number;
}

const defaultDeps: DeviceReadDeps = { renew: firebaseRenew, get: firestoreGet, changedSince: firestoreChangedSince, now: () => Date.now() };

interface Pass {
  uid: string;
  refreshToken: string;
  idToken: string;
  expiresAt: number;
}

const passes = new Map<string, Pass>();
const renewing = new Map<string, Promise<Pass>>();
const snapshots = new Map<string, SnapshotCache>();
const records = new Map<string, RecordCache>();
const pausedUntil = new Map<string, number>();

/** Forgets everything kept in memory (tests, and sign-out in this tab). */
export function resetDeviceReads(): void {
  passes.clear();
  renewing.clear();
  snapshots.clear();
  records.clear();
  pausedUntil.clear();
}

class RenewRefused extends Error {}

async function passFor(shopId: string, apiKey: string, device: StoredFirebaseDevice, deps: DeviceReadDeps, signal?: AbortSignal): Promise<Pass> {
  const kept = passes.get(shopId);
  if (kept && kept.uid === device.uid && kept.refreshToken === device.refreshToken && kept.expiresAt - RENEW_EARLY_MS > deps.now()) return kept;
  const already = renewing.get(shopId);
  if (already) return already;
  const next = (async () => {
    let fresh: FirebasePass;
    try {
      fresh = await deps.renew(apiKey, device.refreshToken, { signal });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'FORBIDDEN') throw new RenewRefused();
      throw error;
    }
    if (fresh.uid !== device.uid) throw new RenewRefused();
    const stored = readFirebaseDevice(shopId);
    if (stored?.uid === device.uid && fresh.refreshToken !== stored.refreshToken) saveFirebaseDevice(shopId, { ...stored, refreshToken: fresh.refreshToken });
    const pass = { uid: fresh.uid, refreshToken: fresh.refreshToken, idToken: fresh.idToken, expiresAt: deps.now() + fresh.expiresInSeconds * 1000 };
    passes.set(shopId, pass);
    return pass;
  })();
  renewing.set(shopId, next);
  try {
    return await next;
  } finally {
    renewing.delete(shopId);
  }
}

function fetcher(projectId: string, idToken: string, deps: DeviceReadDeps, signal?: AbortSignal): FetchDocs {
  return async (paths) => {
    const batches: string[][] = [];
    for (let at = 0; at < paths.length; at += BATCH) batches.push(paths.slice(at, at + BATCH));
    const answers = await Promise.all(batches.map((batch) => deps.get(projectId, idToken, batch, { signal })));
    return answers.flat().map((doc): StoredDoc | null => (doc ? { data: decodeFields(doc.fields), updateTime: doc.updateTime } : null));
  };
}

function changedFetcher(projectId: string, idToken: string, deps: DeviceReadDeps, signal?: AbortSignal): FetchChanged {
  return async (collection, since) =>
    (await deps.changedSince(projectId, idToken, SHOP_DATA_PATH, collection, since, { signal })).map((found) => ({
      id: found.id,
      doc: { data: decodeFields(found.fields), updateTime: found.updateTime },
      changedAt: found.changedAt,
    }));
}

const RECORD_TABS = new Set(['Orders', 'OrderItems', 'Payments']);

export interface DeviceReadRequest<T> {
  shopId: string;
  projectId: string;
  apiKey: string;
  device: StoredFirebaseDevice;
  action: string;
  payload?: unknown;
  schema: ZodType<T>;
  signal?: AbortSignal;
}

/** Handles a failed device read: forgets what Firebase refused, and lets the script answer for a while. */
function giveUp(shopId: string, device: StoredFirebaseDevice, error: unknown, deps: DeviceReadDeps): null {
  if (error instanceof RenewRefused) {
    forgetFirebaseDevice(shopId);
    forgetRecordCache(shopId);
    records.delete(shopId);
    passes.delete(shopId);
  } else if (error instanceof ApiError && error.code === 'FORBIDDEN') {
    // The shop no longer lists this device: ask it again next time the app opens.
    const stored = readFirebaseDevice(shopId);
    if (stored?.uid === device.uid) saveFirebaseDevice(shopId, { uid: stored.uid, refreshToken: stored.refreshToken });
    forgetRecordCache(shopId);
    records.delete(shopId);
    passes.delete(shopId);
  }
  pausedUntil.set(shopId, deps.now() + PAUSE_MS);
  return null;
}

export type ChangesRequest = Omit<DeviceReadRequest<unknown>, 'action' | 'payload' | 'schema'>;

/**
 * Each copied tab's change number from `meta/changes`: one small Firestore read (FB-06). Null when the device
 * can't read it now, so the caller falls back to asking the script.
 */
export async function readChangesOnDevice(request: ChangesRequest, deps: DeviceReadDeps = defaultDeps): Promise<Record<string, number> | null> {
  const { shopId, projectId, apiKey, device, signal } = request;
  if ((pausedUntil.get(shopId) ?? 0) > deps.now()) return null;
  try {
    const pass = await passFor(shopId, apiKey, device, deps, signal);
    const [found] = await fetcher(projectId, pass.idToken, deps, signal)([changesDocPath(SHOP_DATA_PATH)]);
    if (!found) return null;
    const versions: Record<string, number> = {};
    for (const [tab, version] of Object.entries(found.data)) if (typeof version === 'number') versions[tab] = version;
    return versions;
  } catch (error) {
    if (signal?.aborted) throw error;
    return giveUp(shopId, device, error, deps);
  }
}

/** The answer from this device, or null when the shop script should answer. Rethrows only a cancel. */
export async function readOnDevice<T>(request: DeviceReadRequest<T>, deps: DeviceReadDeps = defaultDeps): Promise<ShopResult<T> | null> {
  const { shopId, projectId, apiKey, device, action, payload, schema, signal } = request;
  if ((pausedUntil.get(shopId) ?? 0) > deps.now()) return null;
  try {
    const pass = await passFor(shopId, apiKey, device, deps, signal);
    let cache = snapshots.get(shopId);
    if (!cache) {
      cache = emptySnapshotCache();
      snapshots.set(shopId, cache);
    }
    const store = await readSnapshot(cache, SHOP_DATA_PATH, fetcher(projectId, pass.idToken, deps, signal));
    let rows: ReturnType<typeof recordRows> | null = null;
    if (store.recordsMain) {
      // Once phones save orders straight to Firestore (FB-08 step 4), the records are the main copy: fetch only what changed.
      let kept = records.get(shopId);
      if (!kept) {
        kept = loadRecordCache(shopId);
        records.set(shopId, kept);
      }
      const saving = kept;
      await refreshRecords(kept, changedFetcher(projectId, pass.idToken, deps, signal), () => {
        // Not after sign-out, which wiped the copy while this fetch was running.
        if (readFirebaseDevice(shopId)) storeRecordCache(shopId, saving);
      });
      rows = recordRows(kept);
    }
    const rowsFor = rows ? (tab: string) => (RECORD_TABS.has(tab) ? rows[tab as keyof typeof rows] : null) : undefined;
    const at = new Date(deps.now() + serverClockOffset());
    const data = schema.safeParse(runLocalRead(action, payload, browserEnv(store, () => at, rowsFor)));
    if (!data.success) throw new Error(`The ${action} answer from Firebase did not match.`);
    return { data: data.data, version: 'firestore', serverTime: at.toISOString() };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ScriptOnly || error instanceof ShopError) return null;
    return giveUp(shopId, device, error, deps);
  }
}
