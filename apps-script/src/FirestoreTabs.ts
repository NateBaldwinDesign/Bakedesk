/**
 * The shop's tabs kept in Firestore instead of the Sheet (FB-02, D-166). Works exactly like the Sheet
 * `tabs` in Env.ts, so every handler keeps working. No Google services here: the documents come and go
 * through a `DocStore`, which Google.ts backs with Firestore's REST API and tests back with memory.
 *
 * Layout under `root` (for example `shops/{shopId}`):
 * - `tabs/{Tab}` holds the header row, the page list and the tab's change number.
 * - `tabs/{Tab}/pages/{id}` holds up to `maxRows` rows as one JSON text, so a whole tab is a few reads.
 * - `meta/changes` holds each tab's latest change number, so a device can check for news with one read.
 *
 * Every save rewrites the tab document and only goes through if no one else saved it since it was read,
 * so saves to one tab take turns, like the script's lock. A save that loses the race tries again.
 */
import { z } from 'zod';
import { ShopError, type ShopEnv } from './Env';

export type FieldValue = string | number | readonly string[] | readonly number[];
export type DocData = Readonly<Record<string, FieldValue>>;

export interface StoredDoc {
  data: DocData;
  /** Firestore's save time, used to save only if nothing changed since. */
  updateTime: string;
}

export type Precondition = { updateTime: string } | { exists: false };

export type DocWrite =
  | {
      kind: 'set';
      path: string;
      data: DocData;
      precondition?: Precondition;
      onlyFields?: readonly string[];
      /** Fields Firestore fills with its own save time (read back as a timestamp string). */
      serverTime?: readonly string[];
    }
  | { kind: 'delete'; path: string };

/** Reads and all-or-nothing saves of documents, by path below the database root. */
export interface DocStore {
  get(paths: readonly string[]): (StoredDoc | null)[];
  /** `conflict` when a precondition failed; nothing was saved then. */
  commit(writes: readonly DocWrite[]): 'saved' | 'conflict';
}

export interface PageLimits {
  maxRows: number;
  /** Bytes of the JSON page text; Firestore documents hold at most 1 MiB. */
  maxBytes: number;
}

export const PAGE_LIMITS: PageLimits = { maxRows: 400, maxBytes: 900_000 };

/** One try plus three retries (plan Section 3.2). */
export const MAX_TRIES = 4;

const BUSY = 'The shop is busy saving something else. Try again in a moment.';

const tabDocSchema = z.object({
  headers: z.array(z.string()),
  pages: z.array(z.string()),
  sizes: z.array(z.number().int().nonnegative()),
  version: z.number().int().nonnegative(),
  nextPage: z.number().int().positive(),
});
export type TabDoc = z.infer<typeof tabDocSchema>;

const pageRowsSchema = z.array(z.array(z.string()));

export const tabDocPath = (root: string, tab: string) => `${root}/tabs/${tab}`;
export const pageDocPath = (root: string, tab: string, id: string) => `${root}/tabs/${tab}/pages/${id}`;
export const changesDocPath = (root: string) => `${root}/meta/changes`;

export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** Splits rows into pages in order, each within the limits. A row too big for any page is refused. */
export function splitIntoPages(rows: readonly (readonly string[])[], limits: PageLimits, tab: string): string[][][] {
  const pages: string[][][] = [];
  let current: string[][] = [];
  let bytes = 2;
  for (const row of rows) {
    const rowBytes = utf8Bytes(JSON.stringify(row)) + 1;
    if (rowBytes + 2 > limits.maxBytes) throw new ShopError('SERVER', `A row in the ${tab} tab is too big to save. Shorten its text.`);
    if (current.length >= limits.maxRows || bytes + rowBytes > limits.maxBytes) {
      pages.push(current);
      current = [];
      bytes = 2;
    }
    current.push([...row]);
    bytes += rowBytes;
  }
  if (current.length > 0) pages.push(current);
  return pages;
}

/** A Firestore field path: plain names as they are, others in backticks. */
export function fieldPath(name: string): string {
  return /^[A-Za-z_][A-Za-z_0-9]*$/.test(name) ? name : `\`${name.replace(/[\\`]/g, (c) => `\\${c}`)}\``;
}

const missingTab = (tab: string) => new ShopError('SERVER', `The ${tab} tab is missing. Run setup again.`);
const missingRow = (tab: string, index: number) => new ShopError('SERVER', `Row ${index + 2} is missing from the ${tab} tab.`);

/** A tab document's header row, page list and change number, or null when it doesn't exist. Throws when damaged. */
export function readTabDoc(found: StoredDoc | null | undefined): { doc: TabDoc; updateTime: string } | null {
  if (!found) return null;
  return { doc: tabDocSchema.parse(found.data), updateTime: found.updateTime };
}

