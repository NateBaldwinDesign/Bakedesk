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

/** POSTs `body` to `.../documents:{method}` and returns the answer. */
export type RestSend = (method: 'batchGet' | 'commit', body: string) => RestAnswer;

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
