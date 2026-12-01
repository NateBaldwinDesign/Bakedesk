import { describe, expect, it } from 'vitest';
import { priceLabel, stockLabel } from './goodLabels';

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

describe('stockLabel', () => {
  it.each([
    [null, null],
    [0, 'Sold out'],
    [1, 'Only 1 left'],
    [5, 'Only 5 left'],
    [6, null],
  ])('stock %s gives %s', (stockLeft, label) => {
    expect(stockLabel({ stockLeft })).toBe(label);
  });
});
