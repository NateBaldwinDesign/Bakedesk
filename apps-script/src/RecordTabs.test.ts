import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { changesDocPath } from './FirestoreTabs';
import { orderRecordPath, paymentRecordPath, syncOrderRecords } from './OrderRecords';
import {
  CACHE_HEAD,
  differingTabs,
  emptyState,
  loadState,
  recordTabRows,
  recordTabs,
  saveState,
  tabRowsHash,
  withRecordLock,
} from './RecordTabs';
import { memoryChangedSince, memoryDocStore, signedInShop, TEST_DROP_ROW, type TestEnv } from './testEnv';

const ROOT = 'shops/main';

const GOODS: Record<string, string>[] = [
  { good_id: 'choc', name: 'Chocolate Chip', price: '18.00', unit_label: 'dozen', status: 'Active', sellable: 'TRUE' },
  { good_id: 'cake', name: 'Layer Cake', price: '40' },
];

const okData = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return reply.data as Record<string, unknown>;
};

/** A signed-in shop whose order tabs live in Firestore records, the way Google.ts wires it. */
async function recordShop() {
  const shop = await signedInShop();
  shop.env.tabs.appendRows('Goods', GOODS);
  shop.env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
  const sheet = shop.env.tabs;
  const lock = shop.env.withLock;
  const store = memoryDocStore();
  const search = memoryChangedSince(store);
  const run = () => recordTabs({ sheet, store, changedSince: search, root: ROOT, cache: shop.env.cache, now: shop.env.now });
  let records = run();
  /** A new script run: a fresh copy that starts from the cache. */
  const nextRun = () => {
    records = run();
    shop.env.tabs = records.tabs;
    shop.env.withLock = withRecordLock(records, lock);
    return records;
  };
  nextRun();
  return { ...shop, sheet, store, search, nextRun, records: () => records };
}

async function plainShop() {
  const shop = await signedInShop();
  shop.env.tabs.appendRows('Goods', GOODS);
  shop.env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
  return shop;
}

const order = (lines: { goodId: string; qty: number }[]) => ({
  dropId: TEST_DROP_ROW.drop_id,
  customer: { name: 'Ada Lovelace', email: 'ada@example.com', phone: '(555) 010-0100' },
  dueDate: '2026-12-10',
  dueTime: '10:00',
  lines,
});

/** The same day of work in any shop: two orders, an edit, payments, a removed payment and a status change. */
function dayOfWork(call: (action: string, payload?: unknown) => ApiResponse, env: TestEnv) {
  const first = okData(call('orders.save', order([{ goodId: 'choc', qty: 2 }]))).orderId as string;
  env.clock.now = new Date('2026-11-30T12:05:00Z');
  const second = okData(call('orders.save', order([{ goodId: 'cake', qty: 1 }, { goodId: 'choc', qty: 1 }]))).orderId as string;
  okData(call('orders.save', { ...order([{ goodId: 'choc', qty: 3 }, { goodId: 'cake', qty: 2 }]), orderId: first }));
  okData(call('orders.addPayment', { orderId: first, amount: 1000, method: 'cash' }));
  okData(call('orders.addPayment', { orderId: second, amount: 500, method: 'venmo' }));
  const paymentId = env.tabs.readRows('Payments').find((row) => row.order_id === second)?.payment_id ?? '';
  okData(call('orders.deletePayment', { orderId: second, paymentId }));
  okData(call('orders.setStatus', { orderId: second, status: 'Canceled' }));
  return { first, second };
}

const tabsOf = (tabs: TestEnv['tabs']) => ({
  Orders: tabs.readRows('Orders'),
  OrderItems: tabs.readRows('OrderItems'),
  Payments: tabs.readRows('Payments'),
});

