import { describe, expect, it } from 'vitest';
import { ShopError } from './Env';
import { commitBody, decodeFields } from './FirestoreRest';
import { MAX_TRIES } from './FirestoreTabs';
import {
  changeOrderRecord,
  createOrderRecord,
  createPaymentRecord,
  deletePaymentRecord,
  orderCounterPath,
  orderNumberText,
  orderRecordPath,
  paymentRecordPath,
  readOrderRecord,
  readPaymentRecord,
  RECORD_MAX_BYTES,
  type OrderRecord,
} from './OrderRecords';
import { memoryDocStore } from './testEnv';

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
    expect(stored(store, 'ord_a')?.changedAt).toMatch(/^t\d+$/);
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

  it('deletes a payment (the shop script only)', () => {
    const store = memoryDocStore();
    createPaymentRecord(store, ROOT, payment);
    deletePaymentRecord(store, ROOT, 'pay_a');
    expect(store.docs.has(paymentRecordPath(ROOT, 'pay_a'))).toBe(false);
  });
});

describe('reading records', () => {
  it('treats a damaged record as an error, not as an empty order', () => {
    expect(readOrderRecord(null)).toBeNull();
    expect(() => readOrderRecord({ data: { order: 'not json', items: '[]' }, updateTime: 't1' })).toThrow(ShopError);
    expect(() => readOrderRecord({ data: { order: '{"order_id":1}', items: '[]' }, updateTime: 't1' })).toThrow(ShopError);
  });
});
