import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import { csvText, itemText, openOrdersCsv, orderDetails, presetRange } from './printCenter';
import { openOrdersReport } from './reports';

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
      ['Maya Lopez', '22.50'],
      ['Jon Reyes', '36.00'],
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
