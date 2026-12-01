/** The data behind the Open Orders sheet and the Bake List (plan Section 9). The UI only lays it out. */
import { OPEN_STATUSES, type Category, type Good, type Order, type OrderStatus } from './model';
import { balanceDue } from './totals';

export interface ReportFilter {
  from: string;
  to: string;
  includeRequests?: boolean;
  includeComplete?: boolean;
}

export function reportStatuses(filter: ReportFilter): OrderStatus[] {
  return [
    ...(filter.includeRequests ? (['Request'] as const) : []),
    ...OPEN_STATUSES,
    ...(filter.includeComplete ? (['Complete'] as const) : []),
  ];
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/** Orders in the filter, by due date, then due time (untimed last), then customer name. */
export function selectOrders<T extends Order>(orders: readonly T[], filter: ReportFilter): T[] {
  const statuses = reportStatuses(filter);
  return orders
    .filter((order) => statuses.includes(order.status) && order.dueDate >= filter.from && order.dueDate <= filter.to)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
        byName(a.customerName, b.customerName),
    );
}

function byDay<T>(items: readonly T[], dateOf: (item: T) => string): { date: string; items: T[] }[] {
  const days = new Map<string, T[]>();
  for (const item of items) days.set(dateOf(item), [...(days.get(dateOf(item)) ?? []), item]);
  return [...days].map(([date, dayItems]) => ({ date, items: dayItems }));
}

export type ReportOrder<T extends Order = Order> = T & { balanceDue: number | null };

export interface OpenOrdersReport<T extends Order = Order> {
  days: { date: string; orders: ReportOrder<T>[] }[];
  orderCount: number;
  /** Sum of the known balances; unpriced orders add nothing. */
  balanceDue: number;
}

export function openOrdersReport<T extends Order>(orders: readonly T[], filter: ReportFilter): OpenOrdersReport<T> {
  const selected = selectOrders(orders, filter).map((order): ReportOrder<T> => ({ ...order, balanceDue: balanceDue(order.total, order.amountPaid) }));
  return {
    days: byDay(selected, (order) => order.dueDate).map(({ date, items }) => ({ date, orders: items })),
    orderCount: selected.length,
    balanceDue: selected.reduce((sum, order) => sum + (order.balanceDue ?? 0), 0),
  };
}

/** Trimmed, single-spaced and lowercase, so "Flavor:  chocolate" and "flavor: Chocolate" group together. */
export const normalizeVariant = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

export interface BakeListRow {
  name: string;
  variant: string;
  qty: number;
  unitLabel: string;
  /** qty × pieces per unit, or null when the good doesn't count pieces. */
  pieces: number | null;
  orderCount: number;
  /** Distinct item notes. */
  notes: string[];
}

export interface BakeList {
  days: { date: string; rows: BakeListRow[] }[];
  total: BakeListRow[];
}

interface Group {
  row: BakeListRow;
  piecesPerUnit: number | null;
  categorySort: number;
  orders: Set<string>;
}

function summarize(orders: readonly Order[], goods: ReadonlyMap<string, Good>, categorySort: ReadonlyMap<string, number>): BakeListRow[] {
  const groups = new Map<string, Group>();
  for (const order of orders) {
    for (const line of order.lines) {
      const good = line.goodId === null ? undefined : goods.get(line.goodId);
      const name = good?.name ?? line.goodName.trim().replace(/\s+/g, ' ');
      const key = `${line.goodId ?? `custom:${normalizeVariant(line.goodName)}`}|${normalizeVariant(line.variant)}`;
      const group = groups.get(key) ?? {
        row: { name, variant: line.variant.trim().replace(/\s+/g, ' '), qty: 0, unitLabel: good?.unitLabel ?? '', pieces: null, orderCount: 0, notes: [] },
        piecesPerUnit: good?.piecesPerUnit ?? null,
        categorySort: (good && categorySort.get(good.categoryId)) ?? Number.POSITIVE_INFINITY,
        orders: new Set<string>(),
      };
      groups.set(key, group);
      group.row.qty += line.qty;
      if (line.qty > 0) group.orders.add(order.orderId);
      const note = line.itemNote.trim();
      if (note && !group.row.notes.includes(note)) group.row.notes.push(note);
    }
  }
  return [...groups.values()]
    .filter((group) => group.row.qty > 0)
    .sort(
      (a, b) =>
        a.categorySort - b.categorySort || byName(a.row.name, b.row.name) || byName(a.row.variant, b.row.variant),
    )
    .map((group) => ({
      ...group.row,
      pieces: group.piecesPerUnit === null ? null : group.row.qty * group.piecesPerUnit,
      orderCount: group.orders.size,
    }));
}

/** Totals for each good and variant, per day and for the whole range. Zero totals are left out. */
export function bakeList(
  orders: readonly Order[],
  goods: readonly Good[],
  categories: readonly Category[],
  filter: ReportFilter,
): BakeList {
  const goodsById = new Map(goods.map((good) => [good.goodId, good]));
  const categorySort = new Map(categories.map((category) => [category.categoryId, category.sort]));
  const selected = selectOrders(orders, filter);
  return {
    days: byDay(selected, (order) => order.dueDate).map(({ date, items }) => ({ date, rows: summarize(items, goodsById, categorySort) })),
    total: summarize(selected, goodsById, categorySort),
  };
}
