import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsBulkUpdateDataSchema, goodsDataSchema, goodsSaveDataSchema, type GoodsSaveInput } from '../../src/logic/goodsContracts';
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
  it('keeps customer notes off unless the good explicitly allows them', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'old', name: 'Existing good' },
      { good_id: 'on', name: 'Notes allowed', allow_customer_notes: 'TRUE' },
      { good_id: 'off', name: 'Notes off', allow_customer_notes: 'FALSE' },
      { good_id: 'bad', name: 'Invalid setting', allow_customer_notes: 'maybe' },
    ]);
    const reply = call('goods.list');
    expect(reply).toMatchObject({ ok: true, data: { goods: [
      expect.objectContaining({ goodId: 'old', allowCustomerNotes: false }),
      expect.objectContaining({ goodId: 'on', allowCustomerNotes: true }),
      expect.objectContaining({ goodId: 'off', allowCustomerNotes: false }),
    ] } });
    expect(env.tabs.readRows('Log').some((row) => row.message?.includes('allow_customer_notes'))).toBe(true);
  });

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
  it('saves one options list, exposes it publicly and keeps it when an older editor omits it', async () => {
    const { env, call } = await signedInShop();
    const result = saved(call('goods.save', { good: { name: 'Focaccia', price: 1200, options: [' Round ', 'Square'] } }));
    expect(result.goods[0]).toMatchObject({ options: ['Round', 'Square'], price: 1200 });
    expect(env.tabs.readRows('Goods')[0]?.options_json).toBe('{"choices":["Round","Square"]}');
    saved(call('goods.save', { good: { goodId: result.goodId, name: 'Focaccia', price: 1200 } }));
    expect(env.tabs.readRows('Goods')[0]?.options_json).toBe('{"choices":["Round","Square"]}');
    expect(call('storefront.get')).toMatchObject({ ok: true, data: { goods: [expect.objectContaining({ options: ['Round', 'Square'] })] } });
    expect(errorText(call('goods.save', { good: { name: 'Other', price: 100, options: ['Round', 'round'] } }))).toMatch(/BAD_REQUEST/);
    saved(call('goods.save', { good: { goodId: result.goodId, name: 'Focaccia', price: 1200, options: [] } }));
    expect(env.tabs.readRows('Goods')[0]?.options_json).toBe('{"choices":[]}');
    expect(errorText(call('goods.save', { good: { name: 'Box', kind: 'box', price: 100, options: ['Round'] } }))).toMatch(/BAD_REQUEST/);
    expect(errorText(call('goods.save', { good: { name: 'Gift', kind: 'addon', price: 100, options: ['Round'] } }))).toMatch(/BAD_REQUEST/);
  });

  it('logs malformed options rather than silently accepting a damaged list', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'bad-options', name: 'Damaged', price: '3', options_json: '{"choices":["Same","same"]}' }]);
    const reply = call('goods.list');
    expect(reply).toMatchObject({ ok: true, data: { goods: [] } });
    expect(env.tabs.readRows('Log').some((row) => row.message?.includes('options_json'))).toBe(true);
  });

  it('defaults new goods to no customer notes and saves the switch independently for each good', async () => {
    const { env, call } = await signedInShop();
    const first = saved(call('goods.save', { good: { name: 'Cookies', price: 300 } }));
    const second = saved(call('goods.save', { good: { name: 'Cake', price: 4000, allowCustomerNotes: true } }));
    expect(env.tabs.readRows('Goods').map((row) => row.allow_customer_notes)).toEqual(['FALSE', 'TRUE']);
    expect(second.goods.find((good) => good.goodId === first.goodId)).toMatchObject({ allowCustomerNotes: false });
    expect(second.goods.find((good) => good.goodId === second.goodId)).toMatchObject({ allowCustomerNotes: true });
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    saved(call('goods.save', { good: { goodId: second.goodId, name: 'Cake', price: 4000, allowCustomerNotes: false } }));
    expect(env.tabs.readRows('Goods').map((row) => row.allow_customer_notes)).toEqual(['FALSE', 'FALSE']);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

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

  it('adds a good under the ID the admin made, and a resend changes that same good (D-215)', async () => {
    const { env, call } = await signedInShop();
    const first = saved(call('goods.save', { good: { ...cookie, goodId: 'good_abc123defg', isNew: true } }));
    expect(first.goodId).toBe('good_abc123defg');
    const again = saved(call('goods.save', { good: { ...cookie, name: 'Cookies', goodId: 'good_abc123defg', isNew: true } }));
    expect(again.goods.map((good) => [good.goodId, good.name])).toEqual([['good_abc123defg', 'Cookies']]);
    expect(env.tabs.readRows('Goods')).toHaveLength(1);
  });

  it('refuses a made-up ID that isn’t the right shape, and never adds back a good without isNew', async () => {
    const { env, call } = await signedInShop();
    expect(errorText(call('goods.save', { good: { ...cookie, goodId: 'Robert);--', isNew: true } }))).toMatch(/^BAD_REQUEST/);
    expect(errorText(call('goods.save', { good: { ...cookie, goodId: 'good_abc123defg' } }))).toMatch(/^NOT_FOUND/);
    expect(env.tabs.readRows('Goods')).toHaveLength(0);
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
    const data = saved(call('goods.save', { good: { goodId: 'pie', name: 'Apple Pie', price: 2000 } }));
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

describe('goods.bulkUpdate (GOODS-BULK-01)', () => {
  const bulk = (reply: ApiResponse) => goodsBulkUpdateDataSchema.parse((reply as { data: unknown }).data);

  async function shopWithGoods() {
    const shop = await signedInShop();
    shop.env.tabs.appendRows('Categories', [{ category_id: 'cat_cookies', name: 'Cookies', sort: '1', active: 'TRUE' }]);
    shop.env.tabs.appendRows('Tags', [
      { tag_id: 'tag_gf', name: 'Gluten free', sort: '1', active: 'TRUE' },
      { tag_id: 'tag_vegan', name: 'Vegan', sort: '2', active: 'TRUE' },
    ]);
    shop.env.tabs.appendRows('Goods', [
      { good_id: 'a', name: 'Oat Cookies', sort: '1', tag_ids: 'tag_vegan', min_qty: '1', max_qty: '24', unit_label: 'dozen', description: 'Hand typed' },
      { good_id: 'b', name: 'Sugar Cookies', sort: '2', min_qty: '1', max_qty: '4', available_weekdays: 'Fri' },
      { good_id: 'c', name: 'Scones', sort: '3' },
    ]);
    return shop;
  }

  it('changes only the chosen columns on every selected good', async () => {
    const { env, call } = await shopWithGoods();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const data = bulk(
      call('goods.bulkUpdate', {
        goodIds: ['a', 'b'],
        changes: {
          categoryId: 'cat_cookies',
          featured: true,
          status: 'Hidden',
          sellable: false,
          tags: { mode: 'addRemove', add: ['tag_gf'] },
          price: { priceType: 'fixed', price: 300 },
          stock: { stockMode: 'per_date', stock: 6 },
          offerOn: { when: 'any' },
          allergens: '=Eggs',
          showIngredients: true,
        },
      }),
    );
    expect(data.changed).toEqual(['a', 'b']);
    expect(data.skipped).toEqual([]);
    const [a, b, c] = env.tabs.readRows('Goods');
    expect(a).toMatchObject({
      category_id: 'cat_cookies',
      featured: 'TRUE',
      status: 'Hidden',
      sellable: 'FALSE',
      tag_ids: 'tag_vegan | tag_gf',
      price_type: 'fixed',
      price: '3.00',
      unit_label: 'dozen',
      stock_mode: 'per_date',
      stock: '6',
      allergens: "'=Eggs",
      show_ingredients: 'TRUE',
      description: 'Hand typed',
      max_qty: '24',
      updated_at: '2026-11-30T12:00:00.000Z',
    });
    expect(b).toMatchObject({ tag_ids: 'tag_gf', available_weekdays: '', available_dates: '' });
    expect(c).toMatchObject({ name: 'Scones', featured: '', category_id: '' });
    expect(env.store.get(STOREFRONT_CACHE_KEY)).toBeUndefined();
    expect(data.goods.find((good) => good.goodId === 'a')).toMatchObject({ featured: true, price: 300 });
  });

  it('replaces tags, drops unknown ones, and sets one quantity at a time', async () => {
    const { env, call } = await shopWithGoods();
    call('goods.bulkUpdate', { goodIds: ['a', 'c'], changes: { tags: { mode: 'replace', tagIds: ['tag_gf', 'tag_nope'] }, qtyStep: 2 } });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ tag_ids: 'tag_gf', qty_step: '2', min_qty: '1', max_qty: '24' });
    expect(env.tabs.readRows('Goods')[2]).toMatchObject({ tag_ids: 'tag_gf', qty_step: '2' });
  });

  it('skips goods that can’t take the change or are gone, and changes the rest', async () => {
    const { env, call } = await shopWithGoods();
    const data = bulk(call('goods.bulkUpdate', { goodIds: ['a', 'b', 'zzz', 'a'], changes: { minQty: 6 } }));
    expect(data.changed).toEqual(['a']);
    expect(data.skipped).toEqual([
      { goodId: 'b', name: 'Sugar Cookies', reason: 'Its smallest order (6) would be more than its largest order (4).' },
      { goodId: 'zzz', name: '', reason: 'This good is no longer in the Sheet.' },
    ]);
    expect(env.tabs.readRows('Goods').map((row) => row.min_qty)).toEqual(['6', '1', '']);
  });

  it('refuses a bad request, a missing category, and callers who aren’t signed in', async () => {
    const { call } = await shopWithGoods();
    expect(errorText(call('goods.bulkUpdate', { goodIds: [], changes: { featured: true } }))).toMatch(/^BAD_REQUEST: .*Select at least one good/);
    expect(errorText(call('goods.bulkUpdate', { goodIds: ['a'], changes: {} }))).toMatch(/^BAD_REQUEST: .*Choose something to change/);
    expect(errorText(call('goods.bulkUpdate', { goodIds: ['a'], changes: { offerOn: { when: 'dates', dates: ['2026-02-31'] } } }))).toMatch(
      /^BAD_REQUEST: 2026-02-31 is not a real date/,
    );
    expect(errorText(call('goods.bulkUpdate', { goodIds: ['a'], changes: { categoryId: 'cat_missing' } }))).toMatch(
      /^BAD_REQUEST: That category is no longer/,
    );
    const { handleRequest } = await import('./Main');
    const { env } = await shopWithGoods();
    const anonymous = handleRequest(JSON.stringify({ action: 'goods.bulkUpdate', payload: { goodIds: ['a'], changes: { featured: true } } }), env);
    expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    expect(env.tabs.readRows('Goods')[0]?.featured ?? '').toBe('');
  });
});

describe('goods in a drop (BOX-03)', () => {
  // The test clock reads 2026-11-30.
  async function shopWithDrop(ended = false) {
    const shop = await signedInShop();
    shop.env.tabs.appendRows('Goods', [
      { good_id: 'a', name: 'Oat Cookies', price: '3', sort: '1', status: 'Hidden', sellable: 'FALSE' },
      { good_id: 'b', name: 'Scones', price: '4', sort: '2' },
    ]);
    const drop = {
      dropId: '',
      name: 'Holiday drop',
      message: '',
      pickupDate: '2026-12-10',
      opensOn: '2026-12-01',
      closesOn: '2026-12-08',
      goods: [{ goodId: 'a', minQty: null, maxQty: null, qty: null }],
      ended: false,
    };
    const reply = shop.call('drops.save', drop);
    if (!reply.ok) throw new Error(reply.error.message);
    if (ended) {
      const dropId = shop.env.tabs.readRows('Drops')[0]?.drop_id ?? '';
      shop.call('drops.save', { ...drop, dropId, ended: true });
    }
    const good = goodsDataSchema.parse((shop.call('goods.list') as { data: unknown }).data).goods.find((item) => item.goodId === 'a');
    if (!good) throw new Error('missing good');
    return { ...shop, good };
  }

  it('keeps the drop in charge of status, For sale and Offer it on until the drop is over', async () => {
    const { env, call, good } = await shopWithDrop();
    const base = { ...good, price: good.price ?? 300 };
    expect(errorText(call('goods.save', { good: { ...base, status: 'Active' } }))).toMatch(/CONFLICT: .*Holiday drop/);
    expect(errorText(call('goods.save', { good: { ...base, sellable: true } }))).toMatch(/CONFLICT/);
    expect(errorText(call('goods.save', { good: { ...base, availableWeekdays: [5] } }))).toMatch(/CONFLICT/);
    expect(errorText(call('goods.save', { good: { ...base, description: 'Now with oats' } }))).toBe('');
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ status: 'Hidden', sellable: 'FALSE', description: 'Now with oats' });
  });

  it('frees them once the drop is over', async () => {
    const { call, good } = await shopWithDrop(true);
    expect(errorText(call('goods.save', { good: { ...good, price: good.price ?? 300, status: 'Active', sellable: true } }))).toBe('');
  });

  it('skips them in a bulk edit of those settings, but not of others', async () => {
    const { env, call } = await shopWithDrop();
    const bulk = (changes: object) => goodsBulkUpdateDataSchema.parse((call('goods.bulkUpdate', { goodIds: ['a', 'b'], changes }) as { data: unknown }).data);
    const data = bulk({ status: 'Active' });
    expect(data.changed).toEqual(['b']);
    expect(data.skipped).toEqual([{ goodId: 'a', name: 'Oat Cookies', reason: expect.stringMatching(/Holiday drop/) }]);
    expect(bulk({ featured: true }).changed).toEqual(['a', 'b']);
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ status: 'Hidden', featured: 'TRUE' });
  });
});

