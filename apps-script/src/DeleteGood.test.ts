import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsDataSchema } from '../../src/logic/goodsContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);
const ids = (rows: Record<string, string>[], column: string) => rows.map((row) => row[column]);

async function shopWithArchived() {
  const shop = await signedInShop();
  const { env } = shop;
  const folder = env.drive.createFolder('Old cookie', null);
  const photo = env.drive.saveImage(folder, 'photo.jpg', '');
  const doc = env.drive.createDoc(folder, 'Old cookie recipe', '<p>Mix</p>');
  env.tabs.appendRows('Goods', [
    { good_id: 'choc', name: 'Chocolate chip', price: '3', sort: '1' },
    { good_id: 'old', name: 'Old cookie', price: '3', sort: '2', status: 'Archived', folder_id: folder, image_file_id: photo, recipe_doc_id: doc },
    { good_id: 'box', name: 'Cookie box', price: '24', sort: '3', kind: 'box', status: 'archived' },
  ]);
  env.tabs.appendRows('RecipeIngredients', [
    { good_id: 'old', line_no: '1', ingredient: 'Flour' },
    { good_id: 'choc', line_no: '1', ingredient: 'Butter' },
  ]);
  env.tabs.appendRows('BoxContents', [{ box_id: 'box', line_no: '1', good_id: 'choc', qty: '4' }]);
  return { ...shop, files: { folder, photo, doc } };
}

describe('goods.delete (GOODS-DELETE-01)', () => {
  it('deletes an archived good with its recipe lines, and moves its Drive files to the trash', async () => {
    const { env, call, files } = await shopWithArchived();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const reply = call('goods.delete', { goodId: 'old' });
    expect(errorText(reply)).toBe('');
    const data = goodsDataSchema.parse((reply as { data: unknown }).data);
    expect(data.goods.map((good) => good.goodId)).toEqual(['choc', 'box']);
    expect(ids(env.tabs.readRows('RecipeIngredients'), 'good_id')).toEqual(['choc']);
    for (const id of Object.values(files)) expect(env.files.get(id)?.trashed).toBe(true);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('deletes an archived box with its contents list, leaving the goods in it', async () => {
    const { env, call } = await shopWithArchived();
    expect(errorText(call('goods.delete', { goodId: 'box' }))).toBe('');
    expect(ids(env.tabs.readRows('Goods'), 'good_id')).toEqual(['choc', 'old']);
    expect(env.tabs.readRows('BoxContents')).toEqual([]);
  });

  it('still deletes when a Drive file can’t be trashed, and notes it in the Log', async () => {
    const { env, call, files } = await shopWithArchived();
    env.files.delete(files.photo);
    expect(errorText(call('goods.delete', { goodId: 'old' }))).toBe('');
    expect(ids(env.tabs.readRows('Goods'), 'good_id')).not.toContain('old');
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/couldn’t be moved to the trash/);
  });

  it('refuses a good that isn’t archived, or isn’t in the Sheet', async () => {
    const { call } = await shopWithArchived();
    expect(errorText(call('goods.delete', { goodId: 'choc' }))).toBe('BAD_REQUEST: Archive Chocolate chip first, then you can delete it.');
    expect(errorText(call('goods.delete', { goodId: 'gone' }))).toMatch(/^NOT_FOUND/);
    expect(errorText(call('goods.delete', { goodId: '' }))).toMatch(/^BAD_REQUEST/);
  });

  it('refuses an add-on still offered on a good (ADDON-01)', async () => {
    const { env, call } = await shopWithArchived();
    env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', price: '2', kind: 'addon', status: 'Archived' },
      { good_id: 'loaf', name: 'Loaf', price: '8', addon_ids: 'card | gift' },
    ]);
    expect(errorText(call('goods.delete', { goodId: 'gift' }))).toBe(
      'BAD_REQUEST: Gift box is an add-on on Loaf. Take it off that good’s Add-on options first.',
    );
  });

  it('refuses a good still in a box, a drop that isn’t over, or an order that isn’t finished', async () => {
    const { env, call } = await shopWithArchived();
    env.tabs.appendRows('BoxContents', [{ box_id: 'box', line_no: '2', good_id: 'old', qty: '2' }]);
    expect(errorText(call('goods.delete', { goodId: 'old' }))).toBe('BAD_REQUEST: Old cookie is in Cookie box. Take it out of the box first.');
    env.tabs.deleteRow('BoxContents', 1);

    const drop = { name: 'Holiday', pickup_date: '2026-12-20', opens_on: '2026-12-01', closes_on: '2026-12-15', goods_json: '[{"goodId":"old","minQty":null,"maxQty":null,"qty":null}]', ended: 'FALSE' };
    env.tabs.appendRows('Drops', [{ ...drop, drop_id: 'd1' }]);
    expect(errorText(call('goods.delete', { goodId: 'old' }))).toBe('BAD_REQUEST: Old cookie is in the drop “Holiday”. Take it out of the drop first.');
    env.tabs.updateCells('Drops', 0, { ended: 'TRUE' });

    env.tabs.appendRows('Orders', [{ order_id: 'o1', order_number: '1042', status: 'Confirmed' }]);
    env.tabs.appendRows('OrderItems', [{ order_id: 'o1', line_no: '1', good_id: 'old', good_name: 'Old cookie', order_status: 'Confirmed' }]);
    expect(errorText(call('goods.delete', { goodId: 'old' }))).toBe(
      'BAD_REQUEST: Old cookie is in order #1042, which isn’t finished. Complete or cancel it first.',
    );
    env.tabs.updateCells('Orders', 0, { status: 'Complete' });
    expect(errorText(call('goods.delete', { goodId: 'old' }))).toBe('');
    expect(env.tabs.readRows('OrderItems')[0]?.good_name).toBe('Old cookie');
  });

  it('is for the signed-in baker only', async () => {
    const { env } = await shopWithArchived();
    const { handleRequest } = await import('./Main');
    const anonymous = handleRequest(JSON.stringify({ action: 'goods.delete', payload: { goodId: 'old' } }), env);
    expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    expect(ids(env.tabs.readRows('Goods'), 'good_id')).toContain('old');
  });
});
