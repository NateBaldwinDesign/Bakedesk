import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ShopError } from './Env';
import { commitBody, decodeFields } from './FirestoreRest';
import { MAX_TRIES } from './FirestoreTabs';
import {
  changeOrderRecord,
  createOrderRecord,
  createPaymentRecord,
  deletePaymentRecord,
  isRemovedRecord,
  syncOrderRecords,
  orderCounterPath,
  orderNumberText,
  orderRecordPath,
  paymentRecordPath,
  readOrderRecord,
  readPaymentRecord,
  RECORD_MAX_BYTES,
  type OrderRecord,
} from './OrderRecords';
import { makeTestEnv, memoryDocStore } from './testEnv';

const ROOT = 'shops/main';
const NUMBERING = { today: '2026-12-27', startCount: 41 };

const order = (orderId: string, extra: Record<string, string> = {}): OrderRecord => ({
  order: { order_id: orderId, order_number: '', status: 'Request', customer_name: 'Ann', ...extra },
  items: [
    { order_id: orderId, line_no: '1', good_name: 'Sourdough', qty: '2' },
    { order_id: orderId, line_no: '2', good_name: 'Cookies', qty: '6' },
  ],
});

const stored = (store: ReturnType<typeof memoryDocStore>, orderId: string) =>
  readOrderRecord(store.get([orderRecordPath(ROOT, orderId)])[0] ?? null);

describe('order numbers', () => {
  it('matches the Sheet format: year, a dash and at least four digits', () => {
    expect(orderNumberText('2026-12-27', 42)).toBe('2026-0042');
    expect(orderNumberText('2027-01-02', 12345)).toBe('2027-12345');
  });
});

describe('createOrderRecord', () => {
  it('saves the order with its items and the next number in one save, carrying on from the Sheet count', () => {
    const store = memoryDocStore();
    expect(createOrderRecord(store, ROOT, order('ord_a'), NUMBERING)).toBe('2026-0042');
    expect(createOrderRecord(store, ROOT, order('ord_b'), NUMBERING)).toBe('2026-0043');
    expect(store.commits).toHaveLength(2);
    expect(stored(store, 'ord_a')).toMatchObject({ order: { order_id: 'ord_a', order_number: '2026-0042' }, items: order('ord_a').items });
    expect(store.docs.get(orderCounterPath(ROOT))?.data).toEqual({ count: 43 });
  });

  it('asks Firestore to stamp the change time, so devices can fetch only what changed', () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    const body = JSON.parse(commitBody('projects/p/databases/(default)', store.commits[0] ?? [])) as { writes: { updateTransforms?: unknown }[] };
    expect(body.writes[0]?.updateTransforms).toEqual([{ fieldPath: 'changedAt', setToServerValue: 'REQUEST_TIME' }]);
    expect(stored(store, 'ord_a')?.changedAt).toMatch(/^2026-12-01T/);
    expect(decodeFields({ changedAt: { timestampValue: '2026-12-27T20:45:00.123456Z' } })).toEqual({ changedAt: '2026-12-27T20:45:00.123456Z' });
  });

  it('takes the next free number when someone else took one first', () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    store.beforeCommit = () => createOrderRecord(store, ROOT, order('ord_phone'), NUMBERING);
    expect(createOrderRecord(store, ROOT, order('ord_b'), NUMBERING)).toBe('2026-0044');
    expect(stored(store, 'ord_phone')?.order.order_number).toBe('2026-0043');
  });

  it('gives every order in a rush its own number', () => {
    const store = memoryDocStore();
    const numbers = Array.from({ length: 60 }, (_, i) => createOrderRecord(store, ROOT, order(`ord_${i}`), NUMBERING));
    expect(new Set(numbers).size).toBe(60);
    expect(numbers.at(-1)).toBe('2026-0101');
  });

  it('returns the saved number, without using a new one, when the same order is sent twice', () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    expect(createOrderRecord(store, ROOT, order('ord_a'), NUMBERING)).toBe('2026-0042');
    expect(store.docs.get(orderCounterPath(ROOT))?.data).toEqual({ count: 42 });
  });

  it('saves nothing when it keeps losing the race', () => {
    const store = memoryDocStore();
    let clashes = 0;
    const clash = () => {
      clashes += 1;
      createOrderRecord(store, ROOT, order(`ord_other${clashes}`), NUMBERING);
      if (clashes < MAX_TRIES) store.beforeCommit = clash;
    };
    store.beforeCommit = clash;
    expect(() => createOrderRecord(store, ROOT, order('ord_b'), NUMBERING)).toThrow(ShopError);
    expect(stored(store, 'ord_b')).toBeNull();
  });

  it('refuses an order too big to save, and an ID that is not safe as a record name', () => {
    const store = memoryDocStore();
    const huge = order('ord_big', { internal_notes: 'x'.repeat(RECORD_MAX_BYTES) });
    expect(() => createOrderRecord(store, ROOT, huge, NUMBERING)).toThrow(/too big/);
    expect(() => createOrderRecord(store, ROOT, order('ord/../x'), NUMBERING)).toThrow(ShopError);
    expect(store.commits).toHaveLength(0);
  });
});

