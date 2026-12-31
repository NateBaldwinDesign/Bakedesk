/** `orders.list` and `orders.get`: the admin Orders list and order detail (plan Sections 6 and 8). */
import { handOverGoods, isDelivery, needsHandOver } from './OrderPlace';
import { z } from 'zod';
import type { CalendarOrder } from '../../src/logic/calendar';
import { DRIVE_FILE_ID, drivePhotoUrl } from '../../src/logic/drive';
import { ORDER_STATUSES, OPEN_STATUSES, type OrderStatus } from '../../src/logic/model';
import {
  itemSummary,
  ORDER_LIST_LIMIT,
  ordersGetPayload,
  ordersListPayload,
  type OrderDetail,
  type OrdersListData,
  type OrderSummary,
  type OrderView,
} from '../../src/logic/orderContracts';
import { itemText } from '../../src/logic/printCenter';
import { boolCell, dateCell, intCell, moneyCell, textCell, timeCell } from '../../src/logic/sheetCells';
import { balanceDue } from '../../src/logic/totals';
import { fullyPaid, paymentStatus } from '../../src/logic/payments';
import { paymentOverdue } from '../../src/logic/paymentDeadline';
import { shopToday } from './Schedule';
import { ShopError, type ShopEnv } from './Env';
import { textReminders } from './Reminders';
import { readSettings } from './Settings';
import { checkTab, logSkipped, parsePayload, readTable } from './Table';

/** "request", "PAID" and " Paid " all count; anything else can't be placed in a segment. */
export const statusCell = z.string().transform((text, ctx): OrderStatus => {
  const match = ORDER_STATUSES.find((status) => status.toLowerCase() === text.trim().toLowerCase());
  if (match) return match;
  ctx.addIssue({ code: 'custom', message: `"${text}" should be one of ${ORDER_STATUSES.join(', ')}` });
  return z.NEVER;
});

export const orderRow = z.object({
  order_id: textCell.pipe(z.string().min(1, 'is empty')),
  order_number: textCell,
  status: statusCell,
  source: textCell,
  customer_name: textCell,
  customer_email: textCell,
  customer_phone: textCell,
  due_date: dateCell,
  due_time: timeCell,
  fulfillment: textCell,
  address: textCell,
  // JSON cells are read as text and checked on their own, so one broken cell doesn't hide the order.
  answers_json: textCell,
  customer_notes: textCell,
  internal_notes: textCell,
  photo_file_ids: textCell,
  subtotal: moneyCell,
  adjustments_json: textCell,
  total: moneyCell,
  deposit_required: moneyCell,
  amount_paid: moneyCell,
  invoice_sent_at: textCell,
  invoice_first_viewed_at: textCell,
  customer_marked_paid_at: textCell,
  canceled_by_customer_at: textCell,
  invoice_token: textCell,
  balance_reminded_at: textCell,
  pickup_reminded_at: textCell,
  payment_due_date: z.string().default('').pipe(dateCell),
  payment_reminded_at: z.string().default(''),
  payment_overdue_alerted_at: z.string().default(''),
  pickup_ready_sent_at: z.string().default(''),
  /** The delivery fee that was charged; it's also in the order's tax and fees (DELIVERY-01). */
  delivery_fee: z.string().default('').pipe(moneyCell),
  delivery_notes_accepted_at: z.string().default(''),
  thank_you_sent_at: z.string().default(''),
  drop_id: textCell,
  // Optional so orders still read before setup adds the column (TEST-01).
  is_test: z.string().optional().transform((text) => boolCell.safeParse(text ?? '').data ?? false),
});
export type OrderRow = z.infer<typeof orderRow>;

const itemRow = z.object({
  order_id: textCell,
  line_no: intCell,
  good_id: textCell,
  good_name: textCell,
  variant: textCell,
  qty: intCell,
  unit_price: moneyCell,
  line_total: moneyCell,
  item_note: textCell,
  addon_for: intCell,
});
export type ItemRow = z.infer<typeof itemRow>;

export const paymentRow = z.object({
  payment_id: textCell,
  order_id: textCell,
  date: dateCell,
  amount: moneyCell.pipe(z.number({ message: 'is empty' })),
  method: textCell,
  note: textCell,
});

/** Payment rows are the evidence; a status or manually changed amount_paid cell is not. */
export function verifiedOrders(env: ShopEnv) {
  const read = readTable(env, 'Orders', orderRow);
  const payments = readTable(env, 'Payments', paymentRow);
  const totals = new Map<string, number>();
  for (const payment of payments.rows) totals.set(payment.order_id, (totals.get(payment.order_id) ?? 0) + payment.amount);
  return {
    rows: read.rows.map((row) => {
      const paid = totals.get(row.order_id) ?? 0;
      return { ...row, amount_paid: paid, status: paymentStatus(row.status, row.total, paid) };
    }),
    skipped: [...read.skipped, ...payments.skipped],
  };
}

