/** `goods.delete`: removes an archived good or box for good (GOODS-DELETE-01, D-141). Past orders keep its name. */
import { goodsDeletePayload, type GoodsData } from '../../src/logic/goodsContracts';
import { dropState } from '../../src/logic/drops';
import { ShopError, type ShopEnv } from './Env';
import { goodsData } from './Goods';
import { readDrops } from './Drops';
import { shopToday } from './Schedule';
import { clearStorefrontCache, readSettings } from './Settings';
import { logLine, parsePayload } from './Table';

const FINISHED = ['complete', 'canceled'];
const cell = (row: Record<string, string> | undefined, column: string) => (row?.[column] ?? '').trim();

function refuse(message: string): never {
  throw new ShopError('BAD_REQUEST', message);
}

/** Deletes every row of the tab whose column holds the ID, last first so the row numbers stay right. */
function deleteRows(env: ShopEnv, tab: string, column: string, id: string): void {
  const rows = env.tabs.readRows(tab);
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (cell(rows[index], column) === id) env.tabs.deleteRow(tab, index);
  }
}

/** Reads raw rows, so a good with a damaged cell can still be found and checked. */
function checkCanDelete(env: ShopEnv, goodId: string): { index: number; row: Record<string, string> } {
  const goods = env.tabs.readRows('Goods');
  const index = goods.findIndex((row) => cell(row, 'good_id') === goodId);
  const row = goods[index];
  if (!row) throw new ShopError('NOT_FOUND', 'That good is no longer in the Sheet. Refresh and try again.');
  const name = cell(row, 'name') || 'This good';
  if (cell(row, 'status').toLowerCase() !== 'archived') refuse(`Archive ${name} first, then you can delete it.`);

  const nameOf = (id: string) => cell(goods.find((other) => cell(other, 'good_id') === id), 'name') || 'a box';
  const box = env.tabs.readRows('BoxContents').find((line) => cell(line, 'good_id') === goodId);
  if (box) refuse(`${name} is in ${nameOf(cell(box, 'box_id'))}. Take it out of the box first.`);

  const offeredOn = goods.find((other) => cell(other, 'addon_ids').split('|').some((id) => id.trim() === goodId));
  if (offeredOn) refuse(`${name} is an add-on on ${cell(offeredOn, 'name') || 'a good'}. Take it off that good’s Add-on options first.`);

  const today = shopToday(env, readSettings(env));
  const drop = readDrops(env, 'goods.delete').find(
    (item) => dropState(item, today) !== 'closed' && item.goods.some((line) => line.goodId === goodId),
  );
  if (drop) refuse(`${name} is in the drop “${drop.name}”. Take it out of the drop first.`);

  const orders = new Map(env.tabs.readRows('Orders').map((order) => [cell(order, 'order_id'), order]));
  const open = env.tabs
    .readRows('OrderItems')
    .filter((line) => cell(line, 'good_id') === goodId)
    .map((line) => orders.get(cell(line, 'order_id')))
    .find((order) => order !== undefined && !FINISHED.includes(cell(order, 'status').toLowerCase()));
  if (open) refuse(`${name} is in order #${cell(open, 'order_number')}, which isn’t finished. Complete or cancel it first.`);
  return { index, row };
}

/** Moves the good's folder, photo and recipe Doc to the Drive trash; the baker can restore them for 30 days. */
function trashFiles(env: ShopEnv, row: Record<string, string>): void {
  const ids = new Set(['folder_id', 'photos_folder_id', 'image_file_id', 'recipe_doc_id'].map((column) => cell(row, column)));
  ids.delete('');
  for (const id of ids) {
    try {
      env.drive.trash(id);
    } catch {
      // BakeDesk can only trash files it made; anything added by hand stays where it is.
      logLine(env, 'warn', 'goods.delete', `A Drive file of ${cell(row, 'name')} (${id}) couldn’t be moved to the trash. Remove it in Drive if you don’t need it.`);
    }
  }
}

export function deleteGood(payload: unknown, env: ShopEnv): GoodsData {
  const { goodId } = parsePayload(goodsDeletePayload, payload);
  env.withLock(() => {
    const { index, row } = checkCanDelete(env, goodId);
    env.tabs.deleteRow('Goods', index);
    deleteRows(env, 'RecipeIngredients', 'good_id', goodId);
    deleteRows(env, 'BoxContents', 'box_id', goodId);
    trashFiles(env, row);
  });
  clearStorefrontCache(env);
  return goodsData(env, 'goods.delete');
}
