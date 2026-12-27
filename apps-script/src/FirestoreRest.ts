/**
 * Turns DocStore calls into Firestore REST requests and reads the answers (FB-02). No Google services:
 * `send` does the actual call, from Google.ts with UrlFetchApp or from tests with a fake.
 */
import { ShopError } from './Env';
import type { DocData, DocStore, DocWrite, FieldValue, StoredDoc } from './FirestoreTabs';

export interface RestAnswer {
  status: number;
  text: string;
}

/**
 * POSTs `body` to `.../documents:{method}` and returns the answer. A `runQuery` goes to `.../documents/{parent}:runQuery`
 * instead, so it searches the collections below `parent`.
 */
export type RestSend = (method: 'batchGet' | 'commit' | 'runQuery', body: string, parent?: string) => RestAnswer;

/** A record found by a "changed since" search: its ID within the collection, the document and its `changedAt` stamp. */
export interface ChangedDoc {
  id: string;
  doc: StoredDoc;
  changedAt: string;
}

/** Finds the records in `collection` below `parent` whose Firestore-stamped `changedAt` is later than `since` (RFC 3339). */
export type ChangedSince = (parent: string, collection: string, since: string) => ChangedDoc[];

type RestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { arrayValue: { values?: RestValue[] } };

function encodeValue(value: FieldValue | string | number): RestValue {
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
}

export function encodeFields(data: DocData): Record<string, RestValue> {
  return Object.fromEntries(Object.entries(data).map(([name, value]) => [name, encodeValue(value)]));
}

function decodeValue(value: unknown): FieldValue | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.stringValue === 'string') return v.stringValue;
  if (typeof v.integerValue === 'string') return Number(v.integerValue);
  if (typeof v.doubleValue === 'number') return v.doubleValue;
  if (typeof v.timestampValue === 'string') return v.timestampValue;
  if (typeof v.arrayValue === 'object' && v.arrayValue !== null) {
    const items = ((v.arrayValue as { values?: unknown[] }).values ?? []).map(decodeValue);
    if (items.every((item): item is string => typeof item === 'string')) return items;
    if (items.every((item): item is number => typeof item === 'number')) return items;
  }
  return null;
}

export function decodeFields(fields: unknown): DocData {
  if (typeof fields !== 'object' || fields === null) return {};
  const data: Record<string, FieldValue> = {};
  for (const [name, value] of Object.entries(fields)) {
    const decoded = decodeValue(value);
    if (decoded !== null) data[name] = decoded;
  }
  return data;
}

/** `database` is `projects/{projectId}/databases/(default)`. */
export function commitBody(database: string, writes: readonly DocWrite[]): string {
  const name = (path: string) => `${database}/documents/${path}`;
  return JSON.stringify({
    writes: writes.map((write) => {
      if (write.kind === 'delete') return { delete: name(write.path) };
      return {
        update: { name: name(write.path), fields: encodeFields(write.data) },
        ...(write.onlyFields ? { updateMask: { fieldPaths: write.onlyFields } } : {}),
        ...(write.serverTime?.length
          ? { updateTransforms: write.serverTime.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) }
          : {}),
        ...(write.precondition ? { currentDocument: write.precondition } : {}),
      };
    }),
  });
}

const failed = (what: string, answer: RestAnswer) =>
  new ShopError('SERVER', `Firestore ${what} failed: ${answer.status} ${answer.text.replace(/\s+/g, ' ').slice(0, 200)}`);

/** A DocStore on Firestore's REST API. */
export function restDocStore(database: string, send: RestSend): DocStore {
  const prefix = `${database}/documents/`;
  return {
    get: (paths) => {
      if (paths.length === 0) return [];
      const answer = send('batchGet', JSON.stringify({ documents: paths.map((path) => prefix + path) }));
      if (answer.status >= 300) throw failed('read', answer);
      const found = new Map<string, StoredDoc>();
      const items: unknown = JSON.parse(answer.text);
      for (const item of Array.isArray(items) ? items : []) {
        const doc = (item as { found?: { name?: unknown; fields?: unknown; updateTime?: unknown } }).found;
        if (doc && typeof doc.name === 'string' && typeof doc.updateTime === 'string') {
          found.set(doc.name, { data: decodeFields(doc.fields), updateTime: doc.updateTime });
        }
      }
      return paths.map((path) => found.get(prefix + path) ?? null);
    },
    commit: (writes) => {
      const answer = send('commit', commitBody(database, writes));
      if (answer.status < 300) return 'saved';
      // A stale save time answers 400 FAILED_PRECONDITION; "only if new" and busy documents answer 409 (D-165).
      if (answer.status === 409 || (answer.status === 400 && answer.text.includes('FAILED_PRECONDITION'))) return 'conflict';
      throw failed('save', answer);
    },
  };
}

const timestampOf = (fields: unknown): string => {
  const value = typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>).changedAt : undefined;
  const stamp = typeof value === 'object' && value !== null ? (value as Record<string, unknown>).timestampValue : undefined;
  return typeof stamp === 'string' ? stamp : '';
};

/**
 * The shop script's "changed since" search (FB-08 step 4, D-219): the same `runQuery` the admin uses (D-218), paged
 * oldest first, so the script only downloads the order and payment records that changed since it last looked.
 */
export function restChangedSince(database: string, send: RestSend, pageSize = 300): ChangedSince {
  return (parent, collection, since) => {
    if (!/^[a-z]+$/i.test(collection) || !/^[A-Za-z0-9_/-]+$/.test(parent)) throw new ShopError('SERVER', 'That records search isn’t allowed.');
    const prefix = `${database}/documents/${parent}/${collection}/`;
    const found: ChangedDoc[] = [];
    let after: { at: string; name: string } | null = null;
    for (;;) {
      const structuredQuery = {
        from: [{ collectionId: collection }],
        where: { fieldFilter: { field: { fieldPath: 'changedAt' }, op: 'GREATER_THAN', value: { timestampValue: since } } },
        orderBy: [
          { field: { fieldPath: 'changedAt' }, direction: 'ASCENDING' },
          { field: { fieldPath: '__name__' }, direction: 'ASCENDING' },
        ],
        limit: pageSize,
        ...(after ? { startAt: { values: [{ timestampValue: after.at }, { referenceValue: after.name }], before: false } } : {}),
      };
      const answer = send('runQuery', JSON.stringify({ structuredQuery }), parent);
      if (answer.status >= 300) throw failed('search', answer);
      const items: unknown = JSON.parse(answer.text);
      const page: { name: string; fields: unknown; updateTime: string }[] = [];
      for (const item of Array.isArray(items) ? items : []) {
        const doc = (item as { document?: { name?: unknown; fields?: unknown; updateTime?: unknown } }).document;
        if (doc && typeof doc.name === 'string' && typeof doc.updateTime === 'string') {
          page.push({ name: doc.name, fields: doc.fields, updateTime: doc.updateTime });
        }
      }
      for (const doc of page) {
        if (!doc.name.startsWith(prefix)) continue;
        found.push({ id: doc.name.slice(prefix.length), doc: { data: decodeFields(doc.fields), updateTime: doc.updateTime }, changedAt: timestampOf(doc.fields) });
      }
      const last = page.at(-1);
      if (page.length < pageSize || !last) return found;
      after = { at: timestampOf(last.fields), name: last.name };
    }
  };
}