export const overdueOrder = (row: OrderRow, today: string): boolean =>
  !row.is_test && paymentStatus(row.status, row.total, row.amount_paid ?? 0) === 'Request' && paymentOverdue(row.payment_due_date, today);

export const answersJson = z.array(z.object({ label: z.string(), value: z.union([z.string(), z.number(), z.boolean()]) }));
export const adjustmentsJson = z.array(z.object({ name: z.string(), kind: z.enum(['tax', 'fee', 'discount']), amount: z.number().int() }));

/** Parsed JSON that matches `schema`, or `fallback` for a blank or broken cell. */
export function lenientJson<T>(text: string, schema: z.ZodType<T>, fallback: T): T {
  if (text === '') return fallback;
  try {
    return schema.safeParse(JSON.parse(text)).data ?? fallback;
  } catch {
    return fallback;
  }
}

export function itemsByOrder(env: ShopEnv): Map<string, ItemRow[]> {
  const byOrder = new Map<string, ItemRow[]>();
  for (const item of readTable(env, 'OrderItems', itemRow).rows) {
    const lines = byOrder.get(item.order_id) ?? [];
    lines.push(item);
    byOrder.set(item.order_id, lines);
  }
  for (const lines of byOrder.values()) {
    lines.sort((a, b) => (a.line_no ?? 0) - (b.line_no ?? 0));
    // An add-on line points at its good's place in the sorted list, so gaps in line numbers typed by hand don't matter (ADDON-01).
    const place = new Map(lines.map((line, index) => [line.line_no ?? index + 1, index + 1]));
    lines.forEach((line) => {
      line.addon_for = line.addon_for === null ? null : (place.get(line.addon_for) ?? null);
    });
  }
  return byOrder;
}

const VIEW_STATUSES: Record<Exclude<OrderView, 'all'>, readonly OrderStatus[]> = {
  requests: ['Request'],
  open: OPEN_STATUSES,
  complete: ['Complete'],
};

const inView = (view: OrderView, status: OrderStatus) => view === 'all' || VIEW_STATUSES[view].includes(status);

const digits = (text: string) => text.replace(/\D/g, '');

function matchesSearch(row: OrderRow, search: string): boolean {
  if (search === '') return true;
  const words = search.toLowerCase();
  if (row.customer_name.toLowerCase().includes(words) || row.order_number.toLowerCase().includes(words)) return true;
  const searchDigits = digits(search);
  return searchDigits.length >= 3 && digits(row.customer_phone).includes(searchDigits);
}

/** Due date then time; orders with no date or time go last within their group. */
const dueKey = (row: OrderRow) => `${row.due_date ?? '9999-99-99'} ${row.due_time ?? '99:99'}`;

export function listOrders(payload: unknown, env: ShopEnv): OrdersListData {
  const { view, search, dropId } = parsePayload(ordersListPayload, payload);
  // Not written to the Log: the list refreshes every minute and would fill it. The screen shows them instead.
  const read = verifiedOrders(env);
  const newestFirst = view === 'complete' || view === 'all';
  // undefined: every drop; null: orders without a drop; otherwise that drop's orders (NAV-DROPS-01).
  const inDrop = (row: OrderRow) => dropId === undefined || row.drop_id === (dropId ?? '');
  const dropRows = read.rows.filter(inDrop);
  const matches = dropRows
    .filter((row) => inView(view, row.status) && matchesSearch(row, search))
    .sort((a, b) => (newestFirst ? dueKey(b).localeCompare(dueKey(a)) : dueKey(a).localeCompare(dueKey(b))));
  const items = itemsByOrder(env);
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const orders = matches.slice(0, ORDER_LIST_LIMIT).map(
    (row): OrderSummary => ({
      orderId: row.order_id,
      orderNumber: row.order_number,
      status: row.status,
      customerName: row.customer_name,
      dueDate: row.due_date,
      dueTime: row.due_time,
      itemSummary: itemSummary((items.get(row.order_id) ?? []).map((line) => ({ qty: line.qty ?? 0, goodName: line.good_name }))),
      total: row.total,
      balanceDue: balanceDue(row.total, row.amount_paid ?? 0),
      paymentDueDate: row.payment_due_date,
      paymentOverdue: overdueOrder(row, today),
      customerMarkedPaid: row.customer_marked_paid_at !== '',
      canceledByCustomer: row.status === 'Canceled' && row.canceled_by_customer_at !== '',
      needsReminder: textReminders(env, row, settings),
      delivery: row.fulfillment === 'delivery',
      isTest: row.is_test,
      dropId: row.drop_id,
    }),
  );
  return {
    orders,
    requestCount: read.rows.filter((row) => row.status === 'Request').length,
    overdueCount: read.rows.filter((row) => overdueOrder(row, today)).length,
    ...(dropId === undefined
      ? {}
      : {
          dropRequestCount: dropRows.filter((row) => row.status === 'Request').length,
          dropOverdueCount: dropRows.filter((row) => overdueOrder(row, today)).length,
        }),
    truncated: matches.length > ORDER_LIST_LIMIT,
    problems: read.skipped,
  };
}

