/**
 * Orders, OrderItems and Payments read and saved through their Firestore records instead of the Sheet (FB-08 step 4,
 * D-219). Every other tab still goes to the Sheet. Handlers don't change: they see the same rows, by the same row
 * numbers, as if the three tabs were still in the Sheet. The Sheet's copy of the three tabs is rewritten in the
 * background. No Google services here.
 *
 * - The script keeps a copy of every record (the "snapshot"), saved in its cache between runs, and asks Firestore
 *   only for the records changed since it last looked.
 * - Inside the script lock, saves are gathered and written in one Firestore commit when the lock's work finishes,
 *   each with an "only if unchanged" check. Outside the lock, each save is written at once.
 * - Each commit also moves `meta/changes.records`, so phones watching the change numbers refetch.
 */
import { ShopError, type ShopEnv } from './Env';
import type { ChangedDoc, ChangedSince } from './FirestoreRest';
import { changesDocPath, utf8Bytes, type DocData, type DocStore, type DocWrite, type Precondition, type StoredDoc } from './FirestoreTabs';
import { isRemovedRecord, orderRecordPath, paymentRecordPath, readOrderRecord, readPaymentRecord, RECORD_MAX_BYTES, type Row } from './OrderRecords';

export const RECORD_TABS = ['Orders', 'OrderItems', 'Payments'] as const;
type RecordTab = (typeof RECORD_TABS)[number];
const isRecordTab = (tab: string): tab is RecordTab => (RECORD_TABS as readonly string[]).includes(tab);

interface Entry {
  id: string;
  row: Row;
  /** Firestore's time for the last save; '' for a record not saved yet. */
  updateTime: string;
}

interface Item {
  orderId: string;
  row: Row;
}

/** Everything the script knows about the records. Saved in the cache as JSON. */
export interface RecordState {
  v: 1;
  /** The latest `changedAt` seen, RFC 3339; the next look asks for records changed after it (less an overlap). */
  seen: string;
  /** The last `meta/changes.records` number written. */
  bump: number;
  orders: Entry[];
  items: Item[];
  payments: Entry[];
}

export interface RecordTabsDeps {
  /** The Sheet: every other tab, and the headers of the three record tabs. */
  sheet: ShopEnv['tabs'];
  store: DocStore;
  changedSince: ChangedSince;
  /** For example `shops/main`. */
  root: string;
  cache: Pick<ShopEnv['cache'], 'get' | 'put' | 'remove'>;
  now: () => Date;
}

export interface RecordTabs {
  tabs: ShopEnv['tabs'];
  /** The script lock was taken: look for changes again before the next read, and hold saves until `release`. */
  begin: () => void;
  /** The lock's work finished: write the held saves. Throws (and forgets them) when someone else saved first. */
  release: () => void;
  /** The lock's work failed: drop the held saves and the copy they changed. */
  abandon: () => void;
  /** The current rows of a record tab, fresh from Firestore. */
  rows: (tab: RecordTab) => Row[];
}

const BUSY = 'The shop is busy saving something else. Try again in a moment.';
/** Firestore stamps can land slightly out of order; looking back a minute catches any that do. */
const OVERLAP_MS = 60_000;
const EPOCH = '1970-01-01T00:00:00.000Z';
/** Firestore saves at most 500 writes at once; this stays well below. */
const COMMIT_BATCH = 200;
const CHANGED_AT = ['changedAt'] as const;
const REMOVED: DocData = { removed: 1 };

export const CACHE_HEAD = 'records_head';
const CHUNK_CHARS = 24_000;
const CACHE_SECONDS = 21_600;

const cell = (row: Row, name: string) => (row[name] ?? '').trim();

/** Orders by order number (older numbering first), then when they were made. */
const byOrder = (a: Entry, b: Entry) =>
  cell(a.row, 'order_number').localeCompare(cell(b.row, 'order_number')) ||
  cell(a.row, 'created_at').localeCompare(cell(b.row, 'created_at')) ||
  a.id.localeCompare(b.id);
