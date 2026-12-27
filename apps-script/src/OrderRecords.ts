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
 * - `meta/recordHashes`: the shop script's note of what it last saved, so a sync only rewrites what changed.
 * A deleted order or payment stays as `{ removed: 1, changedAt }`, so a device fetching changes hears about it.
 */
import { z } from 'zod';
import { ShopError } from './Env';
import type { ShopEnv } from './Env';
import { changesDocPath, MAX_TRIES, utf8Bytes, type DocData, type DocStore, type DocWrite, type StoredDoc } from './FirestoreTabs';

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
export const recordHashesPath = (root: string) => `${root}/meta/recordHashes`;

const REMOVED: DocData = { removed: 1 };

/** True for an order or payment that was deleted (kept as a marker so devices hear about it). */
export const isRemovedRecord = (found: StoredDoc | null | undefined) => found?.data.removed === 1;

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
  if (!found || isRemovedRecord(found)) return null;
  return {
    order: parseJson(rowSchema, found.data.order, 'order'),
    items: parseJson(rowsSchema, found.data.items, 'order'),
    changedAt: stamp(found.data),
    updateTime: found.updateTime,
  };
}

export function readPaymentRecord(found: StoredDoc | null): { payment: Row; changedAt: string } | null {
  if (!found || isRemovedRecord(found)) return null;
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
      { kind: 'set', path, data, precondition: existing ? { updateTime: existing.updateTime } : { exists: false }, serverTime: CHANGED_AT },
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

/** Marks a payment the baker deleted as removed. Only the shop script does this. */
export function deletePaymentRecord(store: DocStore, root: string, paymentId: string): void {
  store.commit([{ kind: 'set', path: paymentRecordPath(root, safeId(paymentId)), data: REMOVED, serverTime: CHANGED_AT }]);
}

export interface RecordSync {
  saved: number;
  removed: number;
  /** IDs of rows that couldn't become records (an unusable ID, or too big). */
  skipped: string[];
}

/** Firestore saves at most 500 writes at once; this stays well below. */
const SYNC_BATCH = 200;
const SYNCED_TABS = ['Orders', 'OrderItems', 'Payments'] as const;
const REMOVED_HASH = 'removed';

/** The tabs whose changes need a record sync. */
export const needsRecordSync = (tabs: Iterable<string>) => [...tabs].some((tab) => (SYNCED_TABS as readonly string[]).includes(tab));

/** Every order and payment record the Sheet's rows call for, by path relative to `root`. */
function wantedRecords(sheet: ShopEnv['tabs'], skipped: string[]): Map<string, DocData> {
  const wanted = new Map<string, DocData>();
  const itemsByOrder = new Map<string, Row[]>();
  for (const item of sheet.readRows('OrderItems')) {
    const orderId = (item.order_id ?? '').trim();
    itemsByOrder.set(orderId, [...(itemsByOrder.get(orderId) ?? []), item]);
  }
  const add = (id: string, key: string, make: () => DocData) => {
    if (!id) return;
    try {
      const path = `${key}/${safeId(id)}`;
      if (!wanted.has(path)) wanted.set(path, make());
    } catch {
      skipped.push(id);
    }
  };
  for (const order of sheet.readRows('Orders')) {
    const id = (order.order_id ?? '').trim();
    add(id, 'orders', () => orderData({ order, items: itemsByOrder.get(id) ?? [] }));
  }
  for (const payment of sheet.readRows('Payments')) {
    const id = (payment.payment_id ?? '').trim();
    add(id, 'payments', () => {
      const data = { payment: JSON.stringify(payment) };
      if (utf8Bytes(data.payment) > RECORD_MAX_BYTES) throw new Error('too big');
      return data;
    });
  }
  return wanted;
}

const hashOf = (data: DocData, sha256Hex: (text: string) => string) =>
  data.removed === 1 ? REMOVED_HASH : sha256Hex(JSON.stringify([data.order ?? '', data.items ?? '', data.payment ?? ''])).slice(0, 16);

/** The notes from the last sync; empty (so everything is rewritten) when missing or damaged. */
function readHashes(found: StoredDoc | null | undefined): Map<string, string> {
  try {
    const parsed = z.record(z.string(), z.string()).safeParse(JSON.parse(typeof found?.data.hashes === 'string' ? found.data.hashes : '{}'));
    return new Map(parsed.success ? Object.entries(parsed.data) : []);
  } catch {
    return new Map();
  }
}

/**
 * Makes the order and payment records match the Sheet, which is still the main copy (FB-08 step 2). Only records
 * that changed since the last sync are rewritten; deleted rows become removed markers. With `check`, it compares
 * the real records instead of its notes (one read per record), and repairs any that drifted. Null before setup.
 * Call inside the script lock.
 */
export function syncOrderRecords(
  sheet: ShopEnv['tabs'],
  store: DocStore,
  root: string,
  sha256Hex: (text: string) => string,
  { check = false }: { check?: boolean } = {},
): RecordSync | null {
  if (SYNCED_TABS.some((tab) => !sheet.headers(tab))) return null;
  const skipped: string[] = [];
  const wanted = wantedRecords(sheet, skipped);
  const sheetCount = Math.max(0, Number.parseInt(sheet.readRows('Settings').find((row) => (row.key ?? '').trim() === 'order_counter')?.value ?? '', 10) || 0);

  const [hashesDoc, counter] = store.get([recordHashesPath(root), orderCounterPath(root)]);
  let known = readHashes(hashesDoc);
  if (check) {
    const paths = [...new Set([...known.keys(), ...wanted.keys()])];
    const found = paths.length > 0 ? store.get(paths.map((path) => `${root}/${path}`)) : [];
    known = new Map(paths.flatMap((path, i) => (found[i] ? [[path, hashOf(found[i].data, sha256Hex)] as const] : [])));
  }

  const result: RecordSync = { saved: 0, removed: 0, skipped };
  const writes: DocWrite[] = [];
  const next = new Map(known);
  for (const [path, data] of wanted) {
    const hash = hashOf(data, sha256Hex);
    if (known.get(path) === hash) continue;
    writes.push({ kind: 'set', path: `${root}/${path}`, data, serverTime: CHANGED_AT });
    next.set(path, hash);
    result.saved += 1;
  }
  for (const [path, hash] of known) {
    if (wanted.has(path) || hash === REMOVED_HASH) continue;
    writes.push({ kind: 'set', path: `${root}/${path}`, data: REMOVED, serverTime: CHANGED_AT });
    next.set(path, REMOVED_HASH);
    result.removed += 1;
  }
  // Only ever raised: a number once given out is never given again.
  if (!counter || readCounter(counter, sheetCount) < sheetCount) writes.push({ kind: 'set', path: orderCounterPath(root), data: { count: sheetCount } });
  if (writes.length === 0 && hashesDoc) return result;

  writes.push(
    { kind: 'set', path: recordHashesPath(root), data: { hashes: JSON.stringify(Object.fromEntries(next)) } },
    { kind: 'set', path: changesDocPath(root), data: { records: 1 }, onlyFields: ['records'] },
  );
  for (let at = 0; at < writes.length; at += SYNC_BATCH) {
    // The notes go last, so a sync that stops midway is simply redone next time.
    if (store.commit(writes.slice(at, at + SYNC_BATCH)) !== 'saved') throw new ShopError('SERVER', BUSY);
  }
  return result;
}
