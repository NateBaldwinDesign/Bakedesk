/**
 * The one way the shop script reads and writes its Sheet tabs (plan Section 6, caching; skill
 * sheet-schema-change). Columns are found by header name, every row is checked on read, and
 * writes go through `toCell` so nothing typed in becomes a formula. Call the writers inside `env.withLock`.
 */
import type { z } from 'zod';
import { makeId } from '../../src/logic/newIds';
import { missingColumns, SELF_ADDED_COLUMNS, TABS, type TabName } from '../../src/logic/schema';
import { describeIssues, toCell, type CellValue } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';

type Column<T extends TabName> = (typeof TABS)[T][number];
export type RowValues<T extends TabName> = Partial<Record<Column<T>, CellValue>>;

export interface TableRead<R> {
  rows: R[];
  /** Plain-English notes about rows that couldn't be used; they are also written to the Log tab by `logSkipped`. */
  skipped: string[];
}

/** Stops with a plain message when the tab or one of its columns is missing, instead of reading wrong cells. */
export function checkTab(env: ShopEnv, tab: TabName): void {
  const headers = env.tabs.headers(tab);
  if (headers === null) throw new ShopError('SERVER', `The ${tab} tab is missing from your Sheet. Run setup to add it back.`);
  const missing = neededColumns(headers, tab);
  if (missing.length > 0) {
    throw new ShopError('SERVER', `The ${tab} tab is missing the column ${missing.join(', ')}. Run setup to add it back.`);
  }
}

/** The tab's missing columns, apart from the ones a save adds by itself (`SELF_ADDED_COLUMNS`). */
export function neededColumns(headers: readonly string[], tab: TabName): string[] {
  const later = SELF_ADDED_COLUMNS[tab] ?? [];
  return missingColumns(headers, TABS[tab]).filter((name) => !later.includes(name));
}

/** Adds the tab's self-added columns it doesn't have yet, before a save writes them. Call inside `env.withLock`. */
export function addSelfAddedColumns(env: ShopEnv, tab: TabName): void {
  const headers = env.tabs.headers(tab);
  const missing = headers === null ? [] : missingColumns(headers, SELF_ADDED_COLUMNS[tab] ?? []);
  if (missing.length > 0) env.tabs.addColumns(tab, missing);
}

/** Every row of `tab` that matches `schema`. Blank rows are ignored; bad rows are skipped and described. */
export function readTable<R>(env: ShopEnv, tab: TabName, schema: z.ZodType<R>): TableRead<R> {
  checkTab(env, tab);
  const result: TableRead<R> = { rows: [], skipped: [] };
  env.tabs.readRows(tab).forEach((raw, index) => {
    if (Object.values(raw).every((cell) => cell.trim() === '')) return;
    const parsed = schema.safeParse(raw);
    if (parsed.success) result.rows.push(parsed.data);
    else result.skipped.push(describeIssues(tab, index + 2, parsed.error.issues));
  });
  return result;
}

const cells = (values: Record<string, CellValue | undefined>) =>
  Object.fromEntries(Object.entries(values).flatMap(([name, value]) => (value === undefined ? [] : [[name, toCell(value)]])));

export function appendRow<T extends TabName>(env: ShopEnv, tab: T, values: RowValues<T>): void {
  appendRows(env, tab, [values]);
}

/** Adds several rows in one write. */
export function appendRows<T extends TabName>(env: ShopEnv, tab: T, rows: readonly RowValues<T>[]): void {
  checkTab(env, tab);
  if (rows.length > 0) env.tabs.appendRows(tab, rows.map(cells));
}

/**
 * Changes the named cells of the first row whose `keyColumn` equals `key`, leaving every other cell
 * (including the baker's own columns) alone. Returns false when no row matches.
 */
export function updateRow<T extends TabName>(
  env: ShopEnv,
  tab: T,
  keyColumn: Column<T>,
  key: string,
  changes: RowValues<T>,
): boolean {
  checkTab(env, tab);
  const index = env.tabs.readRows(tab).findIndex((row) => (row[keyColumn] ?? '').trim() === key);
  if (index < 0) return false;
  env.tabs.updateCells(tab, index, cells(changes));
  return true;
}

/** A new row ID such as `cat_k3x9q2m7ab`: the prefix and 10 random lowercase letters and digits. */
export function newId(env: ShopEnv, prefix: string): string {
  return makeId(prefix, env.randomBytes(10));
}

/** The payload checked by `schema`, or BAD_REQUEST naming the first problem in plain words. */
export function parsePayload<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.filter((part) => typeof part === 'string').pop();
  throw new ShopError('BAD_REQUEST', `${field ? `${field}: ` : ''}${issue?.message ?? 'The request was not valid.'}`);
}

export type LogLevel = 'info' | 'warn' | 'error';

/** Adds a row to the Log tab, which the baker can read in the Sheet. */
export function logLine(env: ShopEnv, level: LogLevel, action: string, message: string): void {
  appendRow(env, 'Log', { ts: env.now().toISOString(), level, action, message });
}

/** Writes each skipped-row note from a read to the Log tab, so the baker can fix the cell. */
export function logSkipped(env: ShopEnv, action: string, read: TableRead<unknown>): void {
  for (const note of read.skipped) logLine(env, 'warn', action, note);
}
