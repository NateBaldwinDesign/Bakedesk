/**
 * Orders finish themselves (BK-01, D-075): a Paid or Confirmed order moves to Complete the day after its due date.
 * A Complete order with money still owed shows "Balance owed" so the baker can follow up.
 */
import type { OrderStatus } from './model';

const AUTO_COMPLETE_STATUSES: readonly OrderStatus[] = ['Paid', 'Confirmed'];

export function completesToday(order: { status: OrderStatus; dueDate: string | null }, today: string): boolean {
  return order.dueDate !== null && order.dueDate < today && AUTO_COMPLETE_STATUSES.includes(order.status);
}

export function balanceOwed(order: { status: OrderStatus; balanceDue: number | null }): boolean {
  return order.status === 'Complete' && (order.balanceDue ?? 0) > 0;
}
