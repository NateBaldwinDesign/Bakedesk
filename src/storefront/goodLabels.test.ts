import { describe, expect, it } from 'vitest';
import { amountLabel, offeredLabel, priceLabel, stockLabel } from './goodLabels';

describe('priceLabel', () => {
  it('shows a fixed price with its unit', () => {
    expect(priceLabel({ priceType: 'fixed', price: 1800, unitLabel: 'dozen' })).toBe('$18.00 / dozen');
    expect(priceLabel({ priceType: 'fixed', price: 500, unitLabel: ' ' })).toBe('$5.00');
  });
  it('says "Starting at" for a variable price', () => {
    expect(priceLabel({ priceType: 'variable', price: 3000, unitLabel: '' })).toBe('Starting at $30.00');
  });
  it('says "Ask the baker" with no price', () => {
    expect(priceLabel({ priceType: 'none', price: 1000, unitLabel: '' })).toBe('Ask the baker');
    expect(priceLabel({ priceType: 'variable', price: null, unitLabel: '' })).toBe('Ask the baker');
  });
});

const NO_RULES = { minQty: null, maxQty: null, qtyStep: null };

describe('stockLabel', () => {
  it.each([
    [null, null],
    [0, 'Sold out'],
    [1, 'Only 1 left'],
    [5, 'Only 5 left'],
    [6, null],
  ])('stock %s gives %s', (stockLeft, label) => {
    expect(stockLabel({ ...NO_RULES, stockLeft })).toBe(label);
  });
  it('says sold out when fewer are left than the smallest order allowed', () => {
    expect(stockLabel({ ...NO_RULES, stockLeft: 1, minQty: 6 })).toBe('Sold out');
    expect(stockLabel({ ...NO_RULES, stockLeft: 2, qtyStep: 3 })).toBe('Sold out');
    expect(stockLabel({ ...NO_RULES, stockLeft: 1, maxQty: 0 })).toBe('Sold out');
    expect(stockLabel({ ...NO_RULES, stockLeft: 3, qtyStep: 3 })).toBe('Only 3 left');
  });
});

describe('offeredLabel (BK-08)', () => {
  const day = (date: string) => `day ${date}`;
  const offered = (availableDates: string[], availableWeekdays: number[]) => offeredLabel({ availableDates, availableWeekdays }, '2026-12-01', day);

  it('says nothing when any open day works', () => {
    expect(offered([], [])).toBeNull();
  });
  it('names the weekdays', () => {
    expect(offered([], [5])).toBe('Every Friday');
    expect(offered([], [6, 0, 5])).toBe('Every Sunday, Friday and Saturday');
  });
  it('lists the dates still to come, in order, that also fall on its weekdays', () => {
    expect(offered(['2026-12-24', '2026-11-20', '2026-12-01'], [])).toBe('day 2026-12-01 and day 2026-12-24');
    // December 4 is a Friday, December 5 a Saturday.
    expect(offered(['2026-12-04', '2026-12-05'], [5])).toBe('day 2026-12-04');
    expect(offered(['2026-11-20'], [])).toBe('No dates coming up');
  });
});

describe('amountLabel (BK-08)', () => {
  it.each([
    [{ stockLeft: null, dailyStock: null }, null],
    [{ stockLeft: 0, dailyStock: null }, 'Sold out'],
    [{ stockLeft: 12, dailyStock: null }, '12 left'],
    [{ stockLeft: null, dailyStock: 6 }, 'Up to 6 a day'],
  ])('%o gives %s', (good, label) => {
    expect(amountLabel({ ...NO_RULES, ...good })).toBe(label);
  });
  it('says sold out when fewer are left than the smallest order allowed', () => {
    expect(amountLabel({ ...NO_RULES, stockLeft: 1, dailyStock: null, minQty: 6 })).toBe('Sold out');
  });
});
