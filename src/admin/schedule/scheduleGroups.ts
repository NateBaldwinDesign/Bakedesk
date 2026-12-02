/** The Schedule's List view: unfinished orders and drop pickup days, grouped by the day they're due (SC-01). */
import type { Drop } from '../../logic/dropContracts';
import type { OrderSummary } from '../../logic/orderContracts';

export type ScheduleDrop = Pick<Drop, 'dropId' | 'name' | 'pickupDate' | 'ended'>;

export interface ScheduleGroup {
  /** A date like 2026-12-18, or 'overdue' or 'undated'. */
  key: string;
  kind: 'overdue' | 'day' | 'undated';
  orders: OrderSummary[];
  drops: ScheduleDrop[];
}

const unfinished = (order: OrderSummary) => order.status !== 'Complete' && order.status !== 'Canceled';

/** Due date, then time; untimed orders go last within their day. */
const byDue = (a: OrderSummary, b: OrderSummary) =>
  `${a.dueDate ?? '9999-99-99'} ${a.dueTime ?? '99:99'} ${a.orderNumber}`.localeCompare(
    `${b.dueDate ?? '9999-99-99'} ${b.dueTime ?? '99:99'} ${b.orderNumber}`,
  );

function uniqueUnfinished(orders: readonly OrderSummary[]): OrderSummary[] {
  const seen = new Map<string, OrderSummary>();
  for (const order of orders) if (unfinished(order) && !seen.has(order.orderId)) seen.set(order.orderId, order);
  return [...seen.values()].sort(byDue);
}

/** One day's unfinished orders, earliest pickup first. */
export function ordersDueOn(orders: readonly OrderSummary[], date: string): OrderSummary[] {
  return uniqueUnfinished(orders).filter((order) => order.dueDate === date);
}

/**
 * Overdue orders first, then each day from today on (with any drop picking up that day), then orders with no due date.
 * `orders` may hold the same order twice, for example from the Requests and Open lists.
 */
export function scheduleGroups(orders: readonly OrderSummary[], drops: readonly ScheduleDrop[], today: string): ScheduleGroup[] {
  const overdue: OrderSummary[] = [];
  const undated: OrderSummary[] = [];
  const days = new Map<string, ScheduleGroup>();
  const dayGroup = (date: string) => {
    let group = days.get(date);
    if (!group) {
      group = { key: date, kind: 'day', orders: [], drops: [] };
      days.set(date, group);
    }
    return group;
  };

  for (const order of uniqueUnfinished(orders)) {
    if (order.dueDate === null) undated.push(order);
    else if (order.dueDate < today) overdue.push(order);
    else dayGroup(order.dueDate).orders.push(order);
  }
  for (const drop of drops) if (!drop.ended && drop.pickupDate >= today) dayGroup(drop.pickupDate).drops.push(drop);

  const groups: ScheduleGroup[] = [];
  if (overdue.length > 0) groups.push({ key: 'overdue', kind: 'overdue', orders: overdue, drops: [] });
  groups.push(...[...days.values()].sort((a, b) => a.key.localeCompare(b.key)));
  if (undated.length > 0) groups.push({ key: 'undated', kind: 'undated', orders: undated, drops: [] });
  return groups;
}
