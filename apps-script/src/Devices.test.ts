import { describe, expect, it } from 'vitest';
import { handleRequest } from './Main';
import { DEVICES_DOC, linkDevice, tidyDevices, unlinkDevice } from './Devices';
import type { SessionRecord } from './Auth';
import type { DocStore } from './FirestoreTabs';
import { makeTestEnv, memoryDocStore, signedInShop } from './testEnv';

const session = (tokenHash: string, expiresAt = '2026-12-30T12:00:00Z'): SessionRecord => ({
  tokenHash,
  deviceLabel: 'Browser',
  createdAt: '2026-11-30T12:00:00Z',
  lastUsedAt: '2026-11-30T12:00:00Z',
  expiresAt,
});

function setUp(rows: SessionRecord[] = [session('hashA'), session('hashB')]) {
  const store = memoryDocStore();
  const env = makeTestEnv({ firestore: () => store });
  env.rows = rows;
  const devices = () => store.get([DEVICES_DOC])[0]?.data ?? {};
  return { env, store, devices };
}

describe('linkDevice', () => {
  it('lists the device’s Firebase sign-in against its session', () => {
    const { env, devices } = setUp();
    expect(linkDevice({ uid: 'uidA1' }, env, session('hashA'))).toEqual({ linked: true });
    expect(devices()).toEqual({ uidA1: 'hashA' });
  });

  it('keeps one sign-in per session and drops ones whose session has ended', () => {
    const { env, devices } = setUp([session('hashA'), session('hashB'), session('old', '2026-11-01T00:00:00Z')]);
    linkDevice({ uid: 'uidA1' }, env, session('hashA'));
    linkDevice({ uid: 'uidB1' }, env, session('hashB'));
    linkDevice({ uid: 'uidOld' }, env, session('old'));
    linkDevice({ uid: 'uidA2' }, env, session('hashA'));
    expect(devices()).toEqual({ uidA2: 'hashA', uidB1: 'hashB' });
  });

  it('refuses a sign-in ID that isn’t letters and digits', () => {
    const { env } = setUp();
    for (const uid of ['', 'a.b', 'a/b', 'x'.repeat(129)]) {
      expect(() => linkDevice({ uid }, env, session('hashA'))).toThrow(expect.objectContaining({ code: 'BAD_REQUEST' }));
    }
  });

  it('answers linked: false when Firebase isn’t set up', () => {
    const env = makeTestEnv();
    expect(linkDevice({ uid: 'uidA1' }, env, session('hashA'))).toEqual({ linked: false });
  });

  it('tries again when another save got there first', () => {
    const { env, store, devices } = setUp();
    let clashes = 1;
    const clashing: DocStore = {
      get: (paths) => store.get(paths),
      commit: (writes) => (clashes-- > 0 ? 'conflict' : store.commit(writes)),
    };
    env.firestore = () => clashing;
    linkDevice({ uid: 'uidA1' }, env, session('hashA'));
    expect(devices()).toEqual({ uidA1: 'hashA' });
  });

  it('gives up with a busy message after repeated clashes', () => {
    const { env, store } = setUp();
    env.firestore = () => ({ get: (paths) => store.get(paths), commit: () => 'conflict' });
    expect(() => linkDevice({ uid: 'uidA1' }, env, session('hashA'))).toThrow(expect.objectContaining({ code: 'SERVER' }));
  });
});

describe('unlinkDevice and tidyDevices', () => {
  it('sign-out removes only that session’s device', () => {
    const { env, devices } = setUp();
    linkDevice({ uid: 'uidA1' }, env, session('hashA'));
    linkDevice({ uid: 'uidB1' }, env, session('hashB'));
    env.rows = [session('hashB')];
    unlinkDevice(env, session('hashA'));
    expect(devices()).toEqual({ uidB1: 'hashB' });
  });

  it('the nightly tidy drops devices whose session ended', () => {
    const { env, devices } = setUp();
    linkDevice({ uid: 'uidA1' }, env, session('hashA'));
    linkDevice({ uid: 'uidB1' }, env, session('hashB'));
    env.rows = [session('hashA')];
    tidyDevices(env);
    expect(devices()).toEqual({ uidA1: 'hashA' });
  });

  it('does nothing when Firebase isn’t set up', () => {
    expect(() => unlinkDevice(makeTestEnv(), session('hashA'))).not.toThrow();
    expect(() => tidyDevices(makeTestEnv())).not.toThrow();
  });
});

describe('auth.device action', () => {
  it('needs a session', () => {
    const { env, devices } = setUp();
    const answer = handleRequest(JSON.stringify({ action: 'auth.device', payload: { uid: 'uidA1' } }), env);
    expect(answer).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
    expect(devices()).toEqual({});
  });

  it('links the device, and sign-out unlinks it', async () => {
    const shop = await signedInShop();
    const store = memoryDocStore();
    shop.env.firestore = () => store;
    const devices = () => store.get([DEVICES_DOC])[0]?.data ?? {};
    expect(shop.call('auth.device', { uid: 'uidA1' })).toMatchObject({ ok: true, data: { linked: true } });
    expect(Object.keys(devices())).toEqual(['uidA1']);
    expect(shop.call('auth.device', { uid: 'bad.uid' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(shop.call('auth.logout')).toMatchObject({ ok: true });
    expect(devices()).toEqual({});
  });
});
