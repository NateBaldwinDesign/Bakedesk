import { describe, expect, it } from 'vitest';
import { formatCents } from '../../components/formatMoney';
import type { GoodRecord } from '../../logic/goodsContracts';
import {
  addDateRange,
  addOnPriceText,
  blankGood,
  filterGoods,
  goodRules,
  goodValues,
  matchCategory,
  moveItem,
  newGoodRecord,
  offeredOn,
  onStorefront,
  priceText,
  toGoodPayload,
  withSavedGood,
} from './goodForm';
import { filterPickerGoods, NO_PICKER_FILTER, pickerGoods } from './pickerFilter';

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1',
  name: 'Sourdough',
  categoryId: 'bread',
  status: 'Active',
  sellable: true,
  priceType: 'fixed',
  price: 1250,
  unitLabel: 'loaf',
  piecesPerUnit: null,
  minQty: 1,
  maxQty: null,
  qtyStep: null,
  availableDates: ['2026-12-24'],
  availableWeekdays: [5, 1],
  stockMode: 'none',
  stock: 4,
  description: 'Tangy',
  allergens: 'Wheat',
  internalNotes: '',
  instantInvoice: false,
  allowInspirationPhotos: false,
  featured: false,
  sort: 1,
  imageUrl: '',
  imageFileId: '',
  recipeDocId: '',
  recipeUrl: '',
  yieldQty: null,
  yieldUnit: '',
  tagIds: [],
  showIngredients: false,
  ...changes,
});

describe('newGoodRecord (D-215)', () => {
  it('shows a good added on this device at the end of the list, as the script will save it', () => {
    const values = { ...blankGood('box'), name: ' Holiday box ', price: 45 };
    const record = newGoodRecord('good_abc123defg', toGoodPayload(values, undefined), [good({ sort: 7 }), good({ sort: 3 })]);
    expect(record).toMatchObject({ goodId: 'good_abc123defg', kind: 'box', name: 'Holiday box', price: 4500, sort: 8, images: [] });
    expect(newGoodRecord('good_abc123defg', toGoodPayload(values, undefined), []).sort).toBe(1);
  });
});

describe('withSavedGood (D-134)', () => {
  it('round-trips options without overwriting dormant lists on an unrelated edit', () => {
    expect(toGoodPayload(goodValues(good()), 'g1').options).toBeUndefined();
    const values = goodValues(good({ options: ['Round', 'Square'] }));
    expect(toGoodPayload(values, 'g1').options).toEqual(['Round', 'Square']);
    expect(withSavedGood(good(), toGoodPayload(values, 'g1')).options).toEqual(['Round', 'Square']);
    values.options = [];
    expect(toGoodPayload(values, 'g1').options).toEqual([]);
    expect(goodRules.options(['Round', 'round'])).toContain('different name');
  });

  it('keeps customer notes off for new and older goods, and carries edits through saving', () => {
    expect(blankGood().allowCustomerNotes).toBe(false);
    expect(goodValues(good()).allowCustomerNotes).toBe(false);
    const values = goodValues(good({ allowCustomerNotes: true }));
    expect(values.allowCustomerNotes).toBe(true);
    const saved = toGoodPayload(values, 'g1');
    expect(saved.allowCustomerNotes).toBe(true);
    expect(withSavedGood(good(), saved).allowCustomerNotes).toBe(true);
    expect(withSavedGood(good({ allowCustomerNotes: true }), { ...saved, allowCustomerNotes: false }).allowCustomerNotes).toBe(false);
  });

  it('shows a saved good the way the shop script writes it', () => {
    const saved = withSavedGood(good({ featured: true, imageUrl: 'photo' }), {
      ...toGoodPayload(goodValues(good()), 'g1'),
      name: 'Rye',
      priceType: 'variable',
      price: 900,
      availableDates: ['2026-12-31', '2026-12-24', '2026-12-31'],
      availableWeekdays: [5, 1, 5],
      stockMode: 'none',
      stock: 3,
      featured: undefined,
    });
    expect(saved).toMatchObject({
      name: 'Rye',
      price: null,
      availableDates: ['2026-12-24', '2026-12-31'],
      availableWeekdays: [1, 5],
      stock: null,
      featured: true,
      imageUrl: 'photo',
    });
  });
});