describe('recordTabs (FB-08 step 4)', () => {
  it('gives handlers the same rows and answers as the Sheet would', async () => {
    const plain = await plainShop();
    const shop = await recordShop();
    dayOfWork(plain.call, plain.env);
    const ids = dayOfWork(shop.call, shop.env);

    expect(tabsOf(shop.env.tabs)).toEqual(tabsOf(plain.env.tabs));
    expect(okData(shop.call('orders.list', {}))).toEqual(okData(plain.call('orders.list', {})));
    expect(okData(shop.call('orders.get', { orderId: ids.first }))).toEqual(okData(plain.call('orders.get', { orderId: ids.first })));
    // Nothing went to the Sheet's order tabs: the records are the main copy.
    expect(tabsOf(shop.sheet)).toEqual({ Orders: [], OrderItems: [], Payments: [] });
    // A new run, starting from the cache, sees the same.
    shop.nextRun();
    expect(tabsOf(shop.env.tabs)).toEqual(tabsOf(plain.env.tabs));
  });

  it('saves one record per order with its lines, and marks removed payments', async () => {
    const shop = await recordShop();
    const { first, second } = dayOfWork(shop.call, shop.env);
    const saved = shop.store.docs.get(orderRecordPath(ROOT, first));
    expect(JSON.parse(String(saved?.data.items)).map((item: Record<string, string>) => item.good_id)).toEqual(['choc', 'cake']);
    expect(saved?.data.changedAt).toEqual(expect.any(String));
    const payments = [...shop.store.docs].filter(([path]) => path.startsWith(`${ROOT}/payments/`));
    expect(payments.filter(([, doc]) => doc.data.removed === 1)).toHaveLength(1);
    expect(JSON.parse(String(shop.store.docs.get(orderRecordPath(ROOT, second))?.data.order)).status).toBe('Canceled');
  });

  it('writes all of a request’s saves in one commit, and moves the records change number each time', async () => {
    const shop = await recordShop();
    okData(shop.call('orders.save', order([{ goodId: 'choc', qty: 2 }, { goodId: 'cake', qty: 1 }])));
    expect(shop.store.commits).toHaveLength(1);
    const firstBump = shop.store.docs.get(changesDocPath(ROOT))?.data.records;
    expect(firstBump).toEqual(expect.any(Number));
    const orderId = shop.env.tabs.readRows('Orders')[0]?.order_id;
    okData(shop.call('orders.addPayment', { orderId, amount: 500, method: 'cash' }));
    expect(shop.store.commits).toHaveLength(2);
    expect(Number(shop.store.docs.get(changesDocPath(ROOT))?.data.records)).toBeGreaterThan(Number(firstBump));
  });

  it('only asks Firestore for what changed, once per lock', async () => {
    const shop = await recordShop();
    okData(shop.call('orders.save', order([{ goodId: 'choc', qty: 2 }])));
    const run = shop.nextRun();
    const before = shop.search.searches;
    expect(run.tabs.readRows('Orders')).toHaveLength(1);
    expect(run.tabs.readRows('OrderItems')).toHaveLength(1);
    // Two searches (orders, payments), from the cached copy; the second read reuses them.
    expect(shop.search.searches - before).toBe(2);
    expect(shop.env.cache.get(CACHE_HEAD)).not.toBeNull();
  });

  it('picks up a record someone else changed, and reads everything again when the cache is gone', async () => {
    const shop = await recordShop();
    const orderId = okData(shop.call('orders.save', order([{ goodId: 'choc', qty: 2 }]))).orderId as string;
    const path = orderRecordPath(ROOT, orderId);
    const saved = shop.store.docs.get(path);
    const changed = { ...JSON.parse(String(saved?.data.order)), internal_notes: 'Changed elsewhere' };
    shop.store.commit([{ kind: 'set', path, data: { order: JSON.stringify(changed), items: String(saved?.data.items) }, serverTime: ['changedAt'] }]);

    expect(shop.nextRun().tabs.readRows('Orders')[0]?.internal_notes).toBe('Changed elsewhere');
    shop.env.cache.remove(CACHE_HEAD);
    expect(shop.nextRun().tabs.readRows('Orders')[0]?.internal_notes).toBe('Changed elsewhere');
  });

  it('refuses a save when the record changed underneath it, and recovers on the next try', async () => {
    const shop = await recordShop();
    const orderId = okData(shop.call('orders.save', order([{ goodId: 'choc', qty: 2 }]))).orderId as string;
    const path = orderRecordPath(ROOT, orderId);
    shop.store.beforeCommit = () => {
      const saved = shop.store.docs.get(path);
      shop.store.commit([{ kind: 'set', path, data: { order: String(saved?.data.order), items: String(saved?.data.items) }, serverTime: ['changedAt'] }]);
    };
    const reply = shop.call('orders.setStatus', { orderId, status: 'Canceled' });
    expect(reply.ok).toBe(false);
    expect(reply.ok ? '' : reply.error.message).toMatch(/busy/);
    okData(shop.call('orders.setStatus', { orderId, status: 'Canceled' }));
    expect(shop.env.tabs.readRows('Orders')[0]?.status).toBe('Canceled');
  });

  it('drops held saves when the work fails partway', async () => {
    const shop = await recordShop();
    expect(() =>
      shop.env.withLock(() => {
        shop.env.tabs.appendRows('Orders', [{ order_id: 'o_half', order_number: '2026-0099' }]);
        throw new Error('stopped');
      }),
    ).toThrow('stopped');
    expect(shop.store.commits).toHaveLength(0);
    expect(shop.env.tabs.readRows('Orders')).toEqual([]);
  });

  it('writes at once outside the lock, keeps line row numbers steady, and takes lines with a deleted order', async () => {
    const shop = await recordShop();
    const { tabs } = shop.records();
    tabs.appendRows('Orders', [{ order_id: 'o1', order_number: '2026-0001' }, { order_id: 'o2', order_number: '2026-0002' }]);
    tabs.appendRows('OrderItems', [{ order_id: 'o1', good_id: 'a' }, { order_id: 'o2', good_id: 'b' }, { order_id: 'o1', good_id: 'c' }]);
    expect(shop.store.commits).toHaveLength(2);
    expect(tabs.readRows('OrderItems').map((row) => row.good_id)).toEqual(['a', 'b', 'c']);
    tabs.updateCells('OrderItems', 2, { qty: '4' });
    expect(tabs.readRows('OrderItems')[2]).toMatchObject({ good_id: 'c', qty: '4' });
    tabs.deleteRow('Orders', 0);
    expect(tabs.readRows('Orders').map((row) => row.order_id)).toEqual(['o2']);
    expect(tabs.readRows('OrderItems').map((row) => row.good_id)).toEqual(['b']);
    expect(shop.store.docs.get(orderRecordPath(ROOT, 'o1'))?.data.removed).toBe(1);
    expect(() => tabs.appendRows('OrderItems', [{ order_id: 'nope' }])).toThrow(/isn’t saved|isn't saved/);
    expect(() => tabs.updateCells('Orders', 0, { not_a_column: 'x' })).toThrow(/missing the column/);
  });

  it('starts from the records the Sheet sync made, in order-number order', async () => {
    const shop = await recordShop();
    shop.sheet.appendRows('Orders', [{ order_id: 'o2', order_number: '2026-0002' }, { order_id: 'o1', order_number: '2026-0001' }]);
    shop.sheet.appendRows('OrderItems', [{ order_id: 'o2', good_id: 'b' }, { order_id: 'o1', good_id: 'a' }]);
    shop.sheet.appendRows('Payments', [{ payment_id: 'p1', order_id: 'o1', date: '2026-11-01' }]);
    syncOrderRecords(shop.sheet, shop.store, ROOT, shop.env.sha256Hex);
    const run = shop.nextRun();
    expect(run.tabs.readRows('Orders').map((row) => row.order_id)).toEqual(['o1', 'o2']);
    expect(run.tabs.readRows('OrderItems').map((row) => row.good_id)).toEqual(['a', 'b']);
    expect(differingTabs(shop.sheet, run)).toEqual([]);
    shop.store.commit([{ kind: 'set', path: paymentRecordPath(ROOT, 'p1'), data: { removed: 1 }, serverTime: ['changedAt'] }]);
    expect(differingTabs(shop.sheet, run)).toEqual(['Payments']);
  });

  it('builds the Sheet copy from the records, with a fingerprint that moves only on a change', async () => {
    const shop = await recordShop();
    okData(shop.call('orders.save', order([{ goodId: 'choc', qty: 2 }])));
    const copies = recordTabRows(shop.records(), shop.sheet);
    expect(copies.map(({ tab, rows }) => [tab, rows.length])).toEqual([['Orders', 1], ['OrderItems', 1], ['Payments', 0]]);
    const hash = tabRowsHash(copies, shop.env.sha256Hex);
    expect(tabRowsHash(recordTabRows(shop.records(), shop.sheet), shop.env.sha256Hex)).toBe(hash);
    okData(shop.call('orders.addPayment', { orderId: copies[0]?.rows[0]?.order_id, amount: 500, method: 'cash' }));
    expect(tabRowsHash(recordTabRows(shop.records(), shop.sheet), shop.env.sha256Hex)).not.toBe(hash);
  });
});

describe('the records copy in the script cache', () => {
  const memoryCache = () => {
    const kept = new Map<string, string>();
    return { kept, get: (key: string) => kept.get(key) ?? null, put: (key: string, value: string) => void kept.set(key, value), remove: (key: string) => void kept.delete(key) };
  };

  it('round-trips a large copy in slices and tidies the old ones', () => {
    const cache = memoryCache();
    const state = emptyState();
    state.orders = Array.from({ length: 400 }, (_, i) => ({ id: `o${i}`, row: { order_id: `o${i}`, notes: 'x'.repeat(100) }, updateTime: `t${i}` }));
    saveState(cache, state);
    expect(cache.kept.size).toBeGreaterThan(2);
    expect(loadState(cache)).toEqual(state);
    saveState(cache, state);
    expect([...cache.kept.keys()].filter((key) => key.startsWith('records_1_'))).toEqual([]);
  });

  it('reads nothing back when a slice is missing or damaged', () => {
    const cache = memoryCache();
    saveState(cache, { ...emptyState(), orders: Array.from({ length: 400 }, (_, i) => ({ id: `o${i}`, row: { n: 'x'.repeat(100) }, updateTime: '' })) });
    cache.remove('records_1_1');
    expect(loadState(cache)).toBeNull();
    cache.put(CACHE_HEAD, 'not json');
    expect(loadState(cache)).toBeNull();
  });
});