function readPage(found: StoredDoc | null | undefined): string[][] | null {
  if (!found) return null;
  const rows = found.data.rows;
  if (typeof rows !== 'string') throw new ShopError('SERVER', 'A saved page of shop data is damaged.');
  return pageRowsSchema.parse(JSON.parse(rows));
}

/** One whole tab: its headers, every row as cells, and its change number. Null when the tab doesn't exist. */
export function readWholeTab(store: DocStore, root: string, tab: string): { headers: string[]; rows: string[][]; version: number } | null {
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const first = readTabDoc(store.get([tabDocPath(root, tab)])[0]);
    if (!first) return null;
    const [again, ...pages] = store.get([tabDocPath(root, tab), ...first.doc.pages.map((id) => pageDocPath(root, tab, id))]);
    if (again?.updateTime !== first.updateTime) continue;
    const rows = pages.map(readPage);
    if (rows.some((page) => page === null)) continue;
    return { headers: first.doc.headers, rows: rows.flatMap((page) => page ?? []), version: first.doc.version };
  }
  throw new ShopError('SERVER', BUSY);
}

/** The Firestore `tabs`. `root` is the shop's document path, for example `shops/abc`. */
export function firestoreTabs(store: DocStore, root: string, limits: PageLimits = PAGE_LIMITS): ShopEnv['tabs'] {
  const tabPath = (tab: string) => tabDocPath(root, tab);
  const pagePath = (tab: string, id: string) => pageDocPath(root, tab, id);
  const changesPath = changesDocPath(root);

  const tabDocData = (doc: TabDoc): DocData => ({ ...doc });
  const pageData = (rows: readonly (readonly string[])[]): DocData => ({ rows: JSON.stringify(rows) });

  /** The tab document and change number writes that end every save. */
  const finishWrites = (tab: string, doc: TabDoc, precondition: Precondition): DocWrite[] => [
    { kind: 'set', path: tabPath(tab), data: tabDocData(doc), precondition },
    { kind: 'set', path: changesPath, data: { [tab]: doc.version }, onlyFields: [fieldPath(tab)] },
  ];

  /** Runs `attempt` until it saves; it returns the writes to commit, or null when there is nothing to save. */
  const saveWithRetries = (attempt: () => DocWrite[] | null) => {
    for (let tries = 0; tries < MAX_TRIES; tries += 1) {
      const writes = attempt();
      if (!writes || store.commit(writes) === 'saved') return;
    }
    throw new ShopError('SERVER', BUSY);
  };

  const loadTab = (tab: string) => {
    const found = readTabDoc(store.get([tabPath(tab)])[0]);
    if (!found) throw missingTab(tab);
    return found;
  };

  /** Puts `rows` where page `at` was (or after the last page when `at` is the page count), splitting as needed. */
  const replacePage = (tab: string, doc: TabDoc, at: number, rows: readonly (readonly string[])[]) => {
    const chunks = splitIntoPages(rows, limits, tab);
    const pages = [...doc.pages];
    const sizes = [...doc.sizes];
    let nextPage = doc.nextPage;
    const writes: DocWrite[] = [];
    const oldId = pages[at];
    const ids = chunks.map((_, i) => (i === 0 && oldId !== undefined ? oldId : String(nextPage++)));
    chunks.forEach((chunk, i) => writes.push({ kind: 'set', path: pagePath(tab, ids[i] ?? ''), data: pageData(chunk) }));
    if (chunks.length === 0 && oldId !== undefined) writes.push({ kind: 'delete', path: pagePath(tab, oldId) });
    pages.splice(at, oldId === undefined ? 0 : 1, ...ids);
    sizes.splice(at, oldId === undefined ? 0 : 1, ...chunks.map((chunk) => chunk.length));
    return { writes, doc: { ...doc, pages, sizes, nextPage, version: doc.version + 1 } };
  };

  /** Finds the page holding row `index` and the row's place in it. */
  const locate = (doc: TabDoc, index: number) => {
    let start = 0;
    for (let page = 0; page < doc.sizes.length; page += 1) {
      const size = doc.sizes[page] ?? 0;
      if (index >= start && index < start + size) return { page, offset: index - start };
      start += size;
    }
    return null;
  };

  /** Reads one row's page, lets `change` edit its rows, and saves it with the tab document. */
  const changeRow = (tab: string, index: number, change: (rows: string[][], offset: number, headers: string[]) => void) =>
    saveWithRetries(() => {
      const { doc, updateTime } = loadTab(tab);
      const spot = Number.isInteger(index) ? locate(doc, index) : null;
      if (!spot) throw missingRow(tab, index);
      const rows = readPage(store.get([pagePath(tab, doc.pages[spot.page] ?? '')])[0]);
      if (!rows?.[spot.offset]) return null; // The page moved since the tab was read; read again.
      change(rows, spot.offset, doc.headers);
      const next = replacePage(tab, doc, spot.page, rows);
      return [...next.writes, ...finishWrites(tab, next.doc, { updateTime })];
    });

  const readAll = (tab: string) => readWholeTab(store, root, tab);

  const createTab = (tab: string, headers: readonly string[], rows: readonly (readonly string[])[]) => {
    const empty: TabDoc = { headers: [...headers], pages: [], sizes: [], version: 0, nextPage: 1 };
    const next = replacePage(tab, empty, 0, rows);
    const writes = [...next.writes, ...finishWrites(tab, next.doc, { exists: false })];
    if (store.commit(writes) === 'conflict') throw new ShopError('SERVER', `The ${tab} tab already exists.`);
  };

  return {
    headers: (tab) => readTabDoc(store.get([tabPath(tab)])[0])?.doc.headers ?? null,
    create: (tab, headers) => createTab(tab, headers, []),
    createReport: (tab, cells) => {
      const [first = [], ...rest] = cells;
      createTab(tab, first, rest);
    },
    addColumns: (tab, headers) =>
      saveWithRetries(() => {
        const { doc, updateTime } = loadTab(tab);
        const next = { ...doc, headers: [...doc.headers, ...headers], version: doc.version + 1 };
        return finishWrites(tab, next, { updateTime });
      }),
    readRows: (tab) => {
      const found = readAll(tab);
      if (!found) return [];
      return found.rows.map((row) => Object.fromEntries(found.headers.map((name, i) => [name, row[i] ?? ''])));
    },
    appendRows: (tab, rows) => {
      if (rows.length === 0) return;
      saveWithRetries(() => {
        const { doc, updateTime } = loadTab(tab);
        const added = rows.map((row) => doc.headers.map((name) => row[name] ?? ''));
        const last = doc.pages.length - 1;
        const lastRows = last >= 0 ? readPage(store.get([pagePath(tab, doc.pages[last] ?? '')])[0]) : [];
        if (!lastRows) return null;
        const next = replacePage(tab, doc, Math.max(last, 0), [...lastRows, ...added]);
        return [...next.writes, ...finishWrites(tab, next.doc, { updateTime })];
      });
    },
    updateCells: (tab, index, values) =>
      changeRow(tab, index, (rows, offset, headers) => {
        const row = headers.map((_, i) => rows[offset]?.[i] ?? '');
        for (const [name, value] of Object.entries(values)) {
          const column = headers.indexOf(name);
          if (column < 0) throw new ShopError('SERVER', `The ${tab} tab is missing the column ${name}. Run setup to add it back.`);
          row[column] = value;
        }
        rows[offset] = row;
      }),
    deleteRow: (tab, index) => changeRow(tab, index, (rows, offset) => void rows.splice(offset, 1)),
  };
}

