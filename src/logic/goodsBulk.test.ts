import { describe, expect, it } from 'vitest';
import { goodsBulkChangesSchema, type GoodRecord, type GoodsBulkChangesInput } from './goodsContracts';
import { applyBulkChanges, dropHoldReason } from './goodsBulk';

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
  maxQty: 6,
  qtyStep: null,
  availableDates: ['2026-12-24'],
  availableWeekdays: [],
  stockMode: 'total',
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
  tagIds: ['vegan', 'nuts'],
  showIngredients: false,
  ...changes,
});

const apply = (record: GoodRecord, changes: GoodsBulkChangesInput) => applyBulkChanges(record, goodsBulkChangesSchema.parse(changes));

describe('applyBulkChanges (GOODS-BULK-01)', () => {
  it('changes only what was chosen and keeps everything else', () => {
    const result = apply(good(), { categoryId: 'cookies', featured: true, status: 'Hidden', allergens: ' Eggs ' });
    expect(result).toEqual({
      ok: true,
      good: good({ categoryId: 'cookies', featured: true, status: 'Hidden', allergens: 'Eggs' }),
    });
  });

  it('adds and removes tags while keeping the good’s other tags in order', () => {
    expect(apply(good(), { tags: { mode: 'addRemove', add: ['gf', 'vegan'], remove: ['nuts'] } })).toMatchObject({
      good: { tagIds: ['vegan', 'gf'] },
    });
  });

  it('replaces every tag when asked, and can clear them', () => {
    expect(apply(good(), { tags: { mode: 'replace', tagIds: ['gf', 'gf'] } })).toMatchObject({ good: { tagIds: ['gf'] } });
    expect(apply(good(), { tags: { mode: 'replace', tagIds: [] } })).toMatchObject({ good: { tagIds: [] } });
  });

  it('skips a good that would end up with too many tags', () => {
    const full = good({ tagIds: Array.from({ length: 20 }, (_, index) => `t${index}`) });
    expect(apply(full, { tags: { mode: 'addRemove', add: ['new'] } })).toEqual({ ok: false, reason: 'It would have more than 20 tags.' });
  });

  it('changes min, max and step one at a time, and skips a good whose own max is below the new min', () => {
    expect(apply(good(), { qtyStep: 2 })).toMatchObject({ good: { minQty: 1, maxQty: 6, qtyStep: 2 } });
    expect(apply(good({ maxQty: null }), { minQty: 12 })).toMatchObject({ good: { minQty: 12 } });
    expect(apply(good(), { minQty: 12 })).toEqual({
      ok: false,
      reason: 'Its smallest order (12) would be more than its largest order (6).',
    });
    expect(apply(good({ minQty: 8 }), { maxQty: 3 })).toEqual({
      ok: false,
      reason: 'Its smallest order (8) would be more than its largest order (3).',
    });
  });

  it('sets the price, and keeps each good’s unit unless a new one is given', () => {
    expect(apply(good(), { price: { priceType: 'fixed', price: 300 } })).toMatchObject({ good: { price: 300, unitLabel: 'loaf' } });
    expect(apply(good(), { price: { priceType: 'fixed', price: 300, unitLabel: 'each' } })).toMatchObject({
      good: { price: 300, unitLabel: 'each' },
    });
    expect(apply(good(), { price: { priceType: 'variable', price: 300 } })).toMatchObject({ good: { priceType: 'variable', price: null } });
  });

  it('sets the stock limit, and clears the number when the limit is turned off', () => {
    expect(apply(good(), { stock: { stockMode: 'per_date', stock: 10 } })).toMatchObject({ good: { stockMode: 'per_date', stock: 10 } });
    expect(apply(good(), { stock: { stockMode: 'none', stock: 10 } })).toMatchObject({ good: { stockMode: 'none', stock: null } });
  });

  it('sets “Offer it on” and clears the other list', () => {
    expect(apply(good(), { offerOn: { when: 'any' } })).toMatchObject({ good: { availableDates: [], availableWeekdays: [] } });
    expect(apply(good(), { offerOn: { when: 'weekdays', weekdays: [5, 1, 5] } })).toMatchObject({
      good: { availableDates: [], availableWeekdays: [1, 5] },
    });
    expect(apply(good({ availableWeekdays: [2] }), { offerOn: { when: 'dates', dates: ['2026-12-31', '2026-12-20'] } })).toMatchObject({
      good: { availableDates: ['2026-12-20', '2026-12-31'], availableWeekdays: [] },
    });
  });

  it('skips a good held by a drop when the change touches status, For sale or Offer it on (BOX-03)', () => {
    const changes = goodsBulkChangesSchema.parse({ status: 'Active' });
    expect(applyBulkChanges(good(), changes, 'Holiday drop')).toEqual({ ok: false, reason: dropHoldReason('Holiday drop') });
    for (const other of [{ sellable: true }, { offerOn: { when: 'any' } }] as const) {
      expect(applyBulkChanges(good(), goodsBulkChangesSchema.parse(other), 'Holiday drop')).toMatchObject({ ok: false });
    }
    expect(applyBulkChanges(good(), goodsBulkChangesSchema.parse({ featured: true }), 'Holiday drop')).toMatchObject({ ok: true });
    expect(dropHoldReason('Holiday drop')).toContain('“Holiday drop”');
  });

  it('sets the switches', () => {
    expect(apply(good(), { sellable: false, allowInspirationPhotos: true, showIngredients: true })).toMatchObject({
      good: { sellable: false, allowInspirationPhotos: true, showIngredients: true },
    });
  });
});

describe('goodsBulkChangesSchema (GOODS-BULK-01)', () => {
  const problem = (changes: unknown) => goodsBulkChangesSchema.safeParse(changes).error?.issues[0]?.message;

  it('refuses an empty change and incomplete groups', () => {
    expect(problem({})).toBe('Choose something to change.');
    expect(problem({ price: { priceType: 'fixed' } })).toBe('Add a price, or choose "Price set per order".');
    expect(problem({ stock: { stockMode: 'total' } })).toBe('Add how many you can make, or turn off the stock limit.');
    expect(problem({ offerOn: { when: 'dates', dates: [] } })).toBe('Add at least one date.');
    expect(problem({ offerOn: { when: 'weekdays', weekdays: [] } })).toBe('Pick at least one day of the week.');
  });
});
