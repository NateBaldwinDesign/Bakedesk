import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsDataSchema, goodsSaveDataSchema, type GoodsSaveInput } from '../../src/logic/goodsContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);
const saved = (reply: ApiResponse) => goodsSaveDataSchema.parse((reply as { data: unknown }).data);

const cookie: GoodsSaveInput = {
  name: ' Chocolate Chip Cookies ',
  description: 'Chewy, with sea salt.',
  priceType: 'fixed',
  price: 1800,
  unitLabel: 'dozen',
  minQty: 1,
  maxQty: 10,
  availableWeekdays: [5, 1, 5],
  availableDates: ['2026-12-24', '2026-12-20'],
};

describe('goods.list (P3-T01)', () => {
  it('reads goods typed by hand, with blanks meaning the usual thing, in storefront order', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'b', name: 'Banana Bread', price: '$12', sort: '2', featured: 'yes', available_weekdays: 'sat, Sun' },
      { good_id: 'a', name: 'Apple Pie', price_type: 'variable', sort: '1', status: 'hidden', sellable: 'no' },
      { good_id: 'x', name: 'Broken', instant_invoice: 'maybe' },
      { good_id: '', name: 'No ID yet' },
    ]);
    const data = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
    expect(data.goods.map((good) => good.name)).toEqual(['Apple Pie', 'Banana Bread']);
    expect(data.goods[0]).toMatchObject({ status: 'Hidden', sellable: false, priceType: 'variable', price: null, featured: false });
    expect(data.goods[1]).toMatchObject({ status: 'Active', sellable: true, price: 1200, featured: true, availableWeekdays: [6, 0] });
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/instant_invoice/);
  });
});

describe('goods.save (P3-T01)', () => {
  it('adds a good at the end and writes Sheet-friendly cells', async () => {
    const { env, call } = await signedInShop();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    env.tabs.appendRows('Goods', [{ good_id: 'old', name: 'Scones', sort: '4' }]);
    const data = saved(call('goods.save', { good: cookie }));
    expect(data.goodId).toMatch(/^good_[a-z0-9]{10}$/);
    expect(data.goods.map((good) => good.name)).toEqual(['Scones', 'Chocolate Chip Cookies']);
    expect(env.tabs.readRows('Goods')[1]).toMatchObject({
      good_id: data.goodId,
      name: 'Chocolate Chip Cookies',
      status: 'Active',
      sellable: 'TRUE',
      price_type: 'fixed',
      price: '18.00',
      available_weekdays: 'Mon, Fri',
      available_dates: '2026-12-20, 2026-12-24',
      stock_mode: 'none',
      sort: '5',
      created_at: '2026-11-30T12:00:00.000Z',
    });
    expect(env.tabs.readRows('Goods')[1]!.options_json ?? '').toBe('');
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('changes a good without touching its photo, recipe or sort, and clears the price when it is set per order', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'cake', name: 'Cake', price: '40', image_url: 'https://example.com/cake.jpg', recipe_doc_id: 'doc1', sort: '3', featured: 'TRUE' },
    ]);
    const data = saved(call('goods.save', { good: { goodId: 'cake', name: 'Layer Cake', priceType: 'variable', price: 4000, status: 'Hidden' } }));
    expect(data.goods[0]).toMatchObject({ name: 'Layer Cake', priceType: 'variable', price: null, status: 'Hidden', featured: true, sort: 3 });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ image_url: 'https://example.com/cake.jpg', recipe_doc_id: 'doc1', price: '' });
  });

  it('leaves options saved before they were removed in the Sheet, and ignores them (D-093)', async () => {
    const { env, call } = await signedInShop();
    const oldOptions = JSON.stringify([{ name: 'Size', required: true, choices: [{ label: 'Large', priceChange: 500 }] }]);
    env.tabs.appendRows('Goods', [{ good_id: 'pie', name: 'Pie', price: '20', options_json: oldOptions }]);
    const data = saved(call('goods.save', { good: { goodId: 'pie', name: 'Apple Pie', price: 2000, options: [{ name: 'X' }] } }));
    expect(data.goods[0]).not.toHaveProperty('options');
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ name: 'Apple Pie', options_json: oldOptions });
  });

  it('refuses what the shop can’t use, in plain words', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'pie', name: 'Pie', price: '20' }]);
    const save = (good: Partial<GoodsSaveInput>) => errorText(call('goods.save', { good: { name: 'Tart', price: 500, ...good } }));
    expect(save({ name: ' ' })).toMatch(/BAD_REQUEST.*Add a name/);
    expect(save({ name: 'PIE' })).toMatch(/already a good called Pie/);
    expect(save({ goodId: 'gone' })).toMatch(/NOT_FOUND/);
    expect(save({ categoryId: 'cat_missing' })).toMatch(/category is no longer/);
    expect(save({ price: null })).toMatch(/Add a price/);
    expect(save({ price: -1 })).toMatch(/BAD_REQUEST/);
    expect(save({ minQty: 5, maxQty: 2 })).toMatch(/smallest order/);
    expect(save({ stockMode: 'total' })).toMatch(/how many you can make/);
    expect(save({ availableDates: ['2026-02-30'] })).toMatch(/not a real date/);
    expect(env.tabs.readRows('Goods')).toHaveLength(1);
  });

  it('blocks Sheet formulas', async () => {
    const { env, call } = await signedInShop();
    call('goods.save', { good: { name: '=HYPERLINK("x")', priceType: 'none', description: '+1 dozen' } });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ name: `'=HYPERLINK("x")`, description: `'+1 dozen` });
  });
});

