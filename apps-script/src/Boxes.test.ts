import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsDataSchema, goodsSaveDataSchema } from '../../src/logic/goodsContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);
const saved = (reply: ApiResponse) => goodsSaveDataSchema.parse((reply as { data: unknown }).data);

async function shopWithCookies() {
  const shop = await signedInShop();
  shop.env.tabs.appendRows('Goods', [
    { good_id: 'choc', name: 'Chocolate chip', price: '3', sort: '1' },
    { good_id: 'snick', name: 'Snickerdoodle', price: '3', sort: '2' },
    { good_id: 'old', name: 'Old cookie', price: '3', sort: '3', status: 'Archived' },
    { good_id: 'box', name: 'Cookie box', price: '24', sort: '4', kind: 'box' },
    { good_id: 'box2', name: 'Party box', price: '40', sort: '5', kind: 'Box' },
  ]);
  return shop;
}

describe('boxes (BOX-01)', () => {
  it('reads the kind, blank meaning a good, and every box’s contents in line order', async () => {
    const { env, call } = await shopWithCookies();
    env.tabs.appendRows('BoxContents', [
      { box_id: 'box', line_no: '2', good_id: 'snick', qty: '4' },
      { box_id: 'box', line_no: '1', good_id: 'choc', qty: '4' },
      { box_id: 'box', line_no: '3', good_id: 'choc', qty: 'lots' },
    ]);
    const data = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
    expect(data.goods.map((good) => good.kind)).toEqual(['good', 'good', 'good', 'box', 'box']);
    expect(data.boxContents).toEqual([
      { boxId: 'box', lineNo: 1, goodId: 'choc', qty: 4 },
      { boxId: 'box', lineNo: 2, goodId: 'snick', qty: 4 },
    ]);
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/qty/);
  });

  it('adds a box, and keeps a good from becoming a box later', async () => {
    const { env, call } = await shopWithCookies();
    const data = saved(call('goods.save', { good: { name: 'Holiday box', kind: 'box', price: 3000 } }));
    expect(data.goods.find((good) => good.goodId === data.goodId)?.kind).toBe('box');
    saved(call('goods.save', { good: { goodId: 'choc', name: 'Chocolate chip', kind: 'box', price: 300 } }));
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'choc')?.kind ?? '').toBe('');
  });

  it('replaces what is in a box and clears the storefront copy', async () => {
    const { env, call } = await shopWithCookies();
    env.tabs.appendRows('BoxContents', [
      { box_id: 'box', line_no: '1', good_id: 'choc', qty: '6' },
      { box_id: 'box2', line_no: '1', good_id: 'choc', qty: '10' },
    ]);
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const data = saved(
      call('goods.saveBox', { goodId: 'box', contents: [{ goodId: 'snick', qty: 4 }, { goodId: 'choc', qty: 2 }] }),
    );
    expect(data.goodId).toBe('box');
    expect(data.boxContents.filter((line) => line.boxId === 'box')).toEqual([
      { boxId: 'box', lineNo: 1, goodId: 'snick', qty: 4 },
      { boxId: 'box', lineNo: 2, goodId: 'choc', qty: 2 },
    ]);
    expect(data.boxContents.filter((line) => line.boxId === 'box2')).toEqual([{ boxId: 'box2', lineNo: 1, goodId: 'choc', qty: 10 }]);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('refuses contents the shop can’t use, in plain words', async () => {
    const { call } = await shopWithCookies();
    const refused = (goodId: string, contents: { goodId: string; qty: number }[]) => errorText(call('goods.saveBox', { goodId, contents }));
    expect(refused('nope', [])).toBe('NOT_FOUND: That box is no longer in the Sheet. Refresh and try again.');
    expect(refused('choc', [])).toBe('BAD_REQUEST: Only a box can hold other goods.');
    expect(refused('box', [{ goodId: 'gone', qty: 1 }])).toBe('BAD_REQUEST: A good in this box is no longer in the Sheet. Refresh and try again.');
    expect(refused('box', [{ goodId: 'box2', qty: 1 }])).toBe('BAD_REQUEST: A box can’t hold another box (Party box).');
    expect(refused('box', [{ goodId: 'old', qty: 1 }])).toBe('BAD_REQUEST: Old cookie is archived. Take it out of the box, or unarchive it first.');
    expect(refused('box', [{ goodId: 'choc', qty: 1 }, { goodId: 'choc', qty: 2 }])).toBe(
      'BAD_REQUEST: Chocolate chip is in the box twice. Change its number instead.',
    );
    expect(refused('box', [{ goodId: 'choc', qty: 0 }])).toMatch(/^BAD_REQUEST: .*at least 1/);
  });

  it('refuses an add-on in a box (ADDON-01)', async () => {
    const { env, call } = await shopWithCookies();
    env.tabs.appendRows('Goods', [{ good_id: 'gift', name: 'Gift box', price: '2', kind: 'addon' }]);
    expect(errorText(call('goods.saveBox', { goodId: 'box', contents: [{ goodId: 'gift', qty: 1 }] }))).toBe(
      'BAD_REQUEST: Gift box is an add-on. Offer it under Add-on options instead.',
    );
  });

  it('keeps recipes for goods: a box gets its ingredients from its goods', async () => {
    const { call } = await shopWithCookies();
    expect(errorText(call('goods.saveIngredients', { goodId: 'box', ingredients: [{ ingredient: 'Flour' }] }))).toBe(
      'BAD_REQUEST: A box gets its ingredients from the goods in it.',
    );
  });

  it('is for the signed-in baker only', async () => {
    const { env } = await shopWithCookies();
    const { handleRequest } = await import('./Main');
    const anonymous = handleRequest(JSON.stringify({ action: 'goods.saveBox', payload: { goodId: 'box', contents: [] } }), env);
    expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
  });
});
