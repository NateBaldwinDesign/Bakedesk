/**
 * Requests and replies for `orders.list` and `orders.get`, the admin Orders list and order detail
 * (plan Sections 6 and 8). Kept apart from contracts.ts so pages that don't use them don't download them (D-033).
 */
import { z } from 'zod';
import { ORDER_STATUSES } from './model';

/** The Orders list segments: Requests, Open, Complete and All. */
export const ORDER_VIEWS = ['requests', 'open', 'complete', 'all'] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

/** The most orders one list reply holds; a search finds the rest. */
export const ORDER_LIST_LIMIT = 200;

export const ordersListPayload = z.object({
  view: z.enum(ORDER_VIEWS).default('open'),
  /** Part of a name, phone number or order number. */
  search: z.string().trim().max(100, 'Keep the search under 100 characters.').default(''),
});

const cents = z.number().int();

export const orderSummarySchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  status: z.enum(ORDER_STATUSES),
  customerName: z.string(),
  /** Null when the Sheet has no due date for the order. */
  dueDate: z.string().nullable(),
  dueTime: z.string().nullable(),
  /** For example "2 × Chocolate Chip +1". */
  itemSummary: z.string(),
  /** Null until every line has a price. */
  total: cents.nullable(),
  balanceDue: cents.nullable(),
  /** The customer tapped 'I sent payment'. */
  customerMarkedPaid: z.boolean(),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const ordersListDataSchema = z.object({
  orders: z.array(orderSummarySchema),
  /** Requests waiting for the baker, whatever the segment or search. */
  requestCount: z.number().int(),
  /** More orders matched than ORDER_LIST_LIMIT. */
  truncated: z.boolean(),
  /** Plain-English notes about Orders rows the script couldn't read. */
  problems: z.array(z.string()),
});
export type OrdersListData = z.infer<typeof ordersListDataSchema>;

export const ordersGetPayload = z.object({
  orderId: z.string().trim().min(1, 'Choose an order.').max(64),
});

export const orderDetailSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  status: z.enum(ORDER_STATUSES),
  source: z.string(),
  customerName: z.string(),
  customerEmail: z.string(),
  customerPhone: z.string(),
  dueDate: z.string().nullable(),
  dueTime: z.string().nullable(),
  fulfillment: z.string(),
  address: z.string(),
  /** The order-form answers, in the order they were asked. */
  answers: z.array(z.object({ label: z.string(), value: z.string() })),
  customerNotes: z.string(),
  internalNotes: z.string(),
  /** How many inspiration photos the customer sent. */
  photoCount: z.number().int(),
  lines: z.array(
    z.object({
      lineNo: z.number().int(),
      goodName: z.string(),
      variant: z.string(),
      qty: z.number().int(),
      unitPrice: cents.nullable(),
      lineTotal: cents.nullable(),
      itemNote: z.string(),
    }),
  ),
  subtotal: cents.nullable(),
  adjustments: z.array(z.object({ name: z.string(), kind: z.enum(['tax', 'fee', 'discount']), amount: cents })),
  total: cents.nullable(),
  depositRequired: cents.nullable(),
  amountPaid: cents,
  balanceDue: cents.nullable(),
  payments: z.array(
    z.object({ paymentId: z.string(), date: z.string().nullable(), amount: cents, method: z.string(), note: z.string() }),
  ),
  invoiceSentAt: z.string(),
  customerMarkedPaidAt: z.string(),
});
export type OrderDetail = z.infer<typeof orderDetailSchema>;

/** "2 × Chocolate Chip +1": the first line and how many more (plan Section 8, Orders list). */
export function itemSummary(lines: readonly { qty: number; goodName: string }[]): string {
  const [first, ...rest] = lines;
  if (!first) return 'No items yet';
  const more = rest.length > 0 ? ` +${rest.length}` : '';
  return `${first.qty} × ${first.goodName}${more}`;
}
