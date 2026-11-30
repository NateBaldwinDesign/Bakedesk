/** An in-memory ShopEnv for tests: a fake clock, a fake Google token check and predictable randomness. */
import { createHash } from 'node:crypto';
import type { SessionRecord } from './Auth';
import type { ShopEnv } from './Env';

export const CLIENT_ID = '1234567890-abc123.apps.googleusercontent.com';
export const OWNER = 'baker@example.com';

export interface TestEnv extends ShopEnv {
  clock: { now: Date };
  rows: SessionRecord[];
  store: Map<string, string>;
  tokenInfo: Record<string, unknown> | null;
  writes: number;
  locked: boolean;
}

export function makeTestEnv(overrides: Partial<ShopEnv> = {}): TestEnv {
  let seed = 0;
  const env: TestEnv = {
    clock: { now: new Date('2026-11-30T12:00:00Z') },
    rows: [],
    store: new Map(),
    writes: 0,
    locked: false,
    tokenInfo: {
      aud: CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: String(Date.parse('2026-11-30T13:00:00Z') / 1000),
      email: OWNER,
      email_verified: 'true',
    },
    shopName: () => 'Crumb & Co',
    setupComplete: () => false,
    now: () => env.clock.now,
    ownerEmail: () => OWNER,
    googleClientId: () => CLIENT_ID,
    fetchTokenInfo: () => env.tokenInfo,
    randomBytes: (count) => Array.from({ length: count }, () => (seed = (seed * 37 + 11) % 256)),
    sha256Hex: (text) => createHash('sha256').update(text).digest('hex'),
    withLock: (work) => {
      if (env.locked) throw new Error('The script lock is not re-entrant; do not nest withLock.');
      env.locked = true;
      try {
        return work();
      } finally {
        env.locked = false;
      }
    },
    sessions: {
      read: () => env.rows.map((row) => ({ ...row })),
      write: (records) => {
        env.writes += 1;
        env.rows = records.map((row) => ({ ...row }));
      },
    },
    cache: {
      get: (key) => env.store.get(key) ?? null,
      put: (key, value) => void env.store.set(key, value),
      remove: (key) => void env.store.delete(key),
    },
    logError: () => undefined,
    ...overrides,
  };
  return env;
}
