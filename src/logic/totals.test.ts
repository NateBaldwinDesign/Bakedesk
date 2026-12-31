import { describe, expect, it } from 'vitest';
import { seed } from '../../tests/seed';
import type { Adjustment, Good } from './model';
import { balanceDue, deliveryAdjustment, orderTotals, percentOf, unitPrice, withoutDeliveryFee } from './totals';

const good = (id: string): Good => {
  const found = seed.goods.find((g) => g.goodId === id);
  if (!found) throw new Error(id);
  return found;
};
const adjustment = (over: Partial<Adjustment>): Adjustment => ({ name: 'x', kind: 'fee', mode: 'flat', amount: 0, taxable: false, ...over });

describe('unitPrice', () => {
  it('is the good’s own price', () => {
    expect(unitPrice(good('sour'))).toBe(900);
    expect(unitPrice(good('choc'))).toBe(1800);
  });

  it('has no price for goods the baker prices by hand', () => {
    expect(unitPrice({ ...good('choc'), priceType: 'variable' })).toBeNull();
    expect(unitPrice({ ...good('choc'), priceType: 'none' })).toBeNull();
  });
});

describe('percentOf', () => {
  it('rounds half up to the cent', () => {
    expect(percentOf(1000, 8.25)).toBe(83); // 82.5
    expect(percentOf(999, 50)).toBe(500); // 499.5
    expect(percentOf(1234, 0)).toBe(0);
  });
});

describe('orderTotals', () => {
  it('matches every order in the test shop (50 percent deposit, no tax or fees)', () => {
    for (const order of seed.orders) {
      const totals = orderTotals(order.lines, seed.adjustments, seed.deposit);
      expect(totals?.total, order.orderId).toBe(order.total);
    }
    expect(orderTotals(seed.orders[0]?.lines ?? [], [], seed.deposit)?.depositRequired).toBe(2250);
  });

  it('takes discounts off the subtotal, adds fees, and taxes the rest plus taxable fees', () => {
    const lines = [{ unitPrice: 1800, qty: 2 }, { unitPrice: 900, qty: 1 }]; // 4500
    const totals = orderTotals(
      lines,
      [
        adjustment({ name: '10% off', kind: 'discount', mode: 'percent', amount: 10 }), // 450
        adjustment({ name: 'Delivery', kind: 'fee', mode: 'flat', amount: 500, taxable: true }),
        adjustment({ name: 'Box', kind: 'fee', mode: 'flat', amount: 200 }),
        adjustment({ name: 'Sales tax', kind: 'tax', mode: 'percent', amount: 8.25 }), // (4500-450+500)=4550 → 375.375
      ],
      { mode: 'flat', value: 2000 },
    );
    expect(totals).toEqual({
      subtotal: 4500,
      discount: 450,
      fees: 700,
      tax: 375,
      total: 5125,
      depositRequired: 2000,
      applied: [
        { name: '10% off', kind: 'discount', amount: 450 },
        { name: 'Delivery', kind: 'fee', amount: 500 },
        { name: 'Box', kind: 'fee', amount: 200 },
        { name: 'Sales tax', kind: 'tax', amount: 375 },
      ],
    });
  });

  it('never discounts below zero, and caps a flat deposit at the total', () => {
    const totals = orderTotals([{ unitPrice: 500, qty: 1 }], [adjustment({ kind: 'discount', amount: 900 })], { mode: 'flat', value: 2000 });
    expect(totals).toMatchObject({ discount: 500, total: 0, depositRequired: 0 });
  });

  it('asks for no deposit when the deposit mode is none', () => {
    expect(orderTotals([{ unitPrice: 500, qty: 2 }], [], { mode: 'none', value: 0 })?.depositRequired).toBe(0);
  });

  it('leaves the total empty while any line still needs a price', () => {
    expect(orderTotals([{ unitPrice: 500, qty: 1 }, { unitPrice: null, qty: 1 }], [], seed.deposit)).toBeNull();
  });
});

describe('the delivery fee (DELIVERY-01)', () => {
  it('adds to the total without being taxed, and adds nothing when delivery is free', () => {
    const tax = adjustment({ name: 'Tax', kind: 'tax', mode: 'percent', amount: 10 });
    const totals = orderTotals([{ unitPrice: 1000, qty: 1 }], [tax, ...deliveryAdjustment(800)], { mode: 'none', value: 0 });
    expect(totals?.total).toBe(1900);
    expect(deliveryAdjustment(0)).toEqual([]);
    expect(deliveryAdjustment(null)).toEqual([]);
  });

  it('comes back out once, leaving a baker’s own fee with the same name', () => {
    const own = { name: 'Delivery', kind: 'fee', amount: 800 };
    const fee = { ...own };
    expect(withoutDeliveryFee([own, fee], 800)).toEqual([own]);
    expect(withoutDeliveryFee([own], null)).toEqual([own]);
  });
});

describe('balanceDue', () => {
  it('is the total minus what was paid, or empty when unpriced', () => {
    expect(balanceDue(4500, 2250)).toBe(2250);
    expect(balanceDue(null, 0)).toBeNull();
  });
});
