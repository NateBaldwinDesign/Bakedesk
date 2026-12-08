import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import { bakeList, normalizeVariant, openOrdersReport } from './reports';

const range = { from: '2026-12-19', to: '2026-12-20' };

describe('openOrdersReport (Section 9.5)', () => {
  it('lists A, B and C by due date and time, with balances and a footer', () => {
    const report = openOrdersReport(seed.orders, range);
    expect(report.days.map((day) => [day.date, day.orders.map((o) => [o.orderId, o.balanceDue])])).toEqual([
      ['2026-12-19', [['A', 0], ['B', 0]]],
      ['2026-12-20', [['C', 0]]],
    ]);
    expect(report).toMatchObject({ orderCount: 3, balanceDue: 0 });
  });

  it('never mixes unpaid requests into production, even for an old client requesting them', () => {
    const report = openOrdersReport(seed.orders, { ...range, includeRequests: true });
    expect(report.days[1]?.orders.map((o) => o.orderId)).toEqual(['C']);
    expect(report).toMatchObject({ orderCount: 3, balanceDue: 0 });
  });

  it('rejects a Paid label without full positive payment, and preserves completed history outside production', () => {
    const base = seed.orders[0]!;
    const invalid = [
      { ...base, amountPaid: base.total! - 1 },
      { ...base, total: null },
      { ...base, total: 0 },
      { ...base, status: 'Complete' as const, amountPaid: 0 },
    ];
    expect(openOrdersReport(invalid, { ...range, includeComplete: true }).orderCount).toBe(0);
  });

  it('never includes canceled orders, and complete ones only when asked', () => {
    const wide = { from: '2026-12-18', to: '2026-12-20' };
    const ids = (filter: Parameters<typeof openOrdersReport>[1]) =>
      openOrdersReport(seed.orders, filter).days.flatMap((day) => day.orders.map((o) => o.orderId));
    expect(ids(wide)).toEqual(['A', 'B', 'C']);
    expect(ids({ ...wide, includeComplete: true })).toEqual(['F', 'A', 'B', 'C']);
  });

  it('sorts by time, then name, with untimed orders last in their day', () => {
    const base = seed.orders[0];
    if (!base) throw new Error('seed');
    const orders = [
      { ...base, orderId: 'late', dueTime: null, customerName: 'Al' },
      { ...base, orderId: 'zed', dueTime: '09:00', customerName: 'Zed' },
      { ...base, orderId: 'amy', dueTime: '09:00', customerName: 'amy' },
    ];
    expect(openOrdersReport(orders, range).days[0]?.orders.map((o) => o.orderId)).toEqual(['amy', 'zed', 'late']);
  });
});

