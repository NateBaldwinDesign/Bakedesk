/**
 * The shop's everyday tabs with Firestore as the main copy (FB-09, D-220). Goods, drops, Settings and the
 * other small tabs are read and saved through their Firestore pages (FirestoreTabs.ts); every other tab
 * (Sessions, Log, the Sheet's report tabs, and the order tabs below the records) still goes to `sheet`.
 *
 * Reading a whole tab from Firestore costs one read per page, so each tab is also kept in the script cache
 * under its change number. A request then costs one read (`meta/changes`, which holds every tab's change
 * number) plus only the tabs that changed since. Only the script saves these tabs, always under the script
 * lock, so `refresh` at the start of each lock is enough to see every save made by another run.
 */
import { z } from 'zod';
import type { ShopEnv } from './Env';
import { changesDocPath, firestoreTabs, PAGE_LIMITS, readWholeTab, type DocStore, type PageLimits } from './FirestoreTabs';
import { MIRRORED_TABS } from './Mirror';
import { RECORD_TABS } from './RecordTabs';

/** The tabs Firestore keeps as the main copy once the switch is on. */
export const FIRESTORE_MAIN_TABS: readonly string[] = MIRRORED_TABS.filter((tab) => !(RECORD_TABS as readonly string[]).includes(tab));

export type TabCache = Pick<ShopEnv['cache'], 'get' | 'put' | 'remove'>;

export interface WholeTab {
  headers: string[];
  rows: string[][];
  version: number;
}

export interface ShopTabs {
  tabs: ShopEnv['tabs'];
  /** Forgets what this run read, so the next read sees saves made by other runs. Called as the lock is taken. */
  refresh(): void;
  /** One whole Firestore tab (cached), or null when it doesn't exist. */
  whole(tab: string): WholeTab | null;
  /** Each tab's change number, from `meta/changes`. */
  versions(): Readonly<Record<string, number>>;
}

const CHUNK_CHARS = 24_000;
const CACHE_SECONDS = 21_600;
const MAX_CHUNKS = 40;
const cachedTabSchema = z.object({ headers: z.array(z.string()), rows: z.array(z.array(z.string())), version: z.number().int() });

export const tabCacheKey = (tab: string, version: number) => `tab_${tab}_${version}`;

/** Saves `text` in slices under `key_0`, `key_1`, ...; `key` itself (the slice count) is written last. */
function putChunked(cache: TabCache, key: string, text: string): void {
  const count = Math.ceil(text.length / CHUNK_CHARS);
  if (count > MAX_CHUNKS) return;
  try {
    for (let i = 0; i < count; i += 1) cache.put(`${key}_${i}`, text.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS), CACHE_SECONDS);
    cache.put(key, String(count), CACHE_SECONDS);
  } catch {
    cache.remove(key);
  }
}

function getChunked(cache: TabCache, key: string): string | null {
  const count = Number(cache.get(key));
  if (!Number.isInteger(count) || count < 1 || count > MAX_CHUNKS) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part = cache.get(`${key}_${i}`);
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join('');
}

function readCachedTab(cache: TabCache, tab: string, version: number): WholeTab | null {
  const text = getChunked(cache, tabCacheKey(tab, version));
  if (text === null) return null;
  try {
    const parsed = cachedTabSchema.safeParse(JSON.parse(text));
    return parsed.success && parsed.data.version === version ? parsed.data : null;
  } catch {
    return null;
  }
}

const toRecords = ({ headers, rows }: WholeTab) => rows.map((row) => Object.fromEntries(headers.map((name, i) => [name, row[i] ?? ''])));

