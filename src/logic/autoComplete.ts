/**
 * Verified fully paid orders move to Complete the day after fulfillment (BK-01, D-184).
 * A Complete order with money still owed shows "Balance owed" so the baker can follow up.
 */
import type { OrderStatus } from './model';
import { fullyPaid } from './payments';

export function completesToday(order: { status: OrderStatus; dueDate: string | null; total?: number | null; amountPaid?: number }, today: string): boolean {
  return order.dueDate !== null && order.dueDate < today && order.status === 'Paid' && fullyPaid(order.total ?? null, order.amountPaid ?? 0);
}

export function balanceOwed(order: { status: OrderStatus; balanceDue: number | null }): boolean {
  return order.status === 'Complete' && (order.balanceDue ?? 0) > 0;
}
