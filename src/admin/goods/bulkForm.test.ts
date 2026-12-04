import { describe, expect, it } from 'vitest';
import { blankBulk, bulkProblem, toBulkChanges, type BulkFormValues } from './bulkForm';

const values = (changes: Partial<BulkFormValues>): BulkFormValues => ({ ...blankBulk(), ...changes });

describe('toBulkChanges (GOODS-BULK-01)', () => {
  it('sends nothing while every field is left as is', () => {
    expect(toBulkChanges(blankBulk())).toEqual({});
  });

  it('sends only the fields that were set', () => {
    expect(
      toBulkChanges(
        values({ categoryId: '', featured: 'on', sellable: 'off', status: 'Hidden', qtyStep: 2, showIngredients: 'on' }),
      ),
    ).toEqual({ categoryId: '', featured: true, sellable: false, status: 'Hidden', qtyStep: 2, showIngredients: true });
  });

  it('sends tags to add and remove, or a whole new list', () => {
    expect(toBulkChanges(values({ tagMode: 'addRemove', addTagIds: ['gf'], removeTagIds: ['nuts'] }))).toEqual({
      tags: { mode: 'addRemove', add: ['gf'], remove: ['nuts'] },
    });
    expect(toBulkChanges(values({ tagMode: 'replace', replaceTagIds: [] }))).toEqual({ tags: { mode: 'replace', tagIds: [] } });
  });

  it('sends the price in cents, and the unit only when typed', () => {
    expect(toBulkChanges(values({ priceType: 'fixed', price: 3.5 }))).toEqual({ price: { priceType: 'fixed', price: 350 } });
    expect(toBulkChanges(values({ priceType: 'variable', price: 3, unitLabel: ' each ' }))).toEqual({
      price: { priceType: 'variable', price: null, unitLabel: 'each' },
    });
  });

  it('sends the stock limit, “Offer it on” and allergens', () => {
    expect(
      toBulkChanges(
        values({ stockMode: 'total', stock: 12, availableWhen: 'weekdays', availableWeekdays: ['5', '1'], changeAllergens: true, allergens: ' Eggs ' }),
      ),
    ).toEqual({
      stock: { stockMode: 'total', stock: 12 },
      offerOn: { when: 'weekdays', weekdays: [1, 5] },
      allergens: 'Eggs',
    });
    expect(toBulkChanges(values({ availableWhen: 'dates', availableDates: ['2026-12-24'] }))).toEqual({
      offerOn: { when: 'dates', dates: ['2026-12-24'] },
    });
    expect(toBulkChanges(values({ stockMode: 'none', stock: 4, availableWhen: 'any' }))).toEqual({
      stock: { stockMode: 'none', stock: null },
      offerOn: { when: 'any' },
    });
  });
});

describe('bulkProblem (GOODS-BULK-01)', () => {
  it('names the first thing to fix, or nothing', () => {
    expect(bulkProblem(values({ featured: 'on' }))).toBeNull();
    expect(bulkProblem(values({ priceType: 'fixed' }))).toEqual({ field: 'price', message: 'Add a price, or choose “Set per order”.' });
    expect(bulkProblem(values({ stockMode: 'per_date' }))).toEqual({ field: 'stock', message: 'Add how many you can make.' });
    expect(bulkProblem(values({ availableWhen: 'weekdays' }))).toMatchObject({ field: 'availableWeekdays' });
    expect(bulkProblem(values({ availableWhen: 'dates' }))).toMatchObject({ field: 'availableDates' });
    expect(bulkProblem(values({ minQty: 6, maxQty: 2 }))).toEqual({
      field: 'maxQty',
      message: 'The largest order can’t be less than the smallest.',
    });
  });
});
