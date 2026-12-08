import { describe, expect, it } from 'vitest';
import { itemSummary } from './orderContracts';
import { addOnLineNumbers, groupOrderLines, isAddOnLine, offeredAddOns } from './addOns';

const addOn = (goodId: string, status: 'Active' | 'Hidden' | 'Archived' = 'Active') => ({ goodId, kind: 'addon' as const, status });

describe('offeredAddOns', () => {
  const goods = [addOn('gift'), addOn('card'), addOn('ribbon', 'Hidden'), addOn('old', 'Archived'), { goodId: 'loaf', kind: 'good' as const, status: 'Active' as const }];

  it('keeps the good’s order and leaves out paused, archived, missing and non-add-on rows', () => {
    const offered = offeredAddOns({ addOnIds: ['card', 'ribbon', 'missing', 'loaf', 'old', 'gift'] }, goods);
    expect(offered.map((good) => good.goodId)).toEqual(['card', 'gift']);
  });

  it('offers nothing when the good has no add-ons', () => {
    expect(offeredAddOns({ addOnIds: [] }, goods)).toEqual([]);
  });
});

describe('groupOrderLines', () => {
  const line = (goodName: string, addOnFor: number | null = null) => ({ goodName, addOnFor });

  it('puts each add-on line under its good, in order', () => {
    const groups = groupOrderLines([line('Cookie box'), line('Gift box', 1), line('Card', 1), line('Loaf')]);
    expect(groups.map((group) => [group.line.goodName, group.addOns.map((item) => item.goodName)])).toEqual([
      ['Cookie box', ['Gift box', 'Card']],
      ['Loaf', []],
    ]);
  });

  it('reads line numbers when lines carry them', () => {
    const groups = groupOrderLines([
      { goodName: 'Loaf', lineNo: 3, addOnFor: null },
      { goodName: 'Gift box', lineNo: 4, addOnFor: 3 },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.addOns.map((item) => item.goodName)).toEqual(['Gift box']);
  });

  it('shows an add-on whose good is gone as its own line, so nothing is hidden', () => {
    const groups = groupOrderLines([line('Gift box', 9), line('Loaf')]);
    expect(groups.map((group) => group.line.goodName)).toEqual(['Gift box', 'Loaf']);
  });
});

describe('addOnLineNumbers', () => {
  it('numbers lines from 1 and points each add-on at its good’s line', () => {
    expect(addOnLineNumbers([{ addOnOf: null }, { addOnOf: 0 }, { addOnOf: 0 }, { addOnOf: null }, { addOnOf: 3 }])).toEqual([null, 1, 1, null, 4]);
  });
});

describe('isAddOnLine', () => {
  it('is true only for lines tied to a good', () => {
    expect(isAddOnLine({ addOnFor: 2 })).toBe(true);
    expect(isAddOnLine({ addOnFor: null })).toBe(false);
    expect(isAddOnLine({})).toBe(false);
  });
});

describe('itemSummary with add-ons', () => {
  it('counts only goods, not their add-ons', () => {
    expect(itemSummary([{ qty: 2, goodName: 'Cookie box' }, { qty: 2, goodName: 'Gift box', addOnFor: 1 }])).toBe('2 × Cookie box');
  });
});
