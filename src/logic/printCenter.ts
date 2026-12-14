/** Date presets, details text and CSVs for the Print Center (plan Section 9). The screen only lays these out. */
import { isAddOnLine } from './addOns';
import { addDays } from './availability';
import type { Order, OrderLine } from './model';
import type { BakeList, BakeListRow, BoxToPack, OpenOrdersReport } from './reports';
import { centsToDollars, toCell } from './sheetCells';

export const DATE_PRESETS = ['today', 'tomorrow', 'this_week', 'next_7', 'next_30', 'custom'] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  this_week: 'This week',
  next_7: 'Next 7 days',
  next_30: 'Next 30 days',
  custom: 'Custom',
};

/** The dates a preset covers, from `today` (YYYY-MM-DD). "This week" runs through Sunday. */
export function presetRange(preset: Exclude<DatePreset, 'custom'>, today: string): { from: string; to: string } {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'tomorrow':
      return { from: addDays(today, 1), to: addDays(today, 1) };
    case 'this_week': {
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      return { from: today, to: addDays(today, (7 - weekday) % 7) };
    }
    case 'next_7':
      return { from: today, to: addDays(today, 6) };
    case 'next_30':
      return { from: today, to: addDays(today, 29) };
  }
}

/** "Sourdough Loaf, Flavor: Plain". */
export function itemName(line: Pick<OrderLine, 'goodName' | 'variant'>): string {
  const variant = line.variant.trim();
  return `${line.goodName.trim()}${variant ? `, ${variant}` : ''}`;
}

/** "2 × Sourdough Loaf, Flavor: Plain", or "+ 2 × Gift box" for an add-on line (ADDON-01). */
export function itemText(line: Pick<OrderLine, 'qty' | 'goodName' | 'variant' | 'addOnFor'>): string {
  return `${isAddOnLine(line) ? '+ ' : ''}${line.qty} × ${itemName(line)}`;
}

export type DetailsOrder = Pick<Order, 'customerNotes' | 'internalNotes' | 'address'> & {
  answers: readonly { label: string; value: string }[];
};

/** The Details column: order-form answers, notes and the address, one per line. */
export function orderDetails(order: DetailsOrder, internalNotes: boolean): string[] {
  return [
    ...order.answers.map((answer) => `${answer.label}: ${answer.value}`),
    ...(order.customerNotes.trim() ? [`Note: ${order.customerNotes.trim()}`] : []),
    ...(internalNotes && order.internalNotes.trim() ? [`Internal: ${order.internalNotes.trim()}`] : []),
    ...(order.address.trim() ? [`Address: ${order.address.trim()}`] : []),
  ];
}

export const FULFILLMENT_LABELS: Record<Order['fulfillment'], string> = {
  pickup: 'Pickup',
  delivery: 'Delivery',
  shipping: 'Shipping',
};

export interface OpenOrdersOptions {
  contact: boolean;
  balance: boolean;
  internalNotes: boolean;
}

/** The Open Orders sheet as spreadsheet rows, header first. */
export function openOrdersCsv(report: OpenOrdersReport<Order & DetailsOrder>, options: OpenOrdersOptions): string[][] {
  const header = [
    'Due date',
    'Due time',
    'Order',
    'Customer',
    ...(options.contact ? ['Phone'] : []),
    'Items',
    'Details',
    'Fulfillment',
    'Status',
    ...(options.balance ? ['Balance due'] : []),
  ];
  const rows = report.days.flatMap((day) =>
    day.orders.map((order) => [
      order.dueDate,
      order.dueTime ?? '',
      order.orderNumber,
      order.customerName,
      ...(options.contact ? [order.customerPhone] : []),
      order.lines.map((line) => `${itemText(line)}${line.itemNote.trim() ? ` (${line.itemNote.trim()})` : ''}`).join('; '),
      orderDetails(order, options.internalNotes).join('; '),
      FULFILLMENT_LABELS[order.fulfillment],
      order.status,
      ...(options.balance ? [order.balanceDue === null ? 'Not priced' : centsToDollars(order.balanceDue)] : []),
    ]),
  );
  return [header, ...rows];
}

export interface BakeListOptions {
  /** Each day's totals before the range total. */
  splitByDay: boolean;
  orderCount: boolean;
  notes: boolean;
}

/** "Sourdough Loaf, Flavor: Rosemary". */
export const bakeItemText = (row: Pick<BakeListRow, 'name' | 'variant'>) => (row.variant ? `${row.name}, ${row.variant}` : row.name);

/** What goes in one box: "3 × Tuxedo Cookies, 2 × Grinch Cookies". */
export const boxContentsText = (box: Pick<BoxToPack, 'contents'>) => box.contents.map((item) => `${item.qty} × ${item.name}`).join(', ');

/** The Bake List as spreadsheet rows, header first: each day when split, then the range total. */
export function bakeListCsv(list: BakeList, options: BakeListOptions): string[][] {
  const header = [
    'Day',
    'Item',
    'Qty',
    ...(options.orderCount ? ['Orders'] : []),
    ...(options.notes ? ['Notes'] : []),
  ];
  const row = (day: string, item: BakeListRow | BoxToPack) => [
    day,
    'contents' in item ? `Pack ${bakeItemText(item)}${item.contents.length ? ` (${boxContentsText(item)})` : ''}` : bakeItemText(item),
    String(item.qty),
    ...(options.orderCount ? [String(item.orderCount)] : []),
    ...(options.notes ? [item.notes.join('; ')] : []),
  ];
  const rowsFor = (day: string, rows: readonly BakeListRow[], boxes: readonly BoxToPack[]) => [
    ...rows.map((item) => row(day, item)),
    ...boxes.map((box) => row(day, box)),
  ];
  const days = options.splitByDay ? list.days.flatMap((day) => rowsFor(day.date, day.rows, day.boxes)) : [];
  return [header, ...days, ...rowsFor('Total', list.total, list.boxes)];
}

/** Rows as CSV text. Cells that a spreadsheet would run as a formula get an apostrophe first. */
export function csvText(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) => {
    const safe = toCell(value);
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
