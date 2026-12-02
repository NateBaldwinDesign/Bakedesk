/**
 * What changed on an order, in the customer's words, for the "updated invoice" email (OR-04, D-115). Only what the
 * customer sees: the date, time, pickup or delivery, address, items, total and deposit. Notes for the baker never show.
 */
import { longDay, money } from './email';

export interface OrderSnapshot {
  dueDate: string | null;
  dueTime: string | null;
  fulfillment: string;
  address: string;
  /** Item names, with any saved choice already added to the name. */
  items: { name: string; qty: number }[];
  total: number | null;
  deposit: number | null;
}

export type ChangeRow = [label: string, value: string];

const FULFILLMENT: Record<string, string> = { pickup: 'Pickup', delivery: 'Delivery', shipping: 'Shipping' };

const fulfillmentText = (value: string) => FULFILLMENT[value] ?? value;

/** "2:30 PM" for "14:30"; a blank time means any time that day. */
function timeText(time: string | null): string {
  const match = /^(\d{2}):(\d{2})$/.exec(time ?? '');
  if (!match) return 'Any time';
  const hour = Number(match[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

const dayText = (date: string | null) => (date ? longDay(date) : 'No date');
const totalText = (cents: number | null) => (cents === null ? 'Not priced' : money(cents));
const depositText = (cents: number | null) => (cents === null || cents === 0 ? 'None' : money(cents));

function quantities(items: OrderSnapshot['items']): Map<string, number> {
  const byName = new Map<string, number>();
  for (const item of items) byName.set(item.name, (byName.get(item.name) ?? 0) + item.qty);
  return byName;
}

function itemChanges(was: OrderSnapshot['items'], now: OrderSnapshot['items']): ChangeRow[] {
  const before = quantities(was);
  const after = quantities(now);
  const changed: ChangeRow[] = [];
  const added: ChangeRow[] = [];
  for (const [name, qty] of after) {
    const old = before.get(name);
    if (old === undefined) added.push(['Added', `${qty} × ${name}`]);
    else if (old !== qty) changed.push(['Changed', `${name}: ${old} → ${qty}`]);
  }
  const removed = [...before].filter(([name]) => !after.has(name)).map(([name, qty]): ChangeRow => ['Removed', `${qty} × ${name}`]);
  return [...changed, ...added, ...removed];
}

export function orderChanges(was: OrderSnapshot, now: OrderSnapshot): ChangeRow[] {
  const rows: ChangeRow[] = [];
  const both = (label: string, a: string, b: string) => {
    if (a !== b) rows.push([label, `${a} → ${b}`]);
  };
  both('Date', dayText(was.dueDate), dayText(now.dueDate));
  both('Time', timeText(was.dueTime), timeText(now.dueTime));
  both('Pickup or delivery', fulfillmentText(was.fulfillment), fulfillmentText(now.fulfillment));
  if (now.fulfillment === 'delivery' && now.address.trim() !== '' && now.address.trim() !== was.address.trim()) {
    rows.push(['Address', now.address.trim()]);
  }
  rows.push(...itemChanges(was.items, now.items));
  both('Total', totalText(was.total), totalText(now.total));
  both('Deposit', depositText(was.deposit), depositText(now.deposit));
  return rows;
}
