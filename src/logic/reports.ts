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
  /** How many to bake: what was ordered plus what goes into boxes. */
  qty: number;
  orderCount: number;
  /** Distinct item notes. */
  notes: string[];
}

/** A box to fill from goods already baked. Its goods count in the bake rows, not here. */
export interface BoxToPack {
  name: string;
  variant: string;
  /** How many boxes to fill. */
  qty: number;
  orderCount: number;
  notes: string[];
  /** What goes in one box. */
  contents: { name: string; qty: number }[];
}

export interface BakeList {
  days: { date: string; rows: BakeListRow[]; boxes: BoxToPack[] }[];
  total: BakeListRow[];
  boxes: BoxToPack[];
}

interface Group<Row> {
  row: Row;
  categorySort: number;
  orders: Set<string>;
  /** Single goods of this kind going into ordered boxes (BOX-01). */
  boxPieces: number;
}

/** What goes in each box: box ID to its goods and how many single pieces of each. */
type BoxMap = ReadonlyMap<string, readonly { goodId: string; qty: number }[]>;

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');

function sorted<Row extends { name: string; variant: string }>(groups: Iterable<Group<Row>>): Group<Row>[] {
  return [...groups].sort(
    (a, b) => a.categorySort - b.categorySort || byName(a.row.name, b.row.name) || byName(a.row.variant, b.row.variant),
  );
}

function summarize(
  orders: readonly Order[],
  goods: ReadonlyMap<string, Good>,
  categorySort: ReadonlyMap<string, number>,
  boxes: BoxMap,
): { rows: BakeListRow[]; boxes: BoxToPack[] } {
  const bake = new Map<string, Group<BakeListRow>>();
  const pack = new Map<string, Group<BoxToPack>>();
  const keyFor = (goodId: string | null, goodName: string, variant: string) =>
    `${goodId ?? `custom:${normalizeVariant(goodName)}`}|${normalizeVariant(variant)}`;
  const sortFor = (good: Good | undefined) => (good && categorySort.get(good.categoryId)) ?? Number.POSITIVE_INFINITY;
  const bakeGroup = (goodId: string | null, goodName: string, variant: string) => {
    const good = goodId === null ? undefined : goods.get(goodId);
    const key = keyFor(goodId, goodName, variant);
    const group = bake.get(key) ?? {
      row: { name: good?.name ?? tidy(goodName), variant: tidy(variant), qty: 0, orderCount: 0, notes: [] },
      categorySort: sortFor(good),
      orders: new Set<string>(),
      boxPieces: 0,
    };
    bake.set(key, group);
    return group;
  };
  const packGroup = (goodId: string, goodName: string, variant: string, inside: readonly { goodId: string; qty: number }[]) => {
    const good = goods.get(goodId);
    const key = keyFor(goodId, goodName, variant);
    const group = pack.get(key) ?? {
      row: {
        name: good?.name ?? tidy(goodName),
        variant: tidy(variant),
        qty: 0,
        orderCount: 0,
        notes: [],
        contents: inside.map((item) => ({ name: goods.get(item.goodId)?.name ?? '', qty: item.qty })).filter((item) => item.name),
      },
      categorySort: sortFor(good),
      orders: new Set<string>(),
      boxPieces: 0,
    };
    pack.set(key, group);
    return group;
  };
  for (const order of orders) {
    for (const line of order.lines) {
      const inside = line.goodId === null ? undefined : boxes.get(line.goodId);
      const group = inside && line.goodId !== null ? packGroup(line.goodId, line.goodName, line.variant, inside) : bakeGroup(line.goodId, line.goodName, line.variant);
      group.row.qty += line.qty;
      if (line.qty > 0) group.orders.add(order.orderId);
      const note = line.itemNote.trim();
      if (note && !group.row.notes.includes(note)) group.row.notes.push(note);
      if (!inside || line.qty <= 0) continue;
      // A box is packed, not baked: its goods are baked in their own rows.
      for (const item of inside) {
        const good = goods.get(item.goodId);
        if (!good) continue;
        const goodGroup = bakeGroup(item.goodId, good.name, '');
        goodGroup.boxPieces += line.qty * item.qty;
        goodGroup.orders.add(order.orderId);
      }
    }
  }
  return {
    rows: sorted(bake.values())
      .filter((group) => group.row.qty + group.boxPieces > 0)
      .map((group) => ({
        ...group.row,
        qty: group.row.qty + group.boxPieces,
        orderCount: group.orders.size,
        notes: group.boxPieces > 0 ? [...group.row.notes, `Includes ${group.boxPieces} for boxes`] : group.row.notes,
      })),
    boxes: sorted(pack.values())
      .filter((group) => group.row.qty > 0)
      .map((group) => ({ ...group.row, orderCount: group.orders.size })),
  };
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
  const total = summarize(selected, goodsById, categorySort, boxes);
  return {
    days: byDay(selected, (order) => order.dueDate).map(({ date, items }) => ({ date, ...summarize(items, goodsById, categorySort, boxes) })),
    total: total.rows,
    boxes: total.boxes,
  };
}
