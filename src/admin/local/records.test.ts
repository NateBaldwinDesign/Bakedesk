import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSessionToken } from '../auth/session';
import { memoryDocStore } from '../../../apps-script/src/testEnv';
import { changeOrderRecord, createOrderRecord, createPaymentRecord, deletePaymentRecord } from '../../../apps-script/src/OrderRecords';
import { SHOP_DATA_PATH } from '../../logic/publishedMenu';
import { emptyRecordCache, loadRecordCache, OVERLAP_MS, recordRows, refreshRecords, storeRecordCache, type FetchChanged } from './records';

const ROOT = SHOP_DATA_PATH;
const numbering = { today: '2026-12-01', startCount: 0 };

/** Answers "what changed since" from the in-memory store, the way runQuery does. */
function changedFrom(store: ReturnType<typeof memoryDocStore>) {
  const fetchChanged = vi.fn<FetchChanged>(async (collection, since) =>
    [...store.docs.entries()]
      .filter(([path, doc]) => path.startsWith(`${ROOT}/${collection}/`) && typeof doc.data.changedAt === 'string' && doc.data.changedAt > since)
      .map(([path, doc]) => ({ id: path.slice(path.lastIndexOf('/') + 1), doc: { data: { ...doc.data }, updateTime: doc.updateTime }, changedAt: String(doc.data.changedAt) }))
      .sort((a, b) => a.changedAt.localeCompare(b.changedAt)),
  );
  return fetchChanged;
}

const order = (id: string, name: string, items = 1) => ({
  order: { order_id: id, customer_name: name, status: 'Confirmed' },
  items: Array.from({ length: items }, (_, index) => ({ order_id: id, line_no: String(index + 1), good_name: `Good ${index + 1}` })),
});

describe('order and payment records on this device (FB-08 step 3)', () => {
  it('fetches everything once, then only what changed', async () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a', 'Ada'), numbering);
    createOrderRecord(store, ROOT, order('ord_b', 'Grace'), numbering);
    const fetchChanged = changedFrom(store);
    const cache = emptyRecordCache();
    await refreshRecords(cache, fetchChanged);
    expect(fetchChanged).toHaveBeenCalledWith('orders', new Date(0).toISOString());
    expect(recordRows(cache).Orders.map((row) => row.customer_name)).toEqual(['Ada', 'Grace']);

    changeOrderRecord(store, ROOT, 'ord_b', (record) => ({ ...record, order: { ...record.order, customer_name: 'Grace H' } }));
    fetchChanged.mockClear();
    await refreshRecords(cache, fetchChanged);
    const since = fetchChanged.mock.calls.find(([collection]) => collection === 'orders')![1];
    expect(Date.parse(since)).toBe(Date.parse(String(store.docs.get(`${ROOT}/orders/ord_b`)?.data.changedAt ?? '')) - 1000 - OVERLAP_MS);
    expect(recordRows(cache).Orders.map((row) => row.customer_name)).toEqual(['Ada', 'Grace H']);
  });

  it('drops removed records', async () => {
    const store = memoryDocStore();
    createPaymentRecord(store, ROOT, { payment_id: 'pay_1', order_id: 'ord_a', date: '2026-12-02', amount: '5.00' });
    createPaymentRecord(store, ROOT, { payment_id: 'pay_2', order_id: 'ord_a', date: '2026-12-01', amount: '7.00' });
    const cache = emptyRecordCache();
    await refreshRecords(cache, changedFrom(store));
    expect(recordRows(cache).Payments.map((row) => row.payment_id)).toEqual(['pay_2', 'pay_1']);
    deletePaymentRecord(store, ROOT, 'pay_2');
    await refreshRecords(cache, changedFrom(store));
    expect(recordRows(cache).Payments.map((row) => row.payment_id)).toEqual(['pay_1']);
  });

  it('lists orders by number, with each order keeping its own item order', async () => {
    const store = memoryDocStore();
    store.commit([{ kind: 'set', path: `${ROOT}/meta/orderCounter`, data: { count: 99 } }]);
    createOrderRecord(store, ROOT, order('ord_z', 'Hundredth', 2), numbering);
    store.commit([{ kind: 'set', path: `${ROOT}/meta/orderCounter`, data: { count: 41 } }]);
    createOrderRecord(store, ROOT, order('ord_y', 'Forty-second'), numbering);
    const cache = emptyRecordCache();
    await refreshRecords(cache, changedFrom(store));
    const rows = recordRows(cache);
    expect(rows.Orders.map((row) => row.order_number)).toEqual(['2026-0042', '2026-0100']);
    expect(rows.OrderItems.map((row) => `${row.order_id}:${row.line_no}`)).toEqual(['ord_y:1', 'ord_z:1', 'ord_z:2']);
  });

  it('shares one fetch between screens asking at once, and tries again after a failure', async () => {
    const store = memoryDocStore();
    const fetchChanged = changedFrom(store);
    const cache = emptyRecordCache();
    await Promise.all([refreshRecords(cache, fetchChanged), refreshRecords(cache, fetchChanged)]);
    expect(fetchChanged).toHaveBeenCalledTimes(2);
    fetchChanged.mockRejectedValueOnce(new Error('offline'));
    await expect(refreshRecords(cache, fetchChanged)).rejects.toThrow('offline');
    await refreshRecords(cache, fetchChanged);
    expect(fetchChanged).toHaveBeenCalledTimes(6);
  });

  it('refuses a damaged record instead of showing it', async () => {
    const cache = emptyRecordCache();
    const damaged: FetchChanged = async (collection) =>
      collection === 'orders' ? [{ id: 'ord_a', doc: { data: { order: 'not json', changedAt: 'x' }, updateTime: 't1' }, changedAt: '2026-12-01T00:00:01Z' }] : [];
    await expect(refreshRecords(cache, damaged)).rejects.toThrow();
  });
});

describe('the copy kept on this device between app opens', () => {
  const SHOP = `AKfycb${'r'.repeat(60)}`;
  afterEach(() => localStorage.clear());

  it('opens with the stored copy and then fetches only what changed', async () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a', 'Ada'), numbering);
    const first = loadRecordCache(SHOP);
    await refreshRecords(first, changedFrom(store), () => storeRecordCache(SHOP, first));

    const reopened = loadRecordCache(SHOP);
    expect(recordRows(reopened).Orders.map((row) => row.customer_name)).toEqual(['Ada']);
    const fetchChanged = changedFrom(store);
    await refreshRecords(reopened, fetchChanged);
    expect(fetchChanged.mock.calls.find(([collection]) => collection === 'orders')?.[1]).not.toBe(new Date(0).toISOString());
  });

  it('is wiped at sign-out', async () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a', 'Ada'), numbering);
    const cache = loadRecordCache(SHOP);
    await refreshRecords(cache, changedFrom(store), () => storeRecordCache(SHOP, cache));
    clearSessionToken(SHOP);
    expect(recordRows(loadRecordCache(SHOP)).Orders).toEqual([]);
  });

  it('only writes to the phone when something changed', async () => {
    const onChange = vi.fn();
    const cache = emptyRecordCache();
    const store = memoryDocStore();
    await refreshRecords(cache, changedFrom(store), onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    await refreshRecords(cache, changedFrom(store), onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