/** One tab as the Sheet holds it, to copy into Firestore. */
export interface TabCopy {
  tab: string;
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}

/**
 * Makes Firestore's copy of one tab match the Sheet (FB-03). A fingerprint of the copied content is kept on
 * the tab document, so an unchanged tab costs one read and no write; any normal save drops the fingerprint.
 * Returns true when it rewrote the tab.
 */
export function copyTabToFirestore(
  store: DocStore,
  root: string,
  { tab, headers, rows }: TabCopy,
  sha256Hex: (text: string) => string,
  limits: PageLimits = PAGE_LIMITS,
): boolean {
  const hash = sha256Hex(JSON.stringify({ headers, rows }));
  const chunks = splitIntoPages(rows, limits, tab);
  const pages = chunks.map((_, n) => String(n + 1));
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const old = store.get([tabDocPath(root, tab)])[0];
    if (old?.data.copyHash === hash) return false;
    const parsed = old ? tabDocSchema.safeParse(old.data) : null;
    const before = parsed?.success ? parsed.data : null;
    const version = (before?.version ?? 0) + 1;
    const writes: DocWrite[] = chunks.map((chunk, n) => ({ kind: 'set', path: pageDocPath(root, tab, pages[n] ?? ''), data: { rows: JSON.stringify(chunk) } }));
    for (const id of before?.pages ?? []) if (!pages.includes(id)) writes.push({ kind: 'delete', path: pageDocPath(root, tab, id) });
    writes.push(
      {
        kind: 'set',
        path: tabDocPath(root, tab),
        data: { headers: [...headers], pages, sizes: chunks.map((chunk) => chunk.length), version, nextPage: pages.length + 1, copyHash: hash },
        precondition: old ? { updateTime: old.updateTime } : { exists: false },
      },
      { kind: 'set', path: changesDocPath(root), data: { [tab]: version }, onlyFields: [fieldPath(tab)] },
    );
    if (store.commit(writes) === 'saved') return true;
  }
  throw new ShopError('SERVER', BUSY);
}
