/**
 * Orders (with their items) and payments as one Firestore record each (D-216, first step of FB-08). An order is
 * saved all at once or not at all, a save only touches its own record, and order numbers come from one counter
 * record changed with an "only if unchanged" check. Every save asks Firestore to stamp `changedAt`, so a device
 * can later fetch only the records that changed. Not used by the live shop yet. No Google services here.
 *
 * Layout under `root` (for example `shops/main`):
 * - `orders/{order_id}`: `order` (the Orders row as JSON), `items` (its OrderItems rows as JSON), `changedAt`.
 * - `payments/{payment_id}`: `payment` (the Payments row as JSON), `changedAt`.
 * - `meta/orderCounter`: `count`, the last order number used, the same as the Sheet's `order_counter` setting.
 */
import { z } from 'zod';
import { ShopError } from './Env';
import { MAX_TRIES, utf8Bytes, type DocStore, type DocWrite, type StoredDoc } from './FirestoreTabs';

/** The largest order or payment record, in bytes of its JSON text. Firestore allows 1 MiB; a real order is a few KB. */
export const RECORD_MAX_BYTES = 100_000;

export type Row = Record<string, string>;

export interface OrderRecord {
  order: Row;
  items: Row[];
}

export interface StoredOrderRecord extends OrderRecord {
  /** Firestore's time for the last save; '' on a record saved before change stamps. */
  changedAt: string;
  updateTime: string;
}

export interface Numbering {
  /** Today in the shop's time zone, `YYYY-MM-DD`; its year starts the order number. */
  today: string;
  /** The Sheet's `order_counter`, used only when the counter record doesn't exist yet. */
  startCount: number;
}

export const orderRecordPath = (root: string, orderId: string) => `${root}/orders/${orderId}`;
export const paymentRecordPath = (root: string, paymentId: string) => `${root}/payments/${paymentId}`;
export const orderCounterPath = (root: string) => `${root}/meta/orderCounter`;

/** The readable order number, like 2026-0042. */
export const orderNumberText = (today: string, count: number) => `${today.slice(0, 4)}-${String(count).padStart(4, '0')}`;

const BUSY = 'The shop is busy saving something else. Try again in a moment.';
const CHANGED_AT = ['changedAt'] as const;

const rowSchema = z.record(z.string(), z.string());
const rowsSchema = z.array(rowSchema);
const counterSchema = z.object({ count: z.number().int().nonnegative() });

function safeId(id: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new ShopError('BAD_REQUEST', 'That ID has characters a saved record can’t use.');
  return id;
}

function parseJson<T>(schema: z.ZodType<T>, text: unknown, what: string): T {
  try {
    if (typeof text !== 'string') throw new Error('missing');
    return schema.parse(JSON.parse(text));
  } catch {
    throw new ShopError('SERVER', `A saved ${what} is damaged.`);
  }
}

const stamp = (data: StoredDoc['data']) => (typeof data.changedAt === 'string' ? data.changedAt : '');

export function readOrderRecord(found: StoredDoc | null): StoredOrderRecord | null {
  if (!found) return null;
  return {
    order: parseJson(rowSchema, found.data.order, 'order'),
    items: parseJson(rowsSchema, found.data.items, 'order'),
    changedAt: stamp(found.data),
    updateTime: found.updateTime,
  };
}

export function readPaymentRecord(found: StoredDoc | null): { payment: Row; changedAt: string } | null {
  if (!found) return null;
  return { payment: parseJson(rowSchema, found.data.payment, 'payment'), changedAt: stamp(found.data) };
}

function orderData(record: OrderRecord) {
  const data = { order: JSON.stringify(record.order), items: JSON.stringify(record.items) };
  if (utf8Bytes(data.order) + utf8Bytes(data.items) > RECORD_MAX_BYTES) {
    throw new ShopError('BAD_REQUEST', 'This order is too big to save. Shorten its notes or split it into two orders.');
  }
  return data;
}

function readCounter(found: StoredDoc | null | undefined, startCount: number): number {
  if (!found) return Math.max(0, startCount);
  const parsed = counterSchema.safeParse(found.data);
  if (!parsed.success) throw new ShopError('SERVER', 'The saved order counter is damaged.');
  return parsed.data.count;
}

/**
 * Saves a new order with its items and gives it the next order number, all in one save. Sending the same order
 * again returns the number it already has and uses no new one. Returns the order number.
 */
export function createOrderRecord(store: DocStore, root: string, record: OrderRecord, numbering: Numbering): string {
  const orderId = safeId(record.order.order_id ?? '');
  const path = orderRecordPath(root, orderId);
  const counterPath = orderCounterPath(root);
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const [existing, counter] = store.get([path, counterPath]);
    const saved = readOrderRecord(existing ?? null);
    if (saved) return saved.order.order_number ?? '';
    const count = readCounter(counter, numbering.startCount) + 1;
    const orderNumber = orderNumberText(numbering.today, count);
    const data = orderData({ order: { ...record.order, order_number: orderNumber }, items: record.items });
    const writes: DocWrite[] = [
      { kind: 'set', path, data, precondition: { exists: false }, serverTime: CHANGED_AT },
      { kind: 'set', path: counterPath, data: { count }, precondition: counter ? { updateTime: counter.updateTime } : { exists: false } },
    ];
    if (store.commit(writes) === 'saved') return orderNumber;
  }
  throw new ShopError('SERVER', BUSY);
}

/**
 * Changes one saved order. `change` gets the latest copy and returns the new one, or null to save nothing; it runs
 * again with a fresh copy when someone else saved the order in between. Returns false when there is no such order.
 */
export function changeOrderRecord(store: DocStore, root: string, orderId: string, change: (record: OrderRecord) => OrderRecord | null): boolean {
  const path = orderRecordPath(root, safeId(orderId));
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const saved = readOrderRecord(store.get([path])[0] ?? null);
    if (!saved) return false;
    const next = change({ order: saved.order, items: saved.items });
    if (!next) return true;
    const data = orderData({ order: { ...next.order, order_id: orderId }, items: next.items });
    const write: DocWrite = { kind: 'set', path, data, precondition: { updateTime: saved.updateTime }, serverTime: CHANGED_AT };
    if (store.commit([write]) === 'saved') return true;
  }
  throw new ShopError('SERVER', BUSY);
}

/** Saves a new payment. Sending the same payment again changes nothing. */
export function createPaymentRecord(store: DocStore, root: string, payment: Row): void {
  const path = paymentRecordPath(root, safeId(payment.payment_id ?? ''));
  const data = { payment: JSON.stringify(payment) };
  if (utf8Bytes(data.payment) > RECORD_MAX_BYTES) throw new ShopError('BAD_REQUEST', 'This payment is too big to save. Shorten its note.');
  if (store.commit([{ kind: 'set', path, data, precondition: { exists: false }, serverTime: CHANGED_AT }]) === 'saved') return;
  if (!store.get([path])[0]) throw new ShopError('SERVER', BUSY);
}

/** Removes a payment the baker deleted. Only the shop script does this; phones may not delete. */
export function deletePaymentRecord(store: DocStore, root: string, paymentId: string): void {
  store.commit([{ kind: 'delete', path: paymentRecordPath(root, safeId(paymentId)) }]);
}
