/**
 * Which admin devices may read the shop's data straight from Firestore (FB-04, D-168). Each signed-in device
 * signs in to Firebase on its own (anonymously) and tells the shop its Firebase ID here; the Firestore rules
 * let only the IDs listed in `devices/main` read `shops/main`. Each ID is tied to the shop session that listed it,
 * so signing out, or the session ending, takes the device off the list.
 */
import { authDevicePayloadSchema, type DeviceData } from '../../src/logic/contracts';
import type { SessionRecord } from './Auth';
import { ShopError, type ShopEnv } from './Env';
import { MAX_TRIES, type DocData, type DocStore } from './FirestoreTabs';

/** Outside `shops/`, so the rules let no browser read it. Fields: Firebase ID → the session's token hash. */
export const DEVICES_DOC = 'devices/main';

const liveHashes = (env: ShopEnv) => {
  const nowMs = env.now().getTime();
  return new Set(env.sessions.read().filter((row) => Date.parse(row.expiresAt) > nowMs).map((row) => row.tokenHash));
};

/** Rewrites the list with `change`, saving only if nobody else saved in between; tries again if they did. */
function updateDevices(store: DocStore, change: (current: Record<string, string>) => Record<string, string>): void {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const [found] = store.get([DEVICES_DOC]);
    const current: Record<string, string> = {};
    for (const [uid, hash] of Object.entries(found?.data ?? {})) if (typeof hash === 'string') current[uid] = hash;
    const next: DocData = change(current);
    const precondition = found ? { updateTime: found.updateTime } : { exists: false as const };
    if (store.commit([{ kind: 'set', path: DEVICES_DOC, data: next, precondition }]) === 'saved') return;
  }
  throw new ShopError('SERVER', 'The shop is busy saving something else. Try again in a moment.');
}

/** Keeps only devices whose session is still live, minus any `drop` says to remove. */
const keepLive = (current: Record<string, string>, live: Set<string>, drop: (uid: string, hash: string) => boolean) =>
  Object.fromEntries(Object.entries(current).filter(([uid, hash]) => live.has(hash) && !drop(uid, hash)));

/** `auth.device`: list this device's Firebase ID against its session, replacing any earlier one. */
export function linkDevice(payload: unknown, env: ShopEnv, session: SessionRecord): DeviceData {
  const parsed = authDevicePayloadSchema.safeParse(payload ?? {});
  if (!parsed.success) throw new ShopError('BAD_REQUEST', 'The device sign-in was not valid.');
  const { uid } = parsed.data;
  const store = env.firestore();
  if (!store) return { linked: false };
  const live = liveHashes(env);
  live.add(session.tokenHash);
  updateDevices(store, (current) => ({
    ...keepLive(current, live, (id, hash) => id === uid || hash === session.tokenHash),
    [uid]: session.tokenHash,
  }));
  return { linked: true };
}

/** On sign-out: takes this session's device off the list. Never throws; the nightly tidy catches a miss. */
export function unlinkDevice(env: ShopEnv, session: SessionRecord): void {
  try {
    const store = env.firestore();
    if (store) updateDevices(store, (current) => keepLive(current, liveHashes(env), (_id, hash) => hash === session.tokenHash));
  } catch (error) {
    env.logError(`Removing a signed-out device from Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Nightly: drops devices whose session has ended. */
export function tidyDevices(env: ShopEnv): void {
  const store = env.firestore();
  if (store) updateDevices(store, (current) => keepLive(current, liveHashes(env), () => false));
}
