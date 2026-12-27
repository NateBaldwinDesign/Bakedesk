/**
 * This device's copy of the shop's order and payment records (FB-08 step 3, D-218). The first read fetches every
 * record; after that, only records Firestore stamped as changed since the last look. Removed records drop out.
 * Kept on this device between app opens (owner approved 2026-12-27), and wiped at sign-out.
 */
import { z } from 'zod';
import { isRemovedRecord, readOrderRecord, readPaymentRecord } from '../../../apps-script/src/OrderRecords';
import type { StoredDoc } from '../../../apps-script/src/FirestoreTabs';
import { readJson, removeItem, writeJson } from '../../storage';
import { recordsKey } from '../auth/session';

export type RecordCollection = 'orders' | 'payments';

export interface ChangedRecord {
  id: string;
  doc: StoredDoc;
  /** Firestore's save time for the record, as an RFC 3339 timestamp. */
  changedAt: string;
}

/** Fetches the records in a collection changed after `since` (an RFC 3339 timestamp). */
export type FetchChanged = (collection: RecordCollection, since: string) => Promise<ChangedRecord[]>;

export interface RecordCache {
  docs: Record<RecordCollection, Map<string, StoredDoc>>;
  /** The latest save time seen per collection, in milliseconds; null before the first fetch. */
  seen: Record<RecordCollection, number | null>;
  refreshing: Promise<void> | null;
}

export const emptyRecordCache = (): RecordCache => ({
  docs: { orders: new Map(), payments: new Map() },
  seen: { orders: null, payments: null },
  refreshing: null,
});

/**
 * Looks this far back before the last save seen. A save is stamped with the time its request arrived, so one that
 * was still finishing during the last look can carry a slightly earlier time; re-reading the overlap catches it.
 */
export const OVERLAP_MS = 60_000;
const COLLECTIONS: readonly RecordCollection[] = ['orders', 'payments'];

const sinceFor = (seen: number | null) => new Date(seen === null ? 0 : Math.max(0, seen - OVERLAP_MS)).toISOString();

/** Returns how many records changed. */
async function refreshOne(cache: RecordCache, collection: RecordCollection, fetchChanged: FetchChanged): Promise<number> {
  const changed = await fetchChanged(collection, sinceFor(cache.seen[collection]));
  const docs = cache.docs[collection];
  let seen = cache.seen[collection] ?? 0;
  for (const { id, doc, changedAt } of changed) {
    if (isRemovedRecord(doc)) docs.delete(id);
    else {
      // Throws on a damaged record, so the device falls back to the script rather than showing a wrong order.
      if (collection === 'orders') readOrderRecord(doc);
      else readPaymentRecord(doc);
      docs.set(id, doc);
    }
    const at = Date.parse(changedAt);
    if (Number.isFinite(at)) seen = Math.max(seen, at);
  }
  const moved = seen !== cache.seen[collection];
  cache.seen[collection] = seen;
  return changed.length + (moved ? 1 : 0);
}

/** Brings the cache up to date, calling `onChange` if anything changed. Screens asking at the same time share one fetch. */
export function refreshRecords(cache: RecordCache, fetchChanged: FetchChanged, onChange?: () => void): Promise<void> {
  if (!cache.refreshing) {
    cache.refreshing = Promise.all(COLLECTIONS.map((collection) => refreshOne(cache, collection, fetchChanged))).then(
      (counts) => {
        cache.refreshing = null;
        if (counts.some((count) => count > 0)) onChange?.();
      },
      (error: unknown) => {
        cache.refreshing = null;
        throw error;
      },
    );
  }
  return cache.refreshing;
}

/** Orders in the order they were numbered (2026-0042 before 2026-0100), the way the Sheet lists them. */
function byOrderNumber(a: Record<string, string>, b: Record<string, string>): number {
  const parts = (row: Record<string, string>) => {
    const [year = '', count = ''] = (row.order_number ?? '').split('-');
    return [Number.parseInt(year, 10) || 0, Number.parseInt(count, 10) || 0] as const;
  };
  const [yearA, countA] = parts(a);
  const [yearB, countB] = parts(b);
  return yearA - yearB || countA - countB || (a.order_id ?? '').localeCompare(b.order_id ?? '');
}

/** The Orders, OrderItems and Payments rows the cached records add up to. */
export function recordRows(cache: RecordCache): Record<'Orders' | 'OrderItems' | 'Payments', Record<string, string>[]> {
  const orders = [...cache.docs.orders.values()].flatMap((doc) => {
    const record = readOrderRecord(doc);
    return record ? [record] : [];
  });
  orders.sort((a, b) => byOrderNumber(a.order, b.order));
  const payments = [...cache.docs.payments.values()].flatMap((doc) => {
    const record = readPaymentRecord(doc);
    return record ? [record.payment] : [];
  });
  payments.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.payment_id ?? '').localeCompare(b.payment_id ?? ''));
  return { Orders: orders.map((record) => record.order), OrderItems: orders.flatMap((record) => record.items), Payments: payments };
}

const fieldSchema = z.union([z.string(), z.number(), z.array(z.string()), z.array(z.number())]);
const storedDocSchema = z.object({ data: z.record(z.string(), fieldSchema), updateTime: z.string() });
const storedCacheSchema = z.object({
  orders: z.array(z.tuple([z.string(), storedDocSchema])),
  payments: z.array(z.tuple([z.string(), storedDocSchema])),
  seen: z.object({ orders: z.number().nullable(), payments: z.number().nullable() }),
});

/** The copy kept on this device from the last time the app was open, or an empty one. */
export function loadRecordCache(shopId: string): RecordCache {
  const stored = readJson(recordsKey(shopId), storedCacheSchema);
  const cache = emptyRecordCache();
  if (!stored) return cache;
  cache.docs.orders = new Map(stored.orders);
  cache.docs.payments = new Map(stored.payments);
  cache.seen = { ...stored.seen };
  return cache;
}

/** Keeps the copy on this device. If the phone's storage is full, the next app open just fetches everything again. */
export function storeRecordCache(shopId: string, cache: RecordCache): void {
  writeJson(recordsKey(shopId), { orders: [...cache.docs.orders], payments: [...cache.docs.payments], seen: cache.seen });
}

/** Wipes the copy kept on this device (sign-out, or the shop no longer lists this device). */
export const forgetRecordCache = (shopId: string) => removeItem(recordsKey(shopId));
