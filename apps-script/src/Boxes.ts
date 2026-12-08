/** `goods.saveBox`: what is in a box, a good made of other goods at set quantities (BOX-01). */
import { goodsSaveBoxPayload, type GoodsSaveData } from '../../src/logic/goodsContracts';
import { ShopError, type ShopEnv } from './Env';
import { goodsData, readGoods } from './Goods';
import { clearStorefrontCache } from './Settings';
import { appendRows, parsePayload } from './Table';

function refuse(message: string): never {
  throw new ShopError('BAD_REQUEST', message);
}

/** Replaces the box's BoxContents rows; other boxes' rows are left alone. */
export function saveBox(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, contents } = parsePayload(goodsSaveBoxPayload, payload);
  env.withLock(() => {
    const goods = readGoods(env, 'goods.saveBox').rows;
    const box = goods.find((good) => good.goodId === goodId);
    if (!box) throw new ShopError('NOT_FOUND', 'That box is no longer in the Sheet. Refresh and try again.');
    if (box.kind !== 'box') refuse('Only a box can hold other goods.');
    const seen = new Set<string>();
    for (const line of contents) {
      const good = goods.find((candidate) => candidate.goodId === line.goodId);
      if (!good) refuse('A good in this box is no longer in the Sheet. Refresh and try again.');
      if (good.kind === 'box') refuse(`A box can’t hold another box (${good.name}).`);
      if (good.kind === 'addon') refuse(`${good.name} is an add-on. Offer it under Add-on options instead.`);
      if (good.status === 'Archived') refuse(`${good.name} is archived. Take it out of the box, or unarchive it first.`);
      if (seen.has(good.goodId)) refuse(`${good.name} is in the box twice. Change its number instead.`);
      seen.add(good.goodId);
    }
    const rows = env.tabs.readRows('BoxContents');
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      if ((rows[index]?.box_id ?? '').trim() === goodId) env.tabs.deleteRow('BoxContents', index);
    }
    appendRows(
      env,
      'BoxContents',
      contents.map((line, index) => ({ box_id: goodId, line_no: index + 1, good_id: line.goodId, qty: line.qty })),
    );
  });
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.saveBox'), goodId };
}
