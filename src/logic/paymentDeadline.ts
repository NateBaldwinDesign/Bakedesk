import { addDays } from './availability';

export const DEFAULT_PAYMENT_DAYS = 3;
export const MAX_PAYMENT_DAYS = 365;

export function paymentPolicyDays(value: string | undefined): number {
  const days = value?.trim() === '' || value === undefined ? NaN : Number(value);
  return Number.isInteger(days) && days >= 0 && days <= MAX_PAYMENT_DAYS ? days : DEFAULT_PAYMENT_DAYS;
}

export const paymentDeadline = (fulfillmentDate: string, days: number): string => addDays(fulfillmentDate, -days);

/** Dates are shop-calendar dates; the whole payment deadline day is available. */
export const paymentOverdue = (deadline: string | null | undefined, today: string): boolean =>
  Boolean(deadline && deadline < today);
