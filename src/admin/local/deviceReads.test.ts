import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { encodeFields } from '../../../apps-script/src/FirestoreRest';
import { copyTabs, MIRRORED_TABS } from '../../../apps-script/src/Mirror';
import { createOrderRecord } from '../../../apps-script/src/OrderRecords';
import { changesDocPath } from '../../../apps-script/src/FirestoreTabs';
import { memoryDocStore, signedInShop } from '../../../apps-script/src/testEnv';
import { ApiError, type FirestoreDoc } from '../../api/client';
import { SHOP_DATA_PATH } from '../../logic/publishedMenu';
import { readFirebaseDevice, saveFirebaseDevice } from '../auth/session';
import { PAUSE_MS, readChangesOnDevice, readOnDevice, resetDeviceReads, type DeviceReadDeps } from './deviceReads';

const SHOP = `AKfycb${'d'.repeat(60)}`;
const KEY = `AIza${'B'.repeat(35)}`;
const device = { uid: 'uidA1', refreshToken: 'renew-me', linkedFor: 'hash' };
const anySchema = z.unknown();

async function setUp() {
  const { env, call } = await signedInShop();
  call('categories.save', { category: { name: 'Cookies' } });
  const store = memoryDocStore();
  copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
  let clock = 1_000_000;
  const deps = {
    now: () => clock,
    renew: vi.fn(async () => ({ uid: 'uidA1', idToken: 'pass', refreshToken: 'renew-me', expiresInSeconds: 3600 })),
    get: vi.fn(async (_project: string, _token: string, paths: readonly string[]) =>
      store.get(paths).map((doc): FirestoreDoc | null => (doc ? { fields: encodeFields(doc.data), updateTime: doc.updateTime } : null)),
    ),
    changedSince: vi.fn(async (_project: string, _token: string, parent: string, collection: string, since: string) =>
      [...store.docs.entries()]
        .filter(([path, doc]) => path.startsWith(`${parent}/${collection}/`) && String(doc.data.changedAt ?? '') > since)
        .map(([path, doc]) => ({ id: path.slice(path.lastIndexOf('/') + 1), fields: encodeFields(doc.data), updateTime: doc.updateTime, changedAt: String(doc.data.changedAt) })),
    ),
  } satisfies DeviceReadDeps;
  const read = (action = 'categories.list', signal?: AbortSignal, payload?: unknown) =>
    readOnDevice({ shopId: SHOP, projectId: 'bakedesk-test', apiKey: KEY, device, action, payload, schema: anySchema, signal }, deps);
  const changes = () => readChangesOnDevice({ shopId: SHOP, projectId: 'bakedesk-test', apiKey: KEY, device }, deps);
  const recopy = () => copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
  return { env, call, store, deps, read, changes, recopy, tick: (ms: number) => (clock += ms) };
}

beforeEach(() => {
  resetDeviceReads();
  saveFirebaseDevice(SHOP, device);
});
afterEach(() => localStorage.clear());

describe('readOnDevice (FB-05)', () => {
  it('answers from Firestore the same as the script, renewing the pass only once', async () => {
    const { call, deps, read } = await setUp();
    const script = call('categories.list');
    if (!script.ok) throw new Error(script.error.message);
    expect(await read()).toMatchObject({ data: script.data, version: 'firestore' });
    await read();
    expect(deps.renew).toHaveBeenCalledTimes(1);
  });

  it('forgets the device sign-in when Firebase refuses it, and lets the script answer for a while', async () => {
    const { deps, read, tick } = await setUp();
    deps.renew.mockRejectedValueOnce(new ApiError('FORBIDDEN'));
    expect(await read()).toBeNull();
    expect(readFirebaseDevice(SHOP)).toBeNull();
    expect(await read()).toBeNull();
    expect(deps.renew).toHaveBeenCalledTimes(1);
    tick(PAUSE_MS + 1);
    expect(await read()).not.toBeNull();
  });

  it('asks the shop to list the device again when the rules refuse it', async () => {
    const { deps, read } = await setUp();
    deps.get.mockRejectedValueOnce(new ApiError('FORBIDDEN'));
    expect(await read()).toBeNull();
    expect(readFirebaseDevice(SHOP)).toEqual({ uid: 'uidA1', refreshToken: 'renew-me' });
  });

  it('lets the script answer what only it can do, without pausing', async () => {
    const { read } = await setUp();
    expect(await read('settings.get')).toBeNull();
    expect(await read()).not.toBeNull();
  });

  it('passes a cancel straight through', async () => {
    const { deps, read } = await setUp();
    const stop = new AbortController();
    stop.abort();
    deps.renew.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(read('categories.list', stop.signal)).rejects.toThrow('Aborted');
  });
});

