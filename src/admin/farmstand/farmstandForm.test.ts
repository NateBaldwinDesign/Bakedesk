import { describe, expect, it } from 'vitest';
import type { GoodRecord } from '../../logic/goodsContracts';
import { farmstandFormProblem, farmstandFormValues, farmstandSettings, moveRow } from './farmstandForm';

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1', name: 'Apple pie', categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 2600, unitLabel: 'pie',
  piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, availableDates: [], availableWeekdays: [], stockMode: 'none',
  stock: null, description: '', allergens: '', internalNotes: '', instantInvoice: false, allowInspirationPhotos: false, featured: false,
  sort: 1, imageUrl: '', imageFileId: '', recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '', tagIds: [], showIngredients: false, ...changes,
});

describe('farmstandFormValues', () => {
  it('reads the saved rows and drops goods that can no longer be on the farmstand', () => {
    const values = farmstandFormValues(
      {
        section_farmstand_on: 'FALSE',
        farmstand_close_time: '16:30',
        farmstand_location: 'End of the lane',
        farmstand_goods_json: JSON.stringify([
          { goodId: 'g1', status: 'available', qty: 6 },
          { goodId: 'g2', status: 'sold_out', qty: null },
          { goodId: 'gone', status: 'available', qty: null },
        ]),
      },
      [good(), good({ goodId: 'g2', priceType: 'variable', price: null })],
    );
    expect(values).toEqual({
      showOnStorefront: false,
      closeTime: '16:30',
      location: 'End of the lane',
      items: [{ goodId: 'g1', status: 'available', qty: '6' }],
    });
  });

  it('uses the usual defaults for a new shop', () => {
    expect(farmstandFormValues({}, [])).toEqual({ showOnStorefront: true, closeTime: '18:00', location: '', items: [] });
  });
});

describe('farmstandFormProblem', () => {
  const names = new Map([['g1', 'Apple pie']]);
  const values = (qty: string) => ({ showOnStorefront: true, closeTime: '18:00', location: '', items: [{ goodId: 'g1', status: 'available' as const, qty }] });

  it('accepts blank and whole counts', () => {
    expect(farmstandFormProblem(values(''), names)).toBeNull();
    expect(farmstandFormProblem(values('0'), names)).toBeNull();
    expect(farmstandFormProblem(values('999'), names)).toBeNull();
  });

  it('names the good with a count it cannot save', () => {
    for (const qty of ['1.5', '-1', '1000', 'six']) {
      expect(farmstandFormProblem(values(qty), names)).toMatch(/^How many Apple pie: use a whole number from 0 to 999/);
    }
  });
});

describe('farmstandSettings', () => {
  it('writes the Settings rows, with a blank count as no count', () => {
    expect(
      farmstandSettings({
        showOnStorefront: true,
        closeTime: '17:00',
        location: '  Red barn  ',
        items: [
          { goodId: 'g1', status: 'available', qty: '' },
          { goodId: 'g2', status: 'coming_soon', qty: ' 4 ' },
        ],
      }),
    ).toEqual({
      section_farmstand_on: 'TRUE',
      farmstand_close_time: '17:00',
      farmstand_location: 'Red barn',
      farmstand_goods_json: '[{"goodId":"g1","status":"available","qty":null},{"goodId":"g2","status":"coming_soon","qty":4}]',
    });
  });
});

describe('moveRow', () => {
  it('swaps with the neighbor and stays put at either end', () => {
    expect(moveRow(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveRow(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveRow(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveRow(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
});
