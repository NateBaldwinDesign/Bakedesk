/**
 * Automatic status changes from payments and invoices (plan Section 4, Status model). Shared by the
 * order detail screen and the shop script, which decides; the app only shows the result.
 */
import type { OrderStatus } from './model';

interface Money {
  /** Cents; null until every line is priced. */
  total: number | null;
  /** Cents; null or 0 when no deposit is needed. */
  deposit: number | null;
}

export const fullyPaid = (total: number | null, paid: number): boolean => total !== null && total > 0 && paid >= total;

/** Legacy active statuses remain readable, but only recorded full payment opens an order. */
export function paymentStatus(status: OrderStatus, total: number | null, paid: number): OrderStatus {
  if (status === 'Complete' || status === 'Canceled') return status;
  return fullyPaid(total, paid) ? 'Paid' : 'Request';
}

/**
 * Full verified coverage makes an unfinished order Paid; partial/no payment keeps it a Request.
 * Legacy deposit/before inputs remain readable without granting fulfillment eligibility.
 */
export function statusAfterPayments(status: OrderStatus, { total, after }: Money & { before: number; after: number }): OrderStatus {
  return paymentStatus(status, total, after);
}

/** Sending an invoice is not proof of payment. */
export function statusAfterInvoice(status: OrderStatus, { total, paid }: Money & { paid: number }): OrderStatus {
  return paymentStatus(status, total, paid);
}