const byPayment = (a: Entry, b: Entry) =>
  cell(a.row, 'date').localeCompare(cell(b.row, 'date')) ||
  cell(a.row, 'created_at').localeCompare(cell(b.row, 'created_at')) ||
  a.id.localeCompare(b.id);

const later = (a: string, b: string) => (Date.parse(b) > Date.parse(a) ? b : a);
const lookBack = (seen: string) => new Date(Math.max(0, Date.parse(seen) - OVERLAP_MS)).toISOString();

export const emptyState = (): RecordState => ({ v: 1, seen: EPOCH, bump: 0, orders: [], items: [], payments: [] });

/** Puts what changed into `state`: a changed record replaces the old one where it was; a new one goes at the end. */
export function applyChanges(state: RecordState, orders: ChangedDoc[], payments: ChangedDoc[]): void {
  for (const found of orders) {
    state.seen = later(state.seen, found.changedAt);
    const at = state.orders.findIndex((entry) => entry.id === found.id);
    const firstItem = state.items.findIndex((item) => item.orderId === found.id);
    state.items = state.items.filter((item) => item.orderId !== found.id);
    const record = readOrderRecord(found.doc);
    if (!record) {
      if (at >= 0) state.orders.splice(at, 1);
      continue;
    }
    const entry = { id: found.id, row: record.order, updateTime: found.doc.updateTime };
    if (at >= 0) state.orders[at] = entry;
    else state.orders.push(entry);
    const items = record.items.map((row) => ({ orderId: found.id, row }));
    state.items.splice(firstItem >= 0 ? firstItem : state.items.length, 0, ...items);
  }
  for (const found of payments) {
    state.seen = later(state.seen, found.changedAt);
    const at = state.payments.findIndex((entry) => entry.id === found.id);
    const record = readPaymentRecord(found.doc);
    if (!record) {
      if (at >= 0) state.payments.splice(at, 1);
      continue;
    }
    const entry = { id: found.id, row: record.payment, updateTime: found.doc.updateTime };
    if (at >= 0) state.payments[at] = entry;
    else state.payments.push(entry);
  }
}

/** Every record, in a steady order: orders by number with their items together, payments by date. */
export function fullLoad(changedSince: ChangedSince, root: string): RecordState {
  const state = emptyState();
  const orders = changedSince(root, 'orders', EPOCH);
  const payments = changedSince(root, 'payments', EPOCH);
  applyChanges(state, orders, payments);
  state.orders.sort(byOrder);
  const rank = new Map(state.orders.map((entry, i) => [entry.id, i]));
  state.items = state.items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (rank.get(a.item.orderId) ?? 0) - (rank.get(b.item.orderId) ?? 0) || a.i - b.i)
    .map(({ item }) => item);
  state.payments.sort(byPayment);
  return state;
}

/* ---------- The script cache ---------- */

interface CacheHead {
  v: 1;
  gen: number;
  chunks: number;
}

/** Saves `state` in slices the cache can hold. The head goes last, so a reader never mixes two saves. */
export function saveState(cache: RecordTabsDeps['cache'], state: RecordState): void {
  const text = JSON.stringify(state);
  const old = readHead(cache);
  const gen = (old?.gen ?? 0) + 1;
  const chunks = Math.max(1, Math.ceil(text.length / CHUNK_CHARS));
  try {
    for (let i = 0; i < chunks; i += 1) cache.put(`records_${gen}_${i}`, text.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS), CACHE_SECONDS);
    cache.put(CACHE_HEAD, JSON.stringify({ v: 1, gen, chunks } satisfies CacheHead), CACHE_SECONDS);
  } catch {
    // A full cache only means the next run reads every record again.
    cache.remove(CACHE_HEAD);
    return;
  }
  if (old) for (let i = 0; i < old.chunks; i += 1) cache.remove(`records_${old.gen}_${i}`);
}