export function shopTabs({
  sheet,
  store,
  root,
  cache,
  limits = PAGE_LIMITS,
  mainTabs = FIRESTORE_MAIN_TABS,
}: {
  sheet: ShopEnv['tabs'];
  store: DocStore;
  root: string;
  cache: TabCache;
  limits?: PageLimits;
  mainTabs?: readonly string[];
}): ShopTabs {
  const firestore = firestoreTabs(store, root, limits);
  const isMain = (tab: string) => mainTabs.includes(tab);
  let versions: Record<string, number> | null = null;
  const memo = new Map<string, WholeTab | null>();

  const loadVersions = () => {
    if (versions) return versions;
    const found = store.get([changesDocPath(root)])[0];
    const next: Record<string, number> = {};
    for (const [name, value] of Object.entries(found?.data ?? {})) if (typeof value === 'number') next[name] = value;
    versions = next;
    return next;
  };

  const whole = (tab: string): WholeTab | null => {
    if (memo.has(tab)) return memo.get(tab) ?? null;
    const version = loadVersions()[tab];
    let found = version === undefined ? null : readCachedTab(cache, tab, version);
    if (!found) {
      found = readWholeTab(store, root, tab);
      if (found) putChunked(cache, tabCacheKey(tab, found.version), JSON.stringify(found));
    }
    memo.set(tab, found);
    return found;
  };

  /** After a save the change numbers moved on, so read them again next time. */
  const saved = (tab: string) => {
    memo.delete(tab);
    versions = null;
  };

  const write =
    <A extends unknown[]>(run: (tab: string, ...rest: A) => void, fallback: (tab: string, ...rest: A) => void) =>
    (tab: string, ...rest: A) => {
      if (!isMain(tab)) return fallback(tab, ...rest);
      try {
        run(tab, ...rest);
      } finally {
        saved(tab);
      }
    };

  const tabs: ShopEnv['tabs'] = {
    headers: (tab) => (isMain(tab) ? (whole(tab)?.headers.slice() ?? null) : sheet.headers(tab)),
    readRows: (tab) => {
      if (!isMain(tab)) return sheet.readRows(tab);
      const found = whole(tab);
      return found ? toRecords(found) : [];
    },
    create: write(firestore.create, sheet.create),
    createReport: write(firestore.createReport, sheet.createReport),
    addColumns: write(firestore.addColumns, sheet.addColumns),
    appendRows: write(firestore.appendRows, sheet.appendRows),
    updateCells: write(firestore.updateCells, sheet.updateCells),
    deleteRow: write(firestore.deleteRow, sheet.deleteRow),
  };

  return {
    tabs,
    whole,
    refresh: () => {
      memo.clear();
      versions = null;
    },
    versions: () => loadVersions(),
  };
}

/** The tabs whose change number moved on since the Sheet copy was last written (`saved` is that JSON). */
export function staleSheetTabs(current: Readonly<Record<string, number>>, saved: string | null, names: readonly string[] = FIRESTORE_MAIN_TABS): string[] {
  let copied: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(saved ?? '{}');
    if (parsed && typeof parsed === 'object') copied = parsed as Record<string, unknown>;
  } catch {
    copied = {};
  }
  return names.filter((tab) => current[tab] !== undefined && copied[tab] !== current[tab]);
}

/** The change numbers to remember once `tabs` were written to the Sheet. */
export function copiedVersions(current: Readonly<Record<string, number>>, saved: string | null, tabs: readonly string[]): string {
  let copied: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(saved ?? '{}');
    if (parsed && typeof parsed === 'object') copied = parsed as Record<string, unknown>;
  } catch {
    copied = {};
  }
  const next: Record<string, number> = {};
  for (const [tab, value] of Object.entries(copied)) if (typeof value === 'number') next[tab] = value;
  for (const tab of tabs) if (current[tab] !== undefined) next[tab] = current[tab];
  return JSON.stringify(next);
}

/** Tabs whose rows differ between the Sheet and Firestore (same headers and same rows in the same order). */
export function differingMainTabs(sheet: ShopEnv['tabs'], main: ShopTabs, names: readonly string[] = FIRESTORE_MAIN_TABS): string[] {
  return names.filter((tab) => {
    const headers = sheet.headers(tab);
    const found = main.whole(tab);
    if (headers === null || found === null) return headers !== null || found !== null;
    return JSON.stringify(headers) !== JSON.stringify(found.headers) || JSON.stringify(sheet.readRows(tab)) !== JSON.stringify(toRecords(found));
  });
}