describe('changeOrderRecord', () => {
  it('changes one order without touching any other', () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    createOrderRecord(store, ROOT, order('ord_b'), NUMBERING);
    const changed = changeOrderRecord(store, ROOT, 'ord_a', (record) => ({ ...record, order: { ...record.order, status: 'Open' } }));
    expect(changed).toBe(true);
    expect(stored(store, 'ord_a')?.order.status).toBe('Open');
    expect(stored(store, 'ord_b')?.order.status).toBe('Request');
    expect(store.commits.at(-1)?.map((write) => write.path)).toEqual([orderRecordPath(ROOT, 'ord_a')]);
  });

  it('reads again and reapplies the change when the order changed in between', () => {
    const store = memoryDocStore();
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    store.beforeCommit = () =>
      changeOrderRecord(store, ROOT, 'ord_a', (record) => ({ ...record, order: { ...record.order, internal_notes: 'from the phone' } }));
    changeOrderRecord(store, ROOT, 'ord_a', (record) => ({ ...record, order: { ...record.order, status: 'Open' } }));
    expect(stored(store, 'ord_a')?.order).toMatchObject({ status: 'Open', internal_notes: 'from the phone' });
  });

  it('answers false for a missing order and saves nothing when the change returns null', () => {
    const store = memoryDocStore();
    expect(changeOrderRecord(store, ROOT, 'ord_none', (record) => record)).toBe(false);
    createOrderRecord(store, ROOT, order('ord_a'), NUMBERING);
    expect(changeOrderRecord(store, ROOT, 'ord_a', () => null)).toBe(true);
    expect(store.commits).toHaveLength(1);
  });
});

describe('payment records', () => {
  const payment = { payment_id: 'pay_a', order_id: 'ord_a', date: '2026-12-27', amount: '12.00', method: 'Venmo' };

  it('saves a payment once, even when it is sent twice', () => {
    const store = memoryDocStore();
    createPaymentRecord(store, ROOT, payment);
    createPaymentRecord(store, ROOT, { ...payment, amount: '99.00' });
    expect(readPaymentRecord(store.get([paymentRecordPath(ROOT, 'pay_a')])[0] ?? null)?.payment).toEqual(payment);
  });

  it('marks a deleted payment as removed, so devices fetching changes hear about it', () => {
    const store = memoryDocStore();
    createPaymentRecord(store, ROOT, payment);
    deletePaymentRecord(store, ROOT, 'pay_a');
    const found = store.get([paymentRecordPath(ROOT, 'pay_a')])[0] ?? null;
    expect(isRemovedRecord(found)).toBe(true);
    expect(readPaymentRecord(found)).toBeNull();
    expect(found?.data.changedAt).toMatch(/^2026-12-01T/);
  });
});

describe('reading records', () => {
  it('treats a damaged record as an error, not as an empty order', () => {
    expect(readOrderRecord(null)).toBeNull();
    expect(() => readOrderRecord({ data: { order: 'not json', items: '[]' }, updateTime: 't1' })).toThrow(ShopError);
    expect(() => readOrderRecord({ data: { order: '{"order_id":1}', items: '[]' }, updateTime: 't1' })).toThrow(ShopError);
  });
});

