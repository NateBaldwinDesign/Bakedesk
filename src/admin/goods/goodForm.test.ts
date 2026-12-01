import { describe, expect, it } from 'vitest';
import { formatCents } from '../../components/formatMoney';
import type { GoodRecord } from '../../logic/goodsContracts';
import { blankGood, filterGoods, goodRules, goodValues, matchCategory, moveItem, onStorefront, priceText, toGoodPayload } from './goodForm';

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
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
  options: [{ name: 'Seeds', required: false, choices: [{ label: 'Sesame', priceChange: 75 }] }],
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
  ...changes,
});

describe('featured and reorder (P3-T07)', () => {
  it('sends Featured from the form', () => {
    expect(toGoodPayload(goodValues(good({ featured: true })), 'g1').featured).toBe(true);
    expect(toGoodPayload(blankGood(), undefined).featured).toBe(false);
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

describe('goodForm', () => {
  it('round-trips a good through the form in cents, dropping what the settings turn off', () => {
    const values = goodValues(good());
    expect(values.price).toBe(12.5);
    expect(values.options[0]?.choices[0]?.priceChange).toBe(0.75);
    expect(toGoodPayload(values, 'g1')).toMatchObject({
      goodId: 'g1',
      price: 1250,
      minQty: 1,
      maxQty: null,
      options: [{ name: 'Seeds', required: false, choices: [{ label: 'Sesame', priceChange: 75 }] }],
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
    const twoFlavors = { ...values, options: [{ key: 'a', name: 'Flavor', required: true, choices: [] }, { key: 'b', name: 'flavor ', required: true, choices: [] }] };
    expect(goodRules.options.name('Flavor', twoFlavors)).toBe('Two options have this name.');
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

  it('matches a good’s category by ID, or by a name typed into the Sheet, and drops one that’s gone', () => {
    const categories = [{ categoryId: 'cat-1', name: 'Breads' }];
    expect(matchCategory('cat-1', categories)).toBe('cat-1');
    expect(matchCategory(' breads ', categories)).toBe('cat-1');
    expect(matchCategory('cat-old', categories)).toBe('');
    expect(matchCategory('', categories)).toBe('');
  });
});