describe('featured and reorder (P3-T07)', () => {
  it('sends Featured from the form', () => {
    expect(toGoodPayload(goodValues(good({ featured: true })), 'g1').featured).toBe(true);
    expect(toGoodPayload(blankGood(), undefined).featured).toBe(false);
  });

  it('sends tags and Show ingredients from the form (BK-07)', () => {
    const payload = toGoodPayload(goodValues(good({ tagIds: ['tag_a'], showIngredients: true })), 'g1');
    expect(payload).toMatchObject({ tagIds: ['tag_a'], showIngredients: true });
    expect(toGoodPayload(blankGood(), undefined)).toMatchObject({ tagIds: [], showIngredients: false });
  });

  it('lists only goods on the storefront, in their order', () => {
    const goods = [good({ goodId: 'a' }), good({ goodId: 'h', status: 'Hidden' }), good({ goodId: 'n', sellable: false }), good({ goodId: 'b' })];
    expect(onStorefront(goods).map((item) => item.goodId)).toEqual(['a', 'b']);
  });

  it('moves an item up or down, staying in the list', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('when it’s available (BK-05)', () => {
  it('starts on the choice that matches the saved lists', () => {
    expect(goodValues(good({ availableDates: [], availableWeekdays: [] })).availableWhen).toBe('any');
    expect(goodValues(good({ availableDates: [], availableWeekdays: [6] })).availableWhen).toBe('weekdays');
    expect(goodValues(good({ availableDates: ['2026-12-24'], availableWeekdays: [] })).availableWhen).toBe('dates');
  });

  it('turns an old good with both lists into the dates that fall on its weekdays, so nothing changes', () => {
    // 2026-12-24 is a Thursday, 2026-12-25 a Friday.
    const values = goodValues(good({ availableDates: ['2026-12-24', '2026-12-25'], availableWeekdays: [5] }));
    expect(values.availableWhen).toBe('dates');
    expect(values.availableDates).toEqual(['2026-12-25']);
    expect(toGoodPayload(values, 'g1')).toMatchObject({ availableDates: ['2026-12-25'], availableWeekdays: [] });
  });

  it('sends only the list the choice uses', () => {
    const values = { ...blankGood(), availableDates: ['2026-12-24'], availableWeekdays: ['5'] };
    expect(toGoodPayload({ ...values, availableWhen: 'any' }, undefined)).toMatchObject({ availableDates: [], availableWeekdays: [] });
    expect(toGoodPayload({ ...values, availableWhen: 'weekdays' }, undefined)).toMatchObject({ availableDates: [], availableWeekdays: [5] });
    expect(toGoodPayload({ ...values, availableWhen: 'dates' }, undefined)).toMatchObject({ availableDates: ['2026-12-24'], availableWeekdays: [] });
  });

  it('asks for at least one day or date when the choice needs it', () => {
    const values = blankGood();
    expect(goodRules.availableWeekdays([], { ...values, availableWhen: 'weekdays' })).toBe('Pick at least one day of the week.');
    expect(goodRules.availableWeekdays([], values)).toBeNull();
    expect(goodRules.availableDates([], { ...values, availableWhen: 'dates' })).toBe('Add at least one date.');
    expect(goodRules.availableDates([], values)).toBeNull();
  });

  it('adds every day in a range, across months, without repeats', () => {
    expect(addDateRange(['2026-12-01', '2026-12-30'], '2026-12-29', '2027-01-02')).toEqual({
      dates: ['2026-12-01', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'],
      tooMany: false,
    });
    expect(addDateRange([], '2026-12-24', '2026-12-24').dates).toEqual(['2026-12-24']);
    expect(addDateRange([], '2026-12-26', '2026-12-24').dates).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  });

  it('refuses a range that would go past 60 dates, keeping the list as it was', () => {
    expect(addDateRange(['2026-11-01'], '2026-12-01', '2027-01-29')).toEqual({ dates: ['2026-11-01'], tooMany: true });
    expect(addDateRange([], '2026-12-01', '2027-01-29').dates).toHaveLength(60);
  });
});

describe('goodForm', () => {
  it('round-trips a good through the form in cents, dropping what the settings turn off', () => {
    const values = goodValues(good({ availableDates: [] }));
    expect(values.price).toBe(12.5);
    expect(toGoodPayload(values, 'g1')).toMatchObject({
      goodId: 'g1',
      price: 1250,
      minQty: 1,
      maxQty: null,
          availableWeekdays: [1, 5],
      // No limit, so the leftover stock number isn't sent.
      stock: null,
    });
    expect(toGoodPayload({ ...values, priceType: 'variable' }, 'g1').price).toBeNull();
    expect(toGoodPayload(blankGood(), undefined)).not.toHaveProperty('goodId');
  });

  it('checks the same rules as the shop script', () => {
    const values = { ...blankGood(), minQty: 5 as const, maxQty: 2 as const, stockMode: 'total' as const };
    expect(goodRules.name('  ')).toBe('Add a name.');
    expect(goodRules.price('', values)).toMatch(/Add a price/);
    expect(goodRules.price('', { ...values, priceType: 'none' })).toBeNull();
    expect(goodRules.maxQty(2, values)).toMatch(/can’t be less/);
    expect(goodRules.stock('', values)).toMatch(/how many/);
  });

  it('says the price in plain words', () => {
    expect(priceText(good(), formatCents)).toBe('$12.50 per loaf');
    expect(priceText(good({ priceType: 'variable' }), formatCents)).toBe('Price set per order');
    expect(priceText(good({ price: null }), formatCents)).toBe('No price yet');
  });

  it('filters by words, category, status and for sale', () => {
    const goods = [good(), good({ goodId: 'g2', name: 'Frosting', categoryId: '', sellable: false, status: 'Hidden', allergens: 'Milk' })];
    const all = { search: '', categoryId: '', status: 'all' as const, sellableOnly: false };
    expect(filterGoods(goods, { ...all, search: 'milk' }).map((g) => g.goodId)).toEqual(['g2']);
    expect(filterGoods(goods, { ...all, categoryId: 'bread' }).map((g) => g.goodId)).toEqual(['g1']);
    expect(filterGoods(goods, { ...all, status: 'Hidden' }).map((g) => g.goodId)).toEqual(['g2']);
    expect(filterGoods(goods, { ...all, sellableOnly: true }).map((g) => g.goodId)).toEqual(['g1']);
  });

  it('turns goods into picker rows that search the description and allergens', () => {
    const rows = pickerGoods([good(), good({ goodId: 'g2', name: 'Box', kind: 'box', tagIds: ['gf'] })], ['g2'], formatCents);
    expect(rows.map((row) => [row.goodId, row.detail, row.isBox, row.added])).toEqual([
      ['g1', '$12.50 per loaf', false, false],
      ['g2', '$12.50 per loaf', true, true],
    ]);
    expect(filterPickerGoods(rows, { ...NO_PICKER_FILTER, search: 'tangy wheat' }).map((row) => row.goodId)).toEqual(['g1', 'g2']);
    expect(filterPickerGoods(rows, { ...NO_PICKER_FILTER, tagIds: ['gf'] }).map((row) => row.goodId)).toEqual(['g2']);
  });

  it('matches a good’s category by ID, or by a name typed into the Sheet, and drops one that’s gone', () => {
    const categories = [{ categoryId: 'cat-1', name: 'Breads' }];
    expect(matchCategory('cat-1', categories)).toBe('cat-1');
    expect(matchCategory(' breads ', categories)).toBe('cat-1');
    expect(matchCategory('cat-old', categories)).toBe('');
    expect(matchCategory('', categories)).toBe('');
  });
});

describe('add-ons in the good form (ADDON-01)', () => {
  it('sends a good’s add-on options in order, and none for an add-on', () => {
    const values = goodValues(good({ addOnIds: ['gift', 'card'] }));
    expect(toGoodPayload(values, 'g1').addOnIds).toEqual(['gift', 'card']);
    expect(toGoodPayload({ ...blankGood('addon'), addOnIds: ['gift'] }, undefined)).not.toHaveProperty('addOnIds');
    expect(withSavedGood(good(), toGoodPayload(values, 'g1')).addOnIds).toEqual(['gift', 'card']);
  });

  it('asks an add-on for a price, allowing $0', () => {
    expect(goodRules.price('', blankGood('addon'))).toBe('Add a price for this add-on. Use 0 if it’s free.');
    expect(goodRules.price(0, blankGood('addon'))).toBeNull();
    expect(addOnPriceText(0, formatCents)).toBe('Free');
    expect(addOnPriceText(250, formatCents)).toBe('$2.50');
  });

  it('finds the goods and boxes that offer an add-on', () => {
    const goods = [good({ goodId: 'a', addOnIds: ['gift'] }), good({ goodId: 'b' }), good({ goodId: 'c', kind: 'box', addOnIds: ['gift'] })];
    expect(offeredOn(goods, 'gift').map((g) => g.goodId)).toEqual(['a', 'c']);
  });
});
