import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import { bakeItemText, bakeListCsv, boxContentsText, csvText, itemText, openOrdersCsv, orderDetails, presetRange } from './printCenter';
import { bakeList, openOrdersReport } from './reports';

describe('presetRange', () => {
  // 2026-12-16 is a Wednesday.
  const today = '2026-12-16';
  it('turns each preset into dates', () => {
    expect(presetRange('today', today)).toEqual({ from: today, to: today });
    expect(presetRange('tomorrow', today)).toEqual({ from: '2026-12-17', to: '2026-12-17' });
    expect(presetRange('this_week', today)).toEqual({ from: today, to: '2026-12-20' });
    expect(presetRange('next_7', today)).toEqual({ from: today, to: '2026-12-22' });
    expect(presetRange('next_30', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2027-01-29' });
  });

  it('ends this week today when today is Sunday', () => {
    expect(presetRange('this_week', '2026-12-20')).toEqual({ from: '2026-12-20', to: '2026-12-20' });
  });
});

const orderA = seed.orders.find((order) => order.orderId === 'A');
const firstLine = orderA?.lines[0];
if (!orderA || !firstLine) throw new Error('seed');

describe('itemText and orderDetails', () => {
  it('reads a line as quantity × name, variant', () => {
    expect(itemText({ qty: 2, goodName: 'Sourdough Loaf', variant: 'Flavor: Plain' })).toBe('2 × Sourdough Loaf, Flavor: Plain');
    expect(itemText({ qty: 1, goodName: 'Cake', variant: '  ' })).toBe('1 × Cake');
    expect(itemText({ qty: 3, goodName: 'Gift box', variant: '', addOnFor: 1 })).toBe('+ 3 × Gift box');
  });

  it('lists answers, notes and the address, with internal notes only when asked', () => {
    const order = {
      ...orderA,
      answers: [{ label: 'Heard via', value: 'Instagram' }],
      customerNotes: 'Ring twice',
      internalNotes: 'Regular',
      address: '12 Oak St',
    };
    expect(orderDetails(order, false)).toEqual(['Heard via: Instagram', 'Note: Ring twice', 'Address: 12 Oak St']);
    expect(orderDetails(order, true)).toEqual(['Heard via: Instagram', 'Note: Ring twice', 'Internal: Regular', 'Address: 12 Oak St']);
    expect(orderDetails({ ...order, answers: [], customerNotes: '', address: '' }, false)).toEqual([]);
  });
});

describe('csvText', () => {
  it('quotes commas, quotes and line breaks, and stops formulas', () => {
    expect(csvText([['a', 'b,c'], ['say "hi"', 'two\nlines'], ['=SUM(A1)', '-5', '@x', '+1']])).toBe(
      'a,"b,c"\r\n"say ""hi""","two\nlines"\r\n\'=SUM(A1),\'-5,\'@x,\'+1\r\n',
    );
  });
});

describe('openOrdersCsv (Section 9.5)', () => {
  const report = openOrdersReport(
    seed.orders.map((order) => ({ ...order, answers: [] })),
    { from: '2026-12-19', to: '2026-12-20' },
  );

  it('has one row per order with the chosen columns', () => {
    const rows = openOrdersCsv(report, { contact: true, balance: true, internalNotes: false });
    expect(rows[0]).toEqual(['Due date', 'Due time', 'Order', 'Customer', 'Phone', 'Items', 'Details', 'Fulfillment', 'Status', 'Balance due']);
    expect(rows.slice(1).map((row) => [row[3], row.at(-1)])).toEqual([
      ['Maya Lopez', '0.00'],
      ['Jon Reyes', '0.00'],
      ['Priya Shah', '0.00'],
    ]);
    expect(rows[1]?.slice(5, 7)).toEqual(['2 × Chocolate Chip Cookies; 1 × Sourdough Loaf, Flavor: Plain', 'Note: No nuts']);
  });

  it('adds item notes in brackets', () => {
    const withNote = openOrdersReport(
      [{ ...orderA, answers: [], lines: [{ ...firstLine, itemNote: 'Extra crispy' }] }],
      { from: '2026-12-19', to: '2026-12-19' },
    );
    expect(openOrdersCsv(withNote, { contact: true, balance: true, internalNotes: false })[1]?.[5]).toBe(
      '2 × Chocolate Chip Cookies (Extra crispy)',
    );
  });

  it('leaves out phone and balance when they are off', () => {
    const rows = openOrdersCsv(report, { contact: false, balance: false, internalNotes: false });
    expect(rows[0]).not.toContain('Phone');
    expect(rows[0]).not.toContain('Balance due');
    expect(rows[1]).toHaveLength(rows[0]?.length ?? 0);
  });
});

describe('bakeListCsv (Section 9.5)', () => {
  const list = bakeList(seed.orders, seed.goods, seed.categories, { from: '2026-12-19', to: '2026-12-20' });
  const all = { splitByDay: true, orderCount: true, notes: true };

  it('names an item with its variant', () => {
    expect(bakeItemText({ name: 'Sourdough Loaf', variant: 'Flavor: Rosemary' })).toBe('Sourdough Loaf, Flavor: Rosemary');
    expect(bakeItemText({ name: 'Cake', variant: '' })).toBe('Cake');
  });

  it('lists each day, then the range total', () => {
    const rows = bakeListCsv(list, all);
    expect(rows[0]).toEqual(['Day', 'Item', 'Qty', 'Orders', 'Notes']);
    expect(rows.slice(1)).toEqual([
      ['2026-12-19', 'Chocolate Chip Cookies', '3', '2', ''],
      ['2026-12-19', 'Snickerdoodle Cookies', '1', '1', ''],
      ['2026-12-19', 'Sourdough Loaf, Flavor: Plain', '1', '1', ''],
      ['2026-12-20', 'Sourdough Loaf, Flavor: Rosemary', '6', '1', ''],
      ['Total', 'Chocolate Chip Cookies', '3', '2', ''],
      ['Total', 'Snickerdoodle Cookies', '1', '1', ''],
      ['Total', 'Sourdough Loaf, Flavor: Plain', '1', '1', ''],
      ['Total', 'Sourdough Loaf, Flavor: Rosemary', '6', '1', ''],
    ]);
  });

  it('gives only the total and the chosen columns when not split', () => {
    const rows = bakeListCsv(list, { splitByDay: false, orderCount: false, notes: true });
    expect(rows[0]).toEqual(['Day', 'Item', 'Qty', 'Notes']);
    expect(rows).toHaveLength(5);
    expect(rows.slice(1).every((row) => row[0] === 'Total')).toBe(true);
  });

  it('joins item notes', () => {
    const withNotes = { days: [], boxes: [], total: [{ ...list.total[0]!, notes: ['Extra crispy', 'No nuts'] }] };
    expect(bakeListCsv(withNotes, all)[1]?.at(-1)).toBe('Extra crispy; No nuts');
  });

  it('lists boxes to pack after the bake rows, with what goes in each', () => {
    const box = { name: 'Cookie Box', variant: '', qty: 2, orderCount: 1, notes: [], contents: [{ name: 'Tuxedo Cookies', qty: 3 }, { name: 'Grinch Cookies', qty: 2 }] };
    const withBox = { days: [{ date: '2026-12-19', rows: [], boxes: [box] }], total: [], boxes: [box] };
    expect(boxContentsText(box)).toBe('3 × Tuxedo Cookies, 2 × Grinch Cookies');
    expect(bakeListCsv(withBox, all).slice(1)).toEqual([
      ['2026-12-19', 'Pack Cookie Box (3 × Tuxedo Cookies, 2 × Grinch Cookies)', '2', '1', ''],
      ['Total', 'Pack Cookie Box (3 × Tuxedo Cookies, 2 × Grinch Cookies)', '2', '1', ''],
    ]);
  });
});
