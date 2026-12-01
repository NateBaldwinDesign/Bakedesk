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

const fullyPaid = (total: number | null, paid: number) => total !== null && total > 0 && paid >= total;

/**
 * The status after the amount paid changes from `before` to `after` (cents). Reaching the deposit confirms a
 * Request or Pending Deposit order; reaching the total makes it Paid. Removing a payment moves Paid back, and
 * moves Confirmed back only when that payment had reached the deposit. Complete and Canceled never change.
 */
export function statusAfterPayments(status: OrderStatus, { total, deposit, before, after }: Money & { before: number; after: number }): OrderStatus {
  if (status === 'Complete' || status === 'Canceled') return status;
  const need = deposit ?? 0;
  if (after > before) {
    if (fullyPaid(total, after)) return 'Paid';
    if ((status === 'Request' || status === 'Pending Deposit') && after >= need) return 'Confirmed';
    return status;
  }
  if (after < before) {
    if (status === 'Paid' && !fullyPaid(total, after)) return after >= need ? 'Confirmed' : 'Pending Deposit';
    if (status === 'Confirmed' && need > 0 && before >= need && after < need) return 'Pending Deposit';
  }
  return status;
}

/** The status after the invoice is sent: only a Request moves on, counting payments already recorded. */
export function statusAfterInvoice(status: OrderStatus, { total, deposit, paid }: Money & { paid: number }): OrderStatus {
  if (status !== 'Request') return status;
  if (fullyPaid(total, paid)) return 'Paid';
  return paid >= (deposit ?? 0) ? 'Confirmed' : 'Pending Deposit';
}