describe('goods.reorder and goods.setFeatured (P3-T07)', () => {
  const rows: Record<string, string>[] = [
    { good_id: 'a', name: 'Apple Pie', sort: '1' },
    { good_id: 'h', name: 'Hidden Tart', sort: '2', status: 'Hidden' },
    { good_id: 'b', name: 'Banana Bread', sort: '3' },
    { good_id: 'f', name: 'Frosting', sort: '4', sellable: 'no' },
    { good_id: 'c', name: 'Carrot Cake', sort: '5' },
  ];

  it('puts the storefront goods in the new order and keeps the rest after them', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', rows);
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const data = goodsDataSchema.parse((call('goods.reorder', { goodIds: ['c', 'a', 'b'] }) as { data: unknown }).data);
    expect(data.goods.map((good) => good.goodId)).toEqual(['c', 'a', 'b', 'h', 'f']);
    expect(env.tabs.readRows('Goods').map((row) => [row.good_id, row.sort])).toEqual([
      ['a', '2'],
      ['h', '4'],
      ['b', '3'],
      ['f', '5'],
      ['c', '1'],
    ]);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('refuses a list that no longer matches the storefront goods', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', rows);
    expect(errorText(call('goods.reorder', { goodIds: ['a', 'b'] }))).toBe(
      'CONFLICT: Your goods have changed since you opened this screen. Refresh and try again.',
    );
    expect(errorText(call('goods.reorder', { goodIds: ['a', 'b', 'h'] }))).toMatch(/^CONFLICT/);
    expect(errorText(call('goods.reorder', { goodIds: ['a', 'a', 'b'] }))).toMatch(/^BAD_REQUEST/);
    expect(env.tabs.readRows('Goods').map((row) => row.sort)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('features and unfeatures a good', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', rows);
    const data = goodsDataSchema.parse((call('goods.setFeatured', { goodId: 'b', featured: true }) as { data: unknown }).data);
    expect(data.goods.find((good) => good.goodId === 'b')?.featured).toBe(true);
    expect(env.tabs.readRows('Goods')[2]?.featured).toBe('TRUE');
    call('goods.setFeatured', { goodId: 'b', featured: false });
    expect(env.tabs.readRows('Goods')[2]?.featured).toBe('FALSE');
    expect(errorText(call('goods.setFeatured', { goodId: 'zzz', featured: true }))).toMatch(/^NOT_FOUND/);
  });

  it('saves Featured from the editor and leaves it alone when left out', async () => {
    const { env, call } = await signedInShop();
    const data = saved(call('goods.save', { good: { ...cookie, featured: true } }));
    expect(env.tabs.readRows('Goods')[0]?.featured).toBe('TRUE');
    call('goods.save', { good: { ...cookie, goodId: data.goodId } });
    expect(env.tabs.readRows('Goods')[0]?.featured).toBe('TRUE');
  });
});

describe('tags and ingredients on goods (BK-07)', () => {
  it('reads tags typed by hand and lists only tags that are turned on', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Tags', [
      { tag_id: 'tag_gf', name: 'Gluten free', sort: '1', active: 'TRUE' },
      { tag_id: 'tag_old', name: 'Old', sort: '2', active: 'FALSE' },
    ]);
    env.tabs.appendRows('Goods', [{ good_id: 'a', name: 'Apple Pie', tag_ids: 'tag_gf, tag_old | tag_gf', show_ingredients: 'yes' }]);
    const data = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
    expect(data.tags).toEqual([{ tagId: 'tag_gf', name: 'Gluten free' }]);
    expect(data.goods[0]).toMatchObject({ tagIds: ['tag_gf', 'tag_old'], showIngredients: true });
  });

  it('saves known tags, drops unknown ones, and saves Show ingredients', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Tags', [
      { tag_id: 'tag_gf', name: 'Gluten free', sort: '1', active: 'TRUE' },
      { tag_id: 'tag_old', name: 'Old', sort: '2', active: 'FALSE' },
    ]);
    const data = saved(call('goods.save', { good: { ...cookie, tagIds: ['tag_gf', 'tag_nope', 'tag_old'], showIngredients: true } }));
    expect(data.goods[0]).toMatchObject({ tagIds: ['tag_gf', 'tag_old'], showIngredients: true });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ tag_ids: 'tag_gf | tag_old', show_ingredients: 'TRUE' });
  });
});