function readHead(cache: RecordTabsDeps['cache']): CacheHead | null {
  try {
    const head = JSON.parse(cache.get(CACHE_HEAD) ?? 'null') as Partial<CacheHead> | null;
    if (head?.v !== 1 || !Number.isInteger(head.gen) || !Number.isInteger(head.chunks)) return null;
    return { v: 1, gen: Number(head.gen), chunks: Number(head.chunks) };
  } catch {
    return null;
  }
}

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && Object.values(value).every((cellValue) => typeof cellValue === 'string');
const isEntry = (value: unknown): value is Entry => {
  const entry = value as Partial<Entry> | null;
  return typeof entry?.id === 'string' && typeof entry.updateTime === 'string' && isRow(entry.row);
};
const isItem = (value: unknown): value is Item => {
  const item = value as Partial<Item> | null;
  return typeof item?.orderId === 'string' && isRow(item.row);
};

/** The saved copy, or null when any slice is missing or damaged (then every record is read again). */
export function loadState(cache: RecordTabsDeps['cache']): RecordState | null {
  const head = readHead(cache);
  if (!head) return null;
  let text = '';
  for (let i = 0; i < head.chunks; i += 1) {
    const part = cache.get(`records_${head.gen}_${i}`);
    if (part === null) return null;
    text += part;
  }
  try {
    const state = JSON.parse(text) as Partial<RecordState>;
    if (
      state.v !== 1 || typeof state.seen !== 'string' || !Number.isFinite(Date.parse(state.seen)) || typeof state.bump !== 'number' ||
      !Array.isArray(state.orders) || !state.orders.every(isEntry) ||
      !Array.isArray(state.items) || !state.items.every(isItem) ||
      !Array.isArray(state.payments) || !state.payments.every(isEntry)
    ) return null;
    return state as RecordState;
  } catch {
    return null;
  }
}

/** Forgets the saved copy, so the next run reads every record again. */
export const forgetState = (cache: RecordTabsDeps['cache']) => cache.remove(CACHE_HEAD);

/* ---------- The tabs ---------- */

