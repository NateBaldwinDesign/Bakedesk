/**
 * `drops.delete`: removes a drop for good, for drops made by mistake, called off or made to test (DROP-DELETE-01).
 * Real orders still in progress block it. Its test orders go with it; its canceled orders move to Orders without a drop.
 */
import { dropsDeletePayload, type DropsListData } from '../../src/logic/dropContracts';
import { boolCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { listDrops } from './Drops';
import { clearStorefrontCache } from './Settings';
import { logLine, parsePayload } from './Table';

const cell = (row: Record<string, string> | undefined, column: string) => (row?.[column] ?? '').trim();
const isTest = (row: Record<string, string>) => boolCell.safeParse(row.is_test ?? '').data === true;
const isCanceled = (row: Record<string, string>) => cell(row, 'status').toLowerCase() === 'canceled';

/** Deletes rows whose column holds one of the IDs, last first so the row numbers stay right. */
function deleteRowsFor(env: ShopEnv, tab: string, column: string, ids: ReadonlySet<string>): void {
  const rows = env.tabs.readRows(tab);
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (ids.has(cell(rows[index], column))) env.tabs.deleteRow(tab, index);
  }
}

export function deleteDrop(payload: unknown, env: ShopEnv): DropsListData {
  const { dropId } = parsePayload(dropsDeletePayload, payload);
  const { name, photoFileId } = env.withLock(() => {
    const drops = env.tabs.readRows('Drops');
    const index = drops.findIndex((row) => cell(row, 'drop_id') === dropId);
    const row = drops[index];
    if (!row) throw new ShopError('NOT_FOUND', 'That drop isn’t in your Sheet anymore. Refresh and try again.');
    const dropName = cell(row, 'name') || 'This drop';

    const orders = env.tabs.readRows('Orders').filter((order) => cell(order, 'drop_id') === dropId);
    const live = orders.filter((order) => !isTest(order) && !isCanceled(order));
    if (live.length > 0) {
      const count = live.length === 1 ? '1 order' : `${live.length} orders`;
      throw new ShopError('CONFLICT', `${dropName} has ${count} that ${live.length === 1 ? 'isn’t' : 'aren’t'} canceled. Cancel ${live.length === 1 ? 'it' : 'them'} first, or end the drop instead.`);
    }

    const testIds = new Set(orders.filter(isTest).map((order) => cell(order, 'order_id')).filter((id) => id !== ''));
    if (testIds.size > 0) {
      deleteRowsFor(env, 'Payments', 'order_id', testIds);
      deleteRowsFor(env, 'OrderItems', 'order_id', testIds);
      deleteRowsFor(env, 'Orders', 'order_id', testIds);
    }
    const now = env.now().toISOString();
    env.tabs.readRows('Orders').forEach((order, orderIndex) => {
      if (cell(order, 'drop_id') === dropId) env.tabs.updateCells('Orders', orderIndex, { drop_id: '', updated_at: now });
    });
    env.tabs.deleteRow('Drops', index);
    return { name: dropName, photoFileId: cell(row, 'photo_file_id') };
  });
  if (photoFileId) {
    try {
      env.drive.trash(photoFileId);
    } catch {
      // BakeDesk can only trash files it made; a photo added by hand stays where it is.
      logLine(env, 'warn', 'drops.delete', `The photo of ${name} (${photoFileId}) couldn’t be moved to the trash. Remove it in Drive if you don’t need it.`);
    }
  }
  logLine(env, 'info', 'drops.delete', `Deleted the drop ${name}.`);
  clearStorefrontCache(env);
  return listDrops(env);
}