describe('bakeList (Section 9.5)', () => {
  const row = (r: { name: string; variant: string; qty: number; pieces: number | null; orderCount: number }) =>
    [r.name, r.variant, r.qty, r.pieces, r.orderCount] as const;

  it('totals each item per day and for the range, in category then name order', () => {
    const list = bakeList(seed.orders, seed.goods, seed.categories, range);
    expect(list.days.map((day) => [day.date, day.rows.map(row)])).toEqual([
      ['2026-12-19', [
        ['Chocolate Chip Cookies', '', 3, 36, 2],
        ['Snickerdoodle Cookies', '', 1, 12, 1],
        ['Sourdough Loaf', 'Flavor: Plain', 1, null, 1],
      ]],
      ['2026-12-20', [['Sourdough Loaf', 'Flavor: Rosemary', 6, null, 1]]],
    ]);
    expect(list.total.map(row)).toEqual([
      ['Chocolate Chip Cookies', '', 3, 36, 2],
      ['Snickerdoodle Cookies', '', 1, 12, 1],
      ['Sourdough Loaf', 'Flavor: Plain', 1, null, 1],
      ['Sourdough Loaf', 'Flavor: Rosemary', 6, null, 1],
    ]);
    expect(list.total[0]?.unitLabel).toBe('dozen');
  });

  it('gives an add-on its own total row, at its good’s quantity (ADDON-01)', () => {
    const base = seed.orders[0];
    if (!base) throw new Error('seed');
    const orders = [
      { ...base, orderId: 'x', lines: [
        { goodId: 'choc', goodName: 'Chocolate Chip Cookies', variant: '', qty: 3, unitPrice: 1800, itemNote: '' },
        { goodId: 'gift', goodName: 'Gift box', variant: '', qty: 3, unitPrice: 200, itemNote: '', addOnFor: 1 },
      ] },
      { ...base, orderId: 'y', lines: [
        { goodId: 'sour', goodName: 'Sourdough Loaf', variant: '', qty: 1, unitPrice: 1000, itemNote: '' },
        { goodId: 'gift', goodName: 'Gift box', variant: '', qty: 1, unitPrice: 200, itemNote: '', addOnFor: 1 },
      ] },
    ];
    const gift = bakeList(orders, seed.goods, seed.categories, range).total.find((item) => item.name === 'Gift box');
    expect(gift).toMatchObject({ qty: 4, orderCount: 2 });
  });

  it('does not add unpaid requests even when an old client asks', () => {
    const snick = bakeList(seed.orders, seed.goods, seed.categories, { ...range, includeRequests: true }).total[1];
    expect(snick).toMatchObject({ name: 'Snickerdoodle Cookies', qty: 1, pieces: 12, orderCount: 1 });
  });

  it('groups variants and one-off lines ignoring case and extra spaces, joins notes, and drops zero totals', () => {
    const base = seed.orders[0];
    if (!base) throw new Error('seed');
    const orders = [
      { ...base, orderId: 'x', lines: [
        { goodId: 'sour', goodName: 'Sourdough Loaf', variant: 'Flavor: Rosemary', qty: 1, unitPrice: 1000, itemNote: 'Sliced' },
        { goodId: null, goodName: 'Birthday Cake', variant: '', qty: 1, unitPrice: 4000, itemNote: '' },
        { goodId: 'choc', goodName: 'Chocolate Chip Cookies', variant: '', qty: 0, unitPrice: 1800, itemNote: '' },
      ] },
      { ...base, orderId: 'y', lines: [
        { goodId: 'sour', goodName: 'Sourdough Loaf', variant: ' flavor:  rosemary ', qty: 2, unitPrice: 1000, itemNote: 'Sliced' },
        { goodId: null, goodName: 'birthday  cake', variant: '', qty: 1, unitPrice: 4000, itemNote: 'Blue' },
      ] },
    ];
    const total = bakeList(orders, seed.goods, seed.categories, range).total;
    expect(total.map((r) => [r.name, r.variant, r.qty, r.orderCount, r.notes])).toEqual([
      ['Sourdough Loaf', 'Flavor: Rosemary', 3, 2, ['Sliced']],
      ['Birthday Cake', '', 2, 2, ['Blue']],
    ]);
  });

  it('keeps a box as its own line and adds its goods, as single pieces, to their rows (BOX-01)', () => {
    const base = seed.orders[0];
    if (!base) throw new Error('seed');
    const goods = [...seed.goods, { ...seed.goods[0]!, goodId: 'box', name: 'Cookie Box', categoryId: '', unitLabel: 'box', piecesPerUnit: null }];
    const contents = [
      { boxId: 'box', lineNo: 1, goodId: 'choc', qty: 4 },
      { boxId: 'box', lineNo: 2, goodId: 'sour', qty: 1 },
    ];
    const orders = [
      { ...base, orderId: 'x', lines: [
        { goodId: 'box', goodName: 'Cookie Box', variant: '', qty: 2, unitPrice: 2400, itemNote: 'Gift wrap' },
        { goodId: 'choc', goodName: 'Chocolate Chip Cookies', variant: '', qty: 1, unitPrice: 1800, itemNote: '' },
      ] },
      { ...base, orderId: 'y', lines: [{ goodId: 'box', goodName: 'Cookie Box', variant: '', qty: 0, unitPrice: 2400, itemNote: '' }] },
    ];
    const total = bakeList(orders, goods, seed.categories, range, contents).total;
    expect(total.map((r) => [r.name, r.variant, r.qty, r.pieces, r.orderCount, r.notes])).toEqual([
      ['Chocolate Chip Cookies', '', 1, 20, 1, ['Includes 8 for boxes']],
      ['Sourdough Loaf', '', 2, null, 1, ['Includes 2 for boxes']],
      ['Cookie Box', '', 2, null, 1, ['Gift wrap']],
    ]);
  });

  it('normalizes variant text', () => {
    expect(normalizeVariant('  Flavor:   Chocolate ')).toBe('flavor: chocolate');
  });
});
