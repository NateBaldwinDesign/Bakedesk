/** Order money (plan Section 6, totals). Everything is integer cents; only the UI formats dollars. */
import { DELIVERY_FEE_NAME } from './delivery';
import type { Adjustment, DepositRule, Good } from './model';

/** The price of one unit, or null when the baker prices it by hand. */
export function unitPrice(good: Pick<Good, 'priceType' | 'price'>): number | null {
  return good.priceType === 'fixed' ? good.price : null;
}

/** `percent` of `amount` in cents, rounded half up. Works in hundredths of a percent to avoid float drift. */
export function percentOf(amount: number, percent: number): number {
  const hundredths = Math.round(percent * 100);
  return Math.floor((amount * hundredths + 5000) / 10000);
}

const adjustmentAmount = (adjustment: Adjustment, base: number) =>
  adjustment.mode === 'percent' ? percentOf(base, adjustment.amount) : Math.round(adjustment.amount);

export interface OrderTotals {
  subtotal: number;
  discount: number;
  fees: number;
  tax: number;
  total: number;
  depositRequired: number;
  /** Each adjustment as applied, for the invoice and `adjustments_json`. */
  applied: { name: string; kind: Adjustment['kind']; amount: number }[];
}

/**
 * Discounts come off the subtotal (never below zero), fees are added, and tax applies to the subtotal
 * minus discounts plus taxable fees. Returns null while any line still needs a price.
 */
export function orderTotals(
  lines: readonly { unitPrice: number | null; qty: number }[],
  adjustments: readonly Adjustment[],
  deposit: DepositRule,
): OrderTotals | null {
  let subtotal = 0;
  for (const line of lines) {
    if (line.unitPrice === null) return null;
    subtotal += line.unitPrice * line.qty;
  }
  const applied: OrderTotals['applied'] = [];
  const of = (kind: Adjustment['kind']) => adjustments.filter((adjustment) => adjustment.kind === kind);

  let discount = 0;
  for (const adjustment of of('discount')) {
    const amount = Math.min(adjustmentAmount(adjustment, subtotal), subtotal - discount);
    discount += amount;
    applied.push({ name: adjustment.name, kind: 'discount', amount });
  }
  const afterDiscount = subtotal - discount;

  let fees = 0;
  let taxableFees = 0;
  for (const adjustment of of('fee')) {
    const amount = adjustmentAmount(adjustment, afterDiscount);
    fees += amount;
    if (adjustment.taxable) taxableFees += amount;
    applied.push({ name: adjustment.name, kind: 'fee', amount });
  }

  let tax = 0;
  for (const adjustment of of('tax')) {
    const amount = adjustmentAmount(adjustment, afterDiscount + taxableFees);
    tax += amount;
    applied.push({ name: adjustment.name, kind: 'tax', amount });
  }

  const total = afterDiscount + fees + tax;
  return { subtotal, discount, fees, tax, total, depositRequired: depositFor(total, deposit), applied };
}

/** The delivery fee as an order line of its own, never taxed (DELIVERY-01). None when there's no fee. */
export const deliveryAdjustment = (fee: number | null): Adjustment[] =>
  fee === null || fee <= 0 ? [] : [{ name: DELIVERY_FEE_NAME, kind: 'fee', mode: 'flat', amount: fee, taxable: false }];

/** An order's taxes, fees and discounts without its delivery fee, which the editor shows in its own field. */
export function withoutDeliveryFee<T extends { name: string; kind: string; amount: number }>(applied: readonly T[], fee: number | null): T[] {
  const index = fee === null || fee <= 0 ? -1 : applied.findLastIndex((entry) => entry.kind === 'fee' && entry.name === DELIVERY_FEE_NAME && entry.amount === fee);
  return applied.filter((_, i) => i !== index);
}

export function depositFor(total: number, deposit: DepositRule): number {
  switch (deposit.mode) {
    case 'percent':
      return percentOf(total, deposit.value);
    case 'flat':
      return Math.min(Math.round(deposit.value), total);
    case 'none':
      return 0;
  }
}

export const balanceDue = (total: number | null, amountPaid: number): number | null =>
  total === null ? null : total - amountPaid;
