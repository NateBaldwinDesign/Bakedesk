/**
 * Test mode (TEST-01): a secret test link opens test drops and lets the baker place real orders that are marked Test.
 * Test orders get real order pages and emails but stay out of stock, reports, the calendar, reminders and day counts.
 */
import type { OrdersDeleteTestsData } from '../../src/logic/orderContracts';
import type { SettingsData } from '../../src/logic/contracts';
import { boolCell } from '../../src/logic/sheetCells';
import type { ShopEnv } from './Env';
import { newInvoiceToken } from './Payments';
import { getSettings, putSettings, readSettings } from './Settings';
import { logLine } from './Table';

/** Codes shorter than this are never accepted, so a blank or hand-typed short value can't open test mode. */
const MIN_CODE = 24;

/** True when the code matches the shop's saved test link code. */
export function isTestCode(settings: Record<string, string>, code: string | undefined): boolean {
  const saved = (settings.test_link_code ?? '').trim();
  if (saved.length < MIN_CODE || code === undefined || code.length !== saved.length) return false;
  let diff = 0;
  for (let index = 0; index < saved.length; index += 1) diff |= saved.charCodeAt(index) ^ code.charCodeAt(index);
  return diff === 0;
}

/** settings.newTestLink: makes a new secret code, so any older test link stops working. */
export function newTestLink(_payload: unknown, env: ShopEnv): SettingsData {
  env.withLock(() => putSettings(env, { test_link_code: newInvoiceToken(env) }));
  logLine(env, 'info', 'settings.newTestLink', 'Made a new test link. Older test links no longer work.');
  return getSettings(env);
}

const isTestRow = (row: Record<string, string>) => boolCell.safeParse(row.is_test ?? '').data === true;

/** Deletes rows whose column holds one of the IDs, last first so the row numbers stay right. */
function deleteRowsFor(env: ShopEnv, tab: string, column: string, ids: ReadonlySet<string>): void {
  const rows = env.tabs.readRows(tab);
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (ids.has((rows[index]?.[column] ?? '').trim())) env.tabs.deleteRow(tab, index);
  }
}

/** orders.deleteTests: removes every test order with its lines and payments. Real orders are never touched. */
export function deleteTestOrders(_payload: unknown, env: ShopEnv): OrdersDeleteTestsData {
  const deleted = env.withLock((): number => {
    const ids = new Set(
      env.tabs
        .readRows('Orders')
        .filter(isTestRow)
        .map((row) => (row.order_id ?? '').trim())
        .filter((id) => id !== ''),
    );
    if (ids.size === 0) return 0;
    deleteRowsFor(env, 'Payments', 'order_id', ids);
    deleteRowsFor(env, 'OrderItems', 'order_id', ids);
    const rows = env.tabs.readRows('Orders');
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      const row = rows[index];
      if (row && isTestRow(row) && ids.has((row.order_id ?? '').trim())) env.tabs.deleteRow('Orders', index);
    }
    return ids.size;
  });
  if (deleted > 0) logLine(env, 'info', 'orders.deleteTests', `Deleted ${deleted === 1 ? '1 test order' : `${deleted} test orders`}.`);
  return { deleted };
}

/** True when the request carries the shop's test link code. */
export const testModeFor = (env: ShopEnv, code: string | undefined): boolean => isTestCode(readSettings(env), code);
