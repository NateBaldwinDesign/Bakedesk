/** The data behind the Open Orders sheet and the Bake List (plan Section 9). The UI only lays it out. */
import { OPEN_STATUSES, type Category, type Good, type Order, type OrderStatus } from './model';
import { balanceDue } from './totals';
import { fullyPaid } from './payments';

export interface ReportFilter {
  from: string;
  to: string;
  includeRequests?: boolean;
  includeComplete?: boolean;
}

export function reportStatuses(filter: ReportFilter): OrderStatus[] {
  return [
    ...OPEN_STATUSES,
    ...(filter.includeComplete ? (['Complete'] as const) : []),
  ];
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/** Orders in the filter, by due date, then due time (untimed last), then customer name. */
export function selectOrders<T extends Order>(orders: readonly T[], filter: ReportFilter): T[] {
  const statuses = reportStatuses(filter);
  return orders
    .filter((order) => statuses.includes(order.status) && fullyPaid(order.total, order.amountPaid) && order.dueDate >= filter.from && order.dueDate <= filter.to)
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
  /** Single pieces of this good inside ordered boxes (BOX-01). */
  boxPieces: number;
}

/** What goes in each box: box ID to its goods and how many single pieces of each. */
type BoxMap = ReadonlyMap<string, readonly { goodId: string; qty: number }[]>;

function summarize(
  orders: readonly Order[],
  goods: ReadonlyMap<string, Good>,
  categorySort: ReadonlyMap<string, number>,
  boxes: BoxMap,
): BakeListRow[] {
  const groups = new Map<string, Group>();
  const groupFor = (goodId: string | null, goodName: string, variant: string) => {
    const good = goodId === null ? undefined : goods.get(goodId);
    const key = `${goodId ?? `custom:${normalizeVariant(goodName)}`}|${normalizeVariant(variant)}`;
    const group = groups.get(key) ?? {
      row: {
        name: good?.name ?? goodName.trim().replace(/\s+/g, ' '),
        variant: variant.trim().replace(/\s+/g, ' '),
        qty: 0,
        unitLabel: good?.unitLabel ?? '',
        pieces: null,
        orderCount: 0,
        notes: [],
      },
      piecesPerUnit: good?.piecesPerUnit ?? null,
      categorySort: (good && categorySort.get(good.categoryId)) ?? Number.POSITIVE_INFINITY,
      orders: new Set<string>(),
      boxPieces: 0,
    };
    groups.set(key, group);
    return group;
  };
  for (const order of orders) {
    for (const line of order.lines) {
      const group = groupFor(line.goodId, line.goodName, line.variant);
      group.row.qty += line.qty;
      if (line.qty > 0) group.orders.add(order.orderId);
      const note = line.itemNote.trim();
      if (note && !group.row.notes.includes(note)) group.row.notes.push(note);
      // A box's goods count toward their own rows too, so each good's total is everything to bake.
      for (const inside of (line.goodId === null ? undefined : boxes.get(line.goodId)) ?? []) {
        const good = goods.get(inside.goodId);
        if (!good || line.qty <= 0) continue;
        const goodGroup = groupFor(inside.goodId, good.name, '');
        goodGroup.boxPieces += line.qty * inside.qty;
        goodGroup.orders.add(order.orderId);
      }
    }
  }
  return [...groups.values()]
    .filter((group) => group.row.qty > 0 || group.boxPieces > 0)
    .sort(
      (a, b) =>
        a.categorySort - b.categorySort || byName(a.row.name, b.row.name) || byName(a.row.variant, b.row.variant),
    )
    .map((group) => {
      // Box contents are single pieces: they add to the pieces when the good counts them, or to the total when it doesn't.
      const perUnit = group.piecesPerUnit;
      return {
        ...group.row,
        qty: perUnit === null ? group.row.qty + group.boxPieces : group.row.qty,
        pieces: perUnit === null ? null : group.row.qty * perUnit + group.boxPieces,
        orderCount: group.orders.size,
        notes: group.boxPieces > 0 ? [...group.row.notes, `Includes ${group.boxPieces} for boxes`] : group.row.notes,
      };
    });
}

/** Totals for each good and variant, per day and for the whole range. Zero totals are left out. */
export function bakeList(
  orders: readonly Order[],
  goods: readonly Good[],
  categories: readonly Category[],
  filter: ReportFilter,
  boxContents: readonly { boxId: string; goodId: string; qty: number }[] = [],
): BakeList {
  const goodsById = new Map(goods.map((good) => [good.goodId, good]));
  const boxes = new Map<string, { goodId: string; qty: number }[]>();
  for (const line of boxContents) boxes.set(line.boxId, [...(boxes.get(line.boxId) ?? []), line]);
  const categorySort = new Map(categories.map((category) => [category.categoryId, category.sort]));
  const selected = selectOrders(orders, filter);
  return {
    days: byDay(selected, (order) => order.dueDate).map(({ date, items }) => ({ date, rows: summarize(items, goodsById, categorySort, boxes) })),
    total: summarize(selected, goodsById, categorySort, boxes),
  };
}