describe('readChangesOnDevice (FB-06)', () => {
  it('reads only the change numbers, which move when a tab changes', async () => {
    const { call, deps, changes, recopy } = await setUp();
    const before = await changes();
    expect(before?.Categories).toEqual(expect.any(Number));
    expect(deps.get).toHaveBeenLastCalledWith('bakedesk-test', 'pass', [`${SHOP_DATA_PATH}/meta/changes`], expect.anything());
    call('categories.save', { category: { name: 'Breads' } });
    recopy();
    const after = await changes();
    expect(after?.Categories).toBeGreaterThan(before?.Categories ?? Infinity);
    expect(after?.Goods).toBe(before?.Goods);
  });

  it('gives up for a while when Firestore refuses, so the script poll takes over', async () => {
    const { deps, changes, tick } = await setUp();
    deps.get.mockRejectedValueOnce(new ApiError('SERVER'));
    expect(await changes()).toBeNull();
    expect(await changes()).toBeNull();
    expect(deps.get).toHaveBeenCalledTimes(1);
    tick(PAUSE_MS + 1);
    expect(await changes()).not.toBeNull();
  });
});

describe('order and payment records on this device (FB-08 step 3)', () => {
  async function withRecord() {
    const shop = await setUp();
    createOrderRecord(shop.store, SHOP_DATA_PATH, { order: { order_id: 'ord_r', customer_name: 'Record Ada', status: 'Confirmed', due_date: '2026-12-10' }, items: [] }, { today: '2026-12-01', startCount: 0 });
    return shop;
  }
  const names = (result: unknown) => (result as { data: { orders: { customerName: string }[] } }).data.orders.map((row) => row.customerName);

  it('keeps reading the copied tabs until the records become the main copy', async () => {
    const { deps, read } = await withRecord();
    expect(names(await read('orders.list', undefined, { view: 'all' }))).toEqual([]);
    expect(deps.changedSince).not.toHaveBeenCalled();
  });

  it('reads orders from the records once they are the main copy, fetching only changes after that', async () => {
    const { store, deps, read } = await withRecord();
    store.commit([{ kind: 'set', path: changesDocPath(SHOP_DATA_PATH), data: { recordsMain: 1 }, onlyFields: ['recordsMain'] }]);
    expect(names(await read('orders.list', undefined, { view: 'all' }))).toEqual(['Record Ada']);
    expect(deps.changedSince).toHaveBeenCalledWith('bakedesk-test', 'pass', SHOP_DATA_PATH, 'orders', new Date(0).toISOString(), expect.anything());
    deps.changedSince.mockClear();
    await read('orders.list', undefined, { view: 'all' });
    expect(deps.changedSince.mock.calls.find(([, , , collection]) => collection === 'orders')?.[4]).not.toBe(new Date(0).toISOString());
  });

  it('lets the script answer when the records can not be fetched', async () => {
    const { store, deps, read } = await withRecord();
    store.commit([{ kind: 'set', path: changesDocPath(SHOP_DATA_PATH), data: { recordsMain: 1 }, onlyFields: ['recordsMain'] }]);
    deps.changedSince.mockRejectedValueOnce(new ApiError('NETWORK'));
    expect(await read('orders.list', undefined, { view: 'all' })).toBeNull();
  });
});