describe('add-ons (ADDON-01)', () => {
  const giftBox: GoodsSaveInput = { kind: 'addon', name: 'Gift box', priceType: 'fixed', price: 200, featured: true, sellable: true, minQty: 2 };

  it('saves an add-on that is never for sale on its own or featured', async () => {
    const { env, call } = await signedInShop();
    const data = saved(call('goods.save', { good: giftBox }));
    const addOn = data.goods.find((good) => good.goodId === data.goodId);
    expect(addOn).toMatchObject({ kind: 'addon', sellable: false, featured: false, price: 200, minQty: null, addOnIds: [] });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ kind: 'addon', sellable: 'FALSE', featured: 'FALSE' });
  });

  it('allows a free add-on but refuses one without a price', async () => {
    const { call } = await signedInShop();
    expect(saved(call('goods.save', { good: { ...giftBox, price: 0 } })).goods[0]?.price).toBe(0);
    expect(errorText(call('goods.save', { good: { ...giftBox, name: 'Card', price: null } }))).toMatch(/Add a price for this add-on/);
  });

  it('saves an Always included add-on as a free gift at $0, and never on an ordinary good (ADDON-02)', async () => {
    const { env, call } = await signedInShop();
    const data = saved(call('goods.save', { good: { ...giftBox, name: 'Ornament', price: null, alwaysIncluded: true } }));
    expect(data.goods.find((good) => good.goodId === data.goodId)).toMatchObject({ alwaysIncluded: true, price: 0 });
    expect(env.tabs.readRows('Goods')[0]).toMatchObject({ addon_included: 'TRUE', price: '0.00' });
    const plain = saved(call('goods.save', { good: { ...cookie, alwaysIncluded: true } }));
    expect(plain.goods.find((good) => good.goodId === plain.goodId)?.alwaysIncluded).toBeUndefined();
  });

  it('reads an add-on typed in the Sheet as never for sale or featured', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2', sellable: 'TRUE', featured: 'TRUE', addon_ids: 'x' }]);
    const data = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
    expect(data.goods[0]).toMatchObject({ kind: 'addon', sellable: false, featured: false, addOnIds: [] });
  });

  it('saves a good’s add-on options in order, drops unknown ones and leaves them alone when left out', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2' },
      { good_id: 'card', name: 'Card', kind: 'addon', price: '1' },
      { good_id: 'loaf', name: 'Loaf', price: '8' },
    ]);
    const data = saved(call('goods.save', { good: { ...cookie, addOnIds: ['card', 'loaf', 'gone', 'gift'] } }));
    expect(data.goods.find((good) => good.goodId === data.goodId)?.addOnIds).toEqual(['card', 'gift']);
    call('goods.save', { good: { ...cookie, goodId: data.goodId, name: 'Cookies' } });
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === data.goodId)?.addon_ids).toBe('card | gift');
  });

  it('refuses add-ons on an add-on, featuring one, and skips add-ons in a bulk edit', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2' },
      { good_id: 'card', name: 'Card', kind: 'addon', price: '1' },
    ]);
    expect(errorText(call('goods.save', { good: { ...giftBox, goodId: 'gift', addOnIds: ['card'] } }))).toMatch(/can’t offer other add-ons/);
    expect(errorText(call('goods.setFeatured', { goodId: 'gift', featured: true }))).toMatch(/can’t be featured/);
    const bulk = goodsBulkUpdateDataSchema.parse((call('goods.bulkUpdate', { goodIds: ['gift'], changes: { status: 'Hidden' } }) as { data: unknown }).data);
    expect(bulk.skipped[0]?.reason).toMatch(/Add-ons can’t be changed in a bulk edit/);
    expect(env.tabs.readRows('Goods')[0]?.status ?? '').toBe('');
  });
});