export function recordTabs(deps: RecordTabsDeps): RecordTabs {
  const { sheet, store, changedSince, root, cache } = deps;
  let state: RecordState | null = null;
  let fresh = false;
  /** How deep in the script lock this run is; saves are held while above 0. */
  let depth = 0;
  const dirtyOrders = new Set<string>();
  const dirtyPayments = new Set<string>();
  /** Records deleted since the last write, with the save time to check against ('' if never saved). */
  const removedOrders = new Map<string, string>();
  const removedPayments = new Map<string, string>();
  const headerCache = new Map<string, string[] | null>();

  const headersOf = (tab: string) => {
    if (!headerCache.has(tab)) headerCache.set(tab, sheet.headers(tab));
    return headerCache.get(tab) ?? null;
  };
  const project = (tab: string, row: Row): Row => {
    const headers = headersOf(tab);
    if (!headers) throw new ShopError('SERVER', `The ${tab} tab is missing from the shop's Sheet. Run setup again.`);
    return Object.fromEntries(headers.map((name) => [name, row[name] ?? '']));
  };

  const dropState = () => {
    state = null;
    fresh = false;
    dirtyOrders.clear();
    dirtyPayments.clear();
    removedOrders.clear();
    removedPayments.clear();
  };

  /** The copy, looked over for changes once per lock (or once per run outside the lock). */
  const current = (): RecordState => {
    if (state && fresh) return state;
    const kept = state ?? loadState(cache);
    if (kept) {
      const since = lookBack(kept.seen);
      applyChanges(kept, changedSince(root, 'orders', since), changedSince(root, 'payments', since));
      state = kept;
    } else {
      state = fullLoad(changedSince, root);
    }
    fresh = true;
    saveState(cache, state);
    return state;
  };

  const orderAt = (index: number) => {
    const entry = current().orders[index];
    if (!entry) throw new ShopError('SERVER', `No row ${index + 2} in the Orders tab.`);
    return entry;
  };

  const recordData = (s: RecordState, orderId: string): DocData => {
    const entry = s.orders.find((order) => order.id === orderId);
    const items = s.items.filter((item) => item.orderId === orderId).map((item) => item.row);
    const data = { order: JSON.stringify(entry?.row ?? {}), items: JSON.stringify(items) };
    if (utf8Bytes(data.order) + utf8Bytes(data.items) > RECORD_MAX_BYTES) {
      throw new ShopError('BAD_REQUEST', 'This order is too big to save. Shorten its notes or split it into two orders.');
    }
    return data;
  };

  const preconditionFor = (updateTime: string, found: StoredDoc | null | undefined): Precondition => {
    if (updateTime) return { updateTime };
    if (!found) return { exists: false };
    if (isRemovedRecord(found)) return { updateTime: found.updateTime };
    // A record the copy didn't know about: someone else saved it first.
    throw new ShopError('SERVER', BUSY);
  };

  /** Writes every held save in one commit (or a few, for a very large change), then learns their new save times. */
  const flush = () => {
    if (!state || (dirtyOrders.size === 0 && dirtyPayments.size === 0)) return;
    const s = state;
    try {
      const orderEntries = new Map(s.orders.map((entry) => [entry.id, entry]));
      const paymentEntries = new Map(s.payments.map((entry) => [entry.id, entry]));
      const plans: { path: string; updateTime: string; data: DocData; entry: Entry | null }[] = [];
      for (const id of dirtyOrders) {
        const entry = orderEntries.get(id) ?? null;
        const removedAt = removedOrders.get(id);
        if (!entry && removedAt === undefined) continue;
        if (!entry && removedAt === '') continue;
        plans.push({ path: orderRecordPath(root, id), updateTime: entry ? entry.updateTime : removedAt ?? '', data: entry ? recordData(s, id) : REMOVED, entry });
      }
      for (const id of dirtyPayments) {
        const entry = paymentEntries.get(id) ?? null;
        const removedAt = removedPayments.get(id);
        if (!entry && !removedAt) continue;
        let data: DocData = REMOVED;
        if (entry) {
          data = { payment: JSON.stringify(entry.row) };
          if (utf8Bytes(String(data.payment)) > RECORD_MAX_BYTES) throw new ShopError('BAD_REQUEST', 'This payment is too big to save. Shorten its note.');
        }
        plans.push({ path: paymentRecordPath(root, id), updateTime: entry ? entry.updateTime : removedAt ?? '', data, entry });
      }
      if (plans.length === 0) return;
      const unsaved = plans.filter((plan) => !plan.updateTime).map((plan) => plan.path);
      const existing = new Map(unsaved.length > 0 ? store.get(unsaved).map((found, i) => [unsaved[i] ?? '', found] as const) : []);
      const writes: DocWrite[] = plans.map((plan) => ({
        kind: 'set',
        path: plan.path,
        data: plan.data,
        precondition: preconditionFor(plan.updateTime, existing.get(plan.path)),
        serverTime: CHANGED_AT,
      }));
      for (let at = 0; at < writes.length; at += COMMIT_BATCH) {
        s.bump = Math.max(deps.now().getTime(), s.bump + 1);
        const batch = [...writes.slice(at, at + COMMIT_BATCH), { kind: 'set', path: changesDocPath(root), data: { records: s.bump }, onlyFields: ['records'] } satisfies DocWrite];
        if (store.commit(batch) !== 'saved') throw new ShopError('SERVER', BUSY);
      }
      const live = plans.filter((plan) => plan.entry);
      const found = live.length > 0 ? store.get(live.map((plan) => plan.path)) : [];
      live.forEach((plan, i) => {
        if (plan.entry) plan.entry.updateTime = found[i]?.updateTime ?? '';
      });
      dirtyOrders.clear();
      dirtyPayments.clear();
      removedOrders.clear();
      removedPayments.clear();
      saveState(cache, s);
    } catch (error) {
      dropState();
      forgetState(cache);
      throw error;
    }
  };

  /** After a change: write it now outside the lock, or hold it until the lock's work finishes. */
  const changed = () => {
    if (depth === 0) flush();
  };

  const touchOrder = (id: string) => dirtyOrders.add(id);

  const appendOrders = (rows: readonly Row[]) => {
    const s = current();
    for (const raw of rows) {
      const row = project('Orders', raw);
      const id = cell(row, 'order_id');
      if (!id) throw new ShopError('SERVER', 'An order needs an ID before it can be saved.');
      if (s.orders.some((entry) => entry.id === id)) throw new ShopError('SERVER', `Order ${id} is already saved.`);
      s.orders.push({ id, row, updateTime: removedOrders.get(id) ?? '' });
      removedOrders.delete(id);
      touchOrder(id);
    }
  };

  const appendItems = (rows: readonly Row[]) => {
    const s = current();
    for (const raw of rows) {
      const row = project('OrderItems', raw);
      const orderId = cell(row, 'order_id');
      if (!s.orders.some((entry) => entry.id === orderId)) throw new ShopError('SERVER', `Order ${orderId || '(blank)'} isn't saved, so its lines can't be.`);
      s.items.push({ orderId, row });
      touchOrder(orderId);
    }
  };

  const appendPayments = (rows: readonly Row[]) => {
    const s = current();
    for (const raw of rows) {
      const row = project('Payments', raw);
      const id = cell(row, 'payment_id');
      if (!id) throw new ShopError('SERVER', 'A payment needs an ID before it can be saved.');
      if (s.payments.some((entry) => entry.id === id)) throw new ShopError('SERVER', `Payment ${id} is already saved.`);
      s.payments.push({ id, row, updateTime: removedPayments.get(id) ?? '' });
      removedPayments.delete(id);
      dirtyPayments.add(id);
    }
  };

  const merge = (tab: string, row: Row, values: Readonly<Row>): Row => {
    const headers = headersOf(tab) ?? [];
    for (const name of Object.keys(values)) {
      if (!headers.includes(name)) throw new ShopError('SERVER', `The ${tab} tab is missing the column ${name}. Run setup to add it back.`);
    }
    return { ...row, ...values };
  };

  const rowsOf = (tab: RecordTab): Row[] => {
    const s = current();
    switch (tab) {
      case 'Orders':
        return s.orders.map((entry) => entry.row);
      case 'OrderItems':
        return s.items.map((item) => item.row);
      case 'Payments':
        return s.payments.map((entry) => entry.row);
    }
  };

  const tabs: ShopEnv['tabs'] = {
    headers: (tab) => (isRecordTab(tab) ? headersOf(tab) : sheet.headers(tab)),
    create: (tab, headers) => {
      headerCache.delete(tab);
      sheet.create(tab, headers);
    },
    createReport: (tab, cells) => sheet.createReport(tab, cells),
    addColumns: (tab, headers) => {
      headerCache.delete(tab);
      sheet.addColumns(tab, headers);
    },
    readRows: (tab) => {
      if (!isRecordTab(tab)) return sheet.readRows(tab);
      if (!headersOf(tab)) return [];
      return rowsOf(tab).map((row) => project(tab, row));
    },
    appendRows: (tab, rows) => {
      if (!isRecordTab(tab)) return sheet.appendRows(tab, rows);
      if (!headersOf(tab)) throw new ShopError('SERVER', `The ${tab} tab is missing from the shop's Sheet. Run setup again.`);
      switch (tab) {
        case 'Orders':
          appendOrders(rows);
          break;
        case 'OrderItems':
          appendItems(rows);
          break;
        case 'Payments':
          appendPayments(rows);
          break;
      }
      changed();
    },
    updateCells: (tab, index, values) => {
      if (!isRecordTab(tab)) return sheet.updateCells(tab, index, values);
      const s = current();
      switch (tab) {
        case 'Orders': {
          const entry = orderAt(index);
          entry.row = merge(tab, entry.row, values);
          touchOrder(entry.id);
          break;
        }
        case 'OrderItems': {
          const item = s.items[index];
          if (!item) throw new ShopError('SERVER', `No row ${index + 2} in the OrderItems tab.`);
          item.row = merge(tab, item.row, values);
          touchOrder(item.orderId);
          break;
        }
        case 'Payments': {
          const entry = s.payments[index];
          if (!entry) throw new ShopError('SERVER', `No row ${index + 2} in the Payments tab.`);
          entry.row = merge(tab, entry.row, values);
          dirtyPayments.add(entry.id);
          break;
        }
      }
      changed();
    },
    deleteRow: (tab, index) => {
      if (!isRecordTab(tab)) return sheet.deleteRow(tab, index);
      const s = current();
      switch (tab) {
        case 'Orders': {
          const entry = orderAt(index);
          s.orders.splice(index, 1);
          // An order's record holds its lines, so they go with it.
          s.items = s.items.filter((item) => item.orderId !== entry.id);
          removedOrders.set(entry.id, entry.updateTime);
          touchOrder(entry.id);
          break;
        }
        case 'OrderItems': {
          const item = s.items[index];
          if (!item) throw new ShopError('SERVER', `No row ${index + 2} in the OrderItems tab.`);
          s.items.splice(index, 1);
          touchOrder(item.orderId);
          break;
        }
        case 'Payments': {
          const entry = s.payments[index];
          if (!entry) throw new ShopError('SERVER', `No row ${index + 2} in the Payments tab.`);
          s.payments.splice(index, 1);
          removedPayments.set(entry.id, entry.updateTime);
          dirtyPayments.add(entry.id);
          break;
        }
      }
      changed();
    },
  };

  return {
    tabs,
    begin: () => {
      depth += 1;
      if (depth > 1) return;
      fresh = false;
      headerCache.clear();
    },
    release: () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) flush();
    },
    abandon: () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) dropState();
    },
    rows: (tab) => {
      fresh = false;
      return tabs.readRows(tab);
    },
  };
}

