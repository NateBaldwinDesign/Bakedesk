import { describe, expect, it } from 'vitest';
import { orderChanges, type OrderSnapshot } from './orderChanges';

const before: OrderSnapshot = {
  dueDate: '2026-12-05',
  dueTime: '10:00',
  fulfillment: 'pickup',
  address: '',
  items: [
    { name: 'Sourdough', qty: 2 },
    { name: 'Rye', qty: 1 },
  ],
  total: 4000,
  deposit: 2000,
};

describe('orderChanges (OR-04)', () => {
  it('finds nothing when only things the customer never sees changed', () => {
    expect(orderChanges(before, { ...before, items: [...before.items] })).toEqual([]);
  });

  it('lists the date, time, pickup or delivery, address, total and deposit changes, old to new', () => {
    const after: OrderSnapshot = {
      ...before,
      dueDate: '2026-12-06',
      dueTime: '14:30',
      fulfillment: 'delivery',
      address: '12 Oak St',
      total: 5200,
      deposit: 2600,
    };
    expect(orderChanges(before, after)).toEqual([
      ['Date', 'Saturday, December 5 → Sunday, December 6'],
      ['Time', '10:00 AM → 2:30 PM'],
      ['Pickup or delivery', 'Pickup → Delivery'],
      ['Address', '12 Oak St'],
      ['Total', '$40.00 → $52.00'],
      ['Deposit', '$20.00 → $26.00'],
    ]);
  });

  it('lists items added, removed and with a new quantity', () => {
    const after: OrderSnapshot = {
      ...before,
      items: [
        { name: 'Sourdough', qty: 3 },
        { name: 'Bagel', qty: 6 },
      ],
    };
    expect(orderChanges(before, after)).toEqual([
      ['Changed', 'Sourdough: 2 → 3'],
      ['Added', '6 × Bagel'],
      ['Removed', '1 × Rye'],
    ]);
  });

  it('adds up lines with the same name, and reads blank times, missing totals and no deposit plainly', () => {
    const was: OrderSnapshot = { ...before, dueTime: '', total: null, deposit: null, items: [{ name: 'Rye', qty: 1 }, { name: 'Rye', qty: 1 }] };
    const now: OrderSnapshot = { ...before, dueTime: '12:00', total: 3000, deposit: 0, items: [{ name: 'Rye', qty: 2 }] };
    expect(orderChanges(was, now)).toEqual([
      ['Time', 'Any time → 12:00 PM'],
      ['Total', 'Not priced → $30.00'],
    ]);
  });

  it('leaves the address out once the order goes back to pickup', () => {
    const delivery = { ...before, fulfillment: 'delivery', address: '12 Oak St' };
    expect(orderChanges(delivery, { ...before, address: '' })).toEqual([['Pickup or delivery', 'Delivery → Pickup']]);
  });
});