describe('syncOrderRecords (step 2: the Sheet is still the main copy)', () => {
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const sheetWith = () => {
    const tabs = makeTestEnv().tabs;
    tabs.create('Orders', ['order_id', 'order_number', 'status']);
    tabs.create('OrderItems', ['order_id', 'line_no', 'good_name']);
    tabs.create('Payments', ['payment_id', 'order_id', 'amount']);
    tabs.create('Settings', ['key', 'value', 'public']);
    tabs.appendRows('Orders', [{ order_id: 'ord_a', order_number: '2026-0001', status: 'Open' }, { order_id: 'ord_b', order_number: '2026-0002', status: 'Request' }]);
    tabs.appendRows('OrderItems', [{ order_id: 'ord_a', line_no: '1', good_name: 'Bread' }, { order_id: 'ord_b', line_no: '1', good_name: 'Pie' }, { order_id: 'ord_a', line_no: '2', good_name: 'Jam' }]);
    tabs.appendRows('Payments', [{ payment_id: 'pay_a', order_id: 'ord_a', amount: '10.00' }]);
    tabs.appendRows('Settings', [{ key: 'order_counter', value: '2', public: 'false' }]);
    return tabs;
  };

  it('copies every order with its own items, every payment and the order counter', () => {
    const store = memoryDocStore();
    expect(syncOrderRecords(sheetWith(), store, ROOT, hash)).toMatchObject({ saved: 3, removed: 0, skipped: [] });
    expect(stored(store, 'ord_a')?.items.map((item) => item.good_name)).toEqual(['Bread', 'Jam']);
    expect(stored(store, 'ord_b')?.order.status).toBe('Request');
    expect(readPaymentRecord(store.get([paymentRecordPath(ROOT, 'pay_a')])[0] ?? null)?.payment.amount).toBe('10.00');
    expect(store.docs.get(orderCounterPath(ROOT))?.data).toEqual({ count: 2 });
    expect(store.docs.get(`${ROOT}/meta/changes`)?.data).toMatchObject({ records: 1 });
  });

  it('rewrites only what changed, reading just two small documents', () => {
    const store = memoryDocStore();
    const sheet = sheetWith();
    syncOrderRecords(sheet, store, ROOT, hash);
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 0, removed: 0 });
    sheet.updateCells('Orders', 1, { status: 'Open' });
    const before = store.reads;
    const commitsBefore = store.commits.length;
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 1, removed: 0 });
    expect(store.reads - before).toBe(2);
    expect(store.commits.slice(commitsBefore).flat().filter((write) => write.path.includes('/orders/')).map((write) => write.path)).toEqual([orderRecordPath(ROOT, 'ord_b')]);
  });

  it('marks orders and payments deleted from the Sheet as removed, once', () => {
    const store = memoryDocStore();
    const sheet = sheetWith();
    syncOrderRecords(sheet, store, ROOT, hash);
    sheet.deleteRow('Orders', 0);
    sheet.deleteRow('Payments', 0);
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 0, removed: 2 });
    expect(isRemovedRecord(store.get([orderRecordPath(ROOT, 'ord_a')])[0] ?? null)).toBe(true);
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 0, removed: 0 });
  });

  it('the nightly check compares the real records and repairs any that drifted', () => {
    const store = memoryDocStore();
    const sheet = sheetWith();
    syncOrderRecords(sheet, store, ROOT, hash);
    store.docs.delete(orderRecordPath(ROOT, 'ord_a'));
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 0 });
    expect(syncOrderRecords(sheet, store, ROOT, hash, { check: true })).toMatchObject({ saved: 1 });
    expect(stored(store, 'ord_a')?.order.status).toBe('Open');
  });

  it('skips rows it can’t save and says which, without stopping the rest', () => {
    const store = memoryDocStore();
    const sheet = sheetWith();
    sheet.appendRows('Orders', [{ order_id: 'bad id!', order_number: 'x', status: 'Open' }, { order_id: '', order_number: '', status: '' }]);
    expect(syncOrderRecords(sheet, store, ROOT, hash)).toMatchObject({ saved: 3, skipped: ['bad id!'] });
  });

  it('does nothing before setup has made the tabs', () => {
    expect(syncOrderRecords(makeTestEnv().tabs, memoryDocStore(), ROOT, hash)).toBeNull();
  });
});