/** Wraps the script lock so held record saves are written before the lock is let go (or dropped if the work failed). */
export function withRecordLock(records: RecordTabs, lock: ShopEnv['withLock']): ShopEnv['withLock'] {
  return <T>(work: () => T): T =>
    lock(() => {
      records.begin();
      let result: T;
      try {
        result = work();
      } catch (error) {
        records.abandon();
        throw error;
      }
      records.release();
      return result;
    });
}

/* ---------- The Sheet's copy, and the switch between the two ---------- */

export interface TabRows {
  tab: RecordTab;
  headers: string[];
  rows: Row[];
}

/** The three tabs as the records have them, ready to write to the Sheet. Missing tabs are left out. */
export function recordTabRows(records: RecordTabs, sheet: ShopEnv['tabs']): TabRows[] {
  return RECORD_TABS.flatMap((tab) => {
    const headers = sheet.headers(tab);
    return headers ? [{ tab, headers, rows: records.rows(tab) }] : [];
  });
}

/** A short fingerprint of the three tabs, so the Sheet is only rewritten when something changed. */
export const tabRowsHash = (copies: readonly TabRows[], sha256Hex: (text: string) => string) =>
  sha256Hex(JSON.stringify(copies.map(({ tab, headers, rows }) => [tab, rows.map((row) => headers.map((name) => row[name] ?? ''))]))).slice(0, 32);

const keyOf = (tab: RecordTab, row: Row) => {
  switch (tab) {
    case 'Orders':
      return cell(row, 'order_id');
    case 'OrderItems':
      return cell(row, 'order_id');
    case 'Payments':
      return cell(row, 'payment_id');
  }
};

/**
 * The tabs whose rows differ between the Sheet and the records, ignoring row order (lines are compared within each
 * order, and blank rows are skipped). Used before switching, so no order or payment is left behind.
 */
export function differingTabs(sheet: ShopEnv['tabs'], records: RecordTabs): RecordTab[] {
  return RECORD_TABS.filter((tab) => {
    const headers = sheet.headers(tab);
    if (!headers) return false;
    const fingerprint = (rows: Row[]) =>
      rows
        .filter((row) => headers.some((name) => (row[name] ?? '').trim() !== ''))
        .map((row) => `${keyOf(tab, row)}\u0000${JSON.stringify(headers.map((name) => row[name] ?? ''))}`)
        .sort()
        .join('\n');
    return fingerprint(sheet.readRows(tab)) !== fingerprint(records.rows(tab));
  });
}