/** The order's row, or a plain message naming the cells that stop it being read. */
export function findOrder(env: ShopEnv, orderId: string): OrderRow {
  checkTab(env, 'Orders');
  const raw = env.tabs.readRows('Orders').find((row) => (row.order_id ?? '').trim() === orderId);
  if (!raw) throw new ShopError('NOT_FOUND', "That order isn't in your Sheet. It may have been deleted.");
  const parsed = orderRow.safeParse(raw);
  if (parsed.success) return parsed.data;
  const cells = parsed.error.issues.map((issue) => `${String(issue.path[0] ?? 'row')} ${issue.message}`).join('; ');
  throw new ShopError('SERVER', `This order has a cell the app can't read: ${cells}. Fix it in the Orders tab of your Sheet.`);
}

export function getOrder(payload: unknown, env: ShopEnv): OrderDetail {
  const { orderId } = parsePayload(ordersGetPayload, payload);
  const row = findOrder(env, orderId);
  const lines = itemsByOrder(env).get(orderId) ?? [];
  const payments = readTable(env, 'Payments', paymentRow)
    .rows.filter((payment) => payment.order_id === orderId)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const amountPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  return {
    orderId: row.order_id,
    orderNumber: row.order_number,
    status: paymentStatus(row.status, row.total, amountPaid),
    source: row.source,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    dueDate: row.due_date,
    dueTime: row.due_time,
    fulfillment: row.fulfillment.toLowerCase() || 'pickup',
    address: row.address,
    answers: lenientJson(row.answers_json, answersJson, []).map(({ label, value }) => ({ label, value: String(value) })),
    customerNotes: row.customer_notes,
    internalNotes: row.internal_notes,
    photoUrls: row.photo_file_ids
      .split(',')
      .map((id) => id.trim())
      .filter((id) => DRIVE_FILE_ID.test(id))
      .map((id) => drivePhotoUrl(id)),
    lines: lines.map((line, index) => {
      const qty = line.qty ?? 0;
      return {
        lineNo: index + 1,
        goodId: line.good_id || null,
        goodName: line.good_name,
        variant: line.variant,
        qty,
        unitPrice: line.unit_price,
        lineTotal: line.line_total ?? (line.unit_price === null ? null : line.unit_price * qty),
        itemNote: line.item_note,
        ...(line.addon_for === null ? {} : { addOnFor: line.addon_for }),
      };
    }),
    subtotal: row.subtotal,
    adjustments: lenientJson(row.adjustments_json, adjustmentsJson, []),
    total: row.total,
    depositRequired: row.deposit_required,
    amountPaid,
    balanceDue: balanceDue(row.total, amountPaid),
    paymentDueDate: row.payment_due_date,
    paymentOverdue: overdueOrder({ ...row, amount_paid: amountPaid }, shopToday(env, readSettings(env))),
    payments: payments.map((payment) => ({
      paymentId: payment.payment_id,
      date: payment.date,
      amount: payment.amount,
      method: payment.method,
      note: payment.note,
    })),
    invoiceSentAt: row.invoice_sent_at,
    customerMarkedPaidAt: row.customer_marked_paid_at,
    canceledByCustomerAt: row.status === 'Canceled' ? row.canceled_by_customer_at : '',
    invoiceToken: row.invoice_token,
    needsReminder: textReminders(env, { ...row, amount_paid: amountPaid, status: paymentStatus(row.status, row.total, amountPaid) }, readSettings(env)),
    isTest: row.is_test,
    dropId: row.drop_id,
    deliveryFee: row.delivery_fee,
    handOver: isDelivery(row) && needsHandOver(row, new Map([[orderId, lines]]), handOverGoods(env, 'orders.get')),
  };
}

/** Every order with a due date, in the shape the calendar and routes use. */
export function calendarOrders(env: ShopEnv, action: string): CalendarOrder[] {
  const read = verifiedOrders(env);
  logSkipped(env, action, read);
  const items = itemsByOrder(env);
  return read.rows.flatMap((row) => {
    // Test orders stay off the calendar and routes (TEST-01).
    if (!row.due_date || row.is_test || !fullyPaid(row.total, row.amount_paid ?? 0)) return [];
    return [
      {
        orderId: row.order_id,
        orderNumber: row.order_number,
        status: row.status,
        customerName: row.customer_name,
        dueDate: row.due_date,
        dueTime: row.due_time || null,
        fulfillment: row.fulfillment === 'delivery' || row.fulfillment === 'shipping' ? row.fulfillment : 'pickup',
        address: row.address,
        dropId: row.drop_id,
        items: (items.get(row.order_id) ?? []).map((item) =>
          itemText({
            qty: item.qty ?? 0,
            goodName: item.good_name,
            variant: item.variant,
          }),
        ),
      },
    ];
  });
}
