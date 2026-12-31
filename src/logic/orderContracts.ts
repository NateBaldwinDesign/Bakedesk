/**
 * Requests and replies for `orders.list` and `orders.get`, the admin Orders list and order detail
 * (plan Sections 6 and 8). Kept apart from contracts.ts so pages that don't use them don't download them (D-033).
 */
import { DELIVERY_LIMITS } from './delivery';
import { z } from 'zod';
import type { DateProblem, GoodProblem } from './availability';
import { availabilityRulesSchema, depositRuleSchema, goodSchema, ORDER_STATUSES, type AvailabilityRules } from './model';
import { REMINDER_KINDS } from './reminders';
import { GOOD_KINDS, GOOD_STATUSES, MAX_ADDON_OPTIONS } from './goodsContracts';
import { goodOptionSchema } from './goodOptions';
import { siteUrlField } from './contracts';

/** The Orders list segments: Requests, Open, Complete and All. */
export const ORDER_VIEWS = ['requests', 'open', 'complete', 'all'] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

/** The most orders one list reply holds; a search finds the rest. */
export const ORDER_LIST_LIMIT = 200;

export const ordersListPayload = z.object({
  view: z.enum(ORDER_VIEWS).default('open'),
  /** Part of a name, phone number or order number. */
  search: z.string().trim().max(100, 'Keep the search under 100 characters.').default(''),
  /** Leave out for every drop; null lists orders without a drop; a drop ID lists that drop's orders (NAV-DROPS-01). */
  dropId: z.string().trim().max(64).nullable().optional(),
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
  paymentDueDate: z.iso.date().nullable().optional(),
  paymentOverdue: z.boolean().optional(),
  /** The customer tapped 'I sent payment'. */
  customerMarkedPaid: z.boolean(),
  /** The customer canceled it from their order page (D-060). Older scripts don't send it. */
  canceledByCustomer: z.boolean().default(false),
  /** Reminders due today that can't be emailed (no email on file), so the baker texts instead. Older scripts don't send it. */
  needsReminder: z.array(z.enum(REMINDER_KINDS)).default([]),
  /** Delivered to the customer, so it has a stop on the day's route (CAL-02). Older scripts don't send it. */
  delivery: z.boolean().default(false),
  /** A test order from the test link (TEST-01). Older scripts don't send it. */
  isTest: z.boolean().optional(),
  /** The delivery fee in cents, also a line in `adjustments` (DELIVERY-01). Older scripts leave it out. */
  deliveryFee: cents.nullable().optional(),
  /** The order has a good that must be handed to someone in person. */
  handOver: z.boolean().optional(),
  /** The drop this order belongs to; empty for older orders. Older scripts don't send it. */
  dropId: z.string().default(''),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const ordersListDataSchema = z.object({
  orders: z.array(orderSummarySchema),
  /** Requests waiting for the baker, whatever the segment or search. */
  requestCount: z.number().int(),
  overdueCount: z.number().int().optional(),
  /** Requests and overdue orders in the chosen drop; only sent when the list asks for one drop (or none). */
  dropRequestCount: z.number().int().optional(),
  dropOverdueCount: z.number().int().optional(),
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
  /** Links to the inspiration photos the customer sent. */
  photoUrls: z.array(z.string()),
  lines: z.array(
    z.object({
      lineNo: z.number().int(),
      /** Null for a custom one-off line. */
      goodId: z.string().nullable(),
      goodName: z.string(),
      variant: z.string(),
      qty: z.number().int(),
      unitPrice: cents.nullable(),
      lineTotal: cents.nullable(),
      itemNote: z.string(),
      /** On an add-on line, the line number of its good (ADDON-01). Older scripts don't send it. */
      addOnFor: z.number().int().nullable().optional(),
    }),
  ),
  subtotal: cents.nullable(),
  adjustments: z.array(z.object({ name: z.string(), kind: z.enum(['tax', 'fee', 'discount']), amount: cents })),
  total: cents.nullable(),
  depositRequired: cents.nullable(),
  amountPaid: cents,
  balanceDue: cents.nullable(),
  paymentDueDate: z.iso.date().nullable().optional(),
  paymentOverdue: z.boolean().optional(),
  payments: z.array(
    z.object({ paymentId: z.string(), date: z.string().nullable(), amount: cents, method: z.string(), note: z.string() }),
  ),
  invoiceSentAt: z.string(),
  customerMarkedPaidAt: z.string(),
  canceledByCustomerAt: z.string().default(''),
  /** The private order link code; blank for older orders until their invoice is sent. */
  invoiceToken: z.string().default(''),
  needsReminder: z.array(z.enum(REMINDER_KINDS)).default([]),
  /** A test order from the test link (TEST-01). Older scripts don't send it. */
  isTest: z.boolean().optional(),
  /** The delivery fee in cents, also a line in `adjustments` (DELIVERY-01). Older scripts leave it out. */
  deliveryFee: cents.nullable().optional(),
  /** The order has a good that must be handed to someone in person. */
  handOver: z.boolean().optional(),
  /** The drop this order belongs to; empty for older orders. Older scripts don't send it. */
  dropId: z.string().default(''),
});
export type OrderDetail = z.infer<typeof orderDetailSchema>;

/** "2 × Chocolate Chip +1": the first line and how many more goods (plan Section 8, Orders list). Add-on lines aren't counted. */
export function itemSummary(lines: readonly { qty: number; goodName: string; addOnFor?: number | null }[]): string {
  const [first, ...rest] = lines.filter((line) => !line.addOnFor);
  if (!first) return 'No items yet';
  const more = rest.length > 0 ? ` +${rest.length}` : '';
  return `${first.qty} × ${first.goodName}${more}`;
}

/** orders.markReminded: the baker texted the reminders the order needs today (P6-T02). */
export const ordersMarkRemindedPayload = ordersGetPayload;
export const ordersMarkRemindedDataSchema = z.object({ needsReminder: z.array(z.enum(REMINDER_KINDS)) });
export type OrdersMarkRemindedData = z.infer<typeof ordersMarkRemindedDataSchema>;

/* ---------- The order editor: orders.editorData and orders.save (P3-T02 part 2) ---------- */

export const ordersEditorDataPayload = z.object({
  /** The order being edited, so it doesn't count against its own day. Blank for a new order. */
  orderId: z.string().trim().max(64).default(''),
});

export const QUESTION_TYPES = ['choice', 'text', 'longtext', 'number', 'date'] as const;

/**
 * An order-form question. `scope` says when it's asked: on every order, or only when the order has one of the
 * goods or categories in `scopeIds` (plan Section 4, `FormQuestions`; P5-T02).
 */
export const formQuestionSchema = z.object({
  questionId: z.string(),
  label: z.string(),
  type: z.enum(QUESTION_TYPES),
  options: z.array(z.string()),
  required: z.boolean(),
  scope: z.enum(['all', 'good', 'category']).default('all'),
  scopeIds: z.array(z.string()).default([]),
});
export type FormQuestion = z.infer<typeof formQuestionSchema>;

export const editorDataSchema = z.object({
  /** Today in the shop's time zone, YYYY-MM-DD. */
  today: z.string(),
  /** Every Active good that is for sale, in Sheet order. */
  goods: z.array(goodSchema.extend({
    /** Presentation metadata is absent from older shop scripts. */
    imageUrl: z.string().optional(),
    kind: z.enum(GOOD_KINDS).optional(),
  })),
  /** Every active adjustment; `autoApply` ones start switched on for a new order. */
  adjustments: z.array(
    z.object({
      adjId: z.string(),
      name: z.string(),
      kind: z.enum(['tax', 'fee', 'discount']),
      mode: z.enum(['flat', 'percent']),
      amount: z.number().nonnegative(),
      taxable: z.boolean(),
      autoApply: z.boolean(),
    }),
  ),
  /** Active order-form questions; the editor shows the ones that fit the order's goods. */
  questions: z.array(formQuestionSchema),
  customers: z.array(z.object({ customerId: z.string(), name: z.string(), email: z.string(), phone: z.string() })),
  deposit: depositRuleSchema,
  rules: availabilityRulesSchema,
  /** Orders already due on each day from today on, not counting canceled ones or the order being edited. */
  dateCounts: z.record(z.string(), z.number().int()),
  /** Plain-English notes about Goods, Customers or FormQuestions rows the script couldn't read. */
  problems: z.array(z.string()),
  /** Every add-on that isn't Archived (ADDON-01). */
  addOns: z
    .array(z.object({ addOnId: z.string(), name: z.string(), price: cents.nullable(), status: z.enum(GOOD_STATUSES) }))
    .default([]),
  /** The add-ons each good offers, by good ID, in the baker's order. */
  addOnOptions: z.record(z.string(), z.array(z.string())).default({}),
  /** The usual delivery fee in cents, for the shop and for each drop with its own (DELIVERY-01). */
  deliveryFees: z.object({ shop: cents, drops: z.record(z.string(), cents) }).optional(),
});
export type EditorData = z.infer<typeof editorDataSchema>;

const saveLine = z
  .object({
    /** Null for a custom one-off line. */
    goodId: z.string().trim().min(1).max(64).nullable(),
    /** Custom lines only; goods keep their name from the Goods tab. */
    name: z.string().trim().max(120).default(''),
    qty: z.number().int().min(1, 'Use a quantity of 1 or more.').max(10_000, 'Use a quantity under 10,000.'),
    /** A saved choice snapshot; kept only if this order already had it. */
    variant: z.string().max(500).default(''),
    option: goodOptionSchema.optional(),
    /** Used only for custom lines and goods the baker prices by hand; fixed prices come from the Goods tab. */
    unitPrice: cents.nonnegative().max(10_000_000).nullable().default(null),
    itemNote: z.string().trim().max(500, 'Keep each item note under 500 characters.').default(''),
    /** The add-ons chosen on this good, in order; each is charged at the line's quantity (ADDON-01). */
    addOnIds: z.array(z.string().trim().min(1).max(64)).max(MAX_ADDON_OPTIONS).default([]),
  })
  .refine((line) => line.goodId !== null || line.name !== '', { message: 'Name each custom item.', path: ['name'] })
  .refine((line) => line.goodId !== null || line.addOnIds.length === 0, { message: "Custom items can't have add-ons.", path: ['addOnIds'] })
  .refine((line) => new Set(line.addOnIds).size === line.addOnIds.length, { message: 'Each add-on can be added once.', path: ['addOnIds'] });

/** How the customer paid, as written in the Payments tab's `method` column. */
export const PAYMENT_METHODS = ['venmo', 'zelle', 'cashapp', 'paypal', 'cash', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  venmo: 'Venmo',
  zelle: 'Zelle',
  cashapp: 'Cash App',
  paypal: 'PayPal',
  cash: 'Cash',
  other: 'Other',
};

/** "Cash App" for `cashapp`; anything typed by hand in the Sheet shows as written. */
export const paymentMethodLabel = (method: string): string =>
  PAYMENT_METHOD_LABELS[method.trim().toLowerCase() as PaymentMethod] ?? method;

/** New orders only: what the customer has paid so far, recorded as a payment when the order is added. */
export const PAID_SO_FAR = ['none', 'deposit', 'full'] as const;
export type PaidSoFar = (typeof PAID_SO_FAR)[number];

export { siteUrlField };

const emailFields = {
  email: z.boolean().default(false),
  siteUrl: siteUrlField.default(''),
};
const needsSiteUrl = (input: { email: boolean; siteUrl: string }) => !input.email || input.siteUrl !== '';
const SITE_URL_MISSING = { message: 'The site address is missing. Reload the app and try again.', path: ['siteUrl'] };

/** What happened to the customer email: not asked for, sent, no email on file, Gmail's daily limit, or an error. */
export const EMAIL_RESULTS = ['off', 'sent', 'noAddress', 'limit', 'failed'] as const;
export type EmailResult = (typeof EMAIL_RESULTS)[number];

export const ordersSavePayload = z.object({
  /** Leave out to add a new order, or send the ID the baker's phone made with `isNew` (D-215). */
  orderId: z.string().trim().min(1).max(64).optional(),
  /** The order is new and `orderId` was made on the phone; a resend of an order that already saved changes nothing. */
  isNew: z.boolean().optional(),
  /**
   * The drop the order belongs to; null for no drop (ORDER-ONEOFF-01). A new order must send one or the other. An edit
   * that leaves it out keeps the saved drop.
   */
  dropId: z.string().trim().min(1).max(64).nullable().optional(),
  customer: z.object({
    name: z.string().trim().min(1, 'Add the customer’s name.').max(120, 'Keep the name under 120 characters.'),
    email: z.union([z.literal(''), z.string().trim().email('Use an email address like you@example.com.').max(254)]).default(''),
    phone: z.string().trim().max(40, 'Keep the phone number under 40 characters.').default(''),
  }),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the due date.'),
  /** Omit to keep the agreed deadline; null explicitly leaves a legacy order without one. */
  paymentDueDate: z.iso.date().nullable().optional(),
  dueTime: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/, 'Use a time like 14:30.')]).default(''),
  fulfillment: z.enum(['pickup', 'delivery', 'shipping']).default('pickup'),
  address: z.string().trim().max(300, 'Keep the address under 300 characters.').default(''),
  lines: z.array(saveLine).min(1, 'Add at least one item.').max(100, 'Use 100 items or fewer.'),
  answers: z.array(z.object({ label: z.string().max(200), value: z.string().trim().max(1000) })).max(50).default([]),
  adjustmentIds: z.array(z.string().max(64)).max(50).default([]),
  /** Delivery orders only (DELIVERY-01): the fee in cents, or null for none. Left out, an edit keeps the saved fee. */
  deliveryFee: cents.nonnegative().max(DELIVERY_LIMITS.fee).nullable().optional(),
  /** Cents; null uses the shop's deposit setting. */
  depositOverride: cents.nonnegative().nullable().default(null),
  customerNotes: z.string().trim().max(5000, 'Keep notes under 5,000 characters.').default(''),
  internalNotes: z.string().trim().max(5000, 'Keep notes under 5,000 characters.').default(''),
  /** New orders only: a deposit or full payment the customer already made; ignored when editing. */
  paidSoFar: z.enum(PAID_SO_FAR).default('none'),
  paidMethod: z.enum(PAYMENT_METHODS).default('venmo'),
  /** Save even though the date or an item breaks the shop's rules. */
  override: z.boolean().default(false),
  /**
   * Email the customer: a new order gets the "Order received" email (ORDER-EMAIL-01); an edit gets the updated
   * invoice if anything they see changed (OR-04).
   */
  ...emailFields,
}).refine(needsSiteUrl, SITE_URL_MISSING);
export type OrdersSavePayload = z.input<typeof ordersSavePayload>;

export const ordersSaveDataSchema = z.object({
  /** False when there were warnings and `override` was off; nothing was written. */
  saved: z.boolean(),
  orderId: z.string(),
  orderNumber: z.string(),
  /** Plain-English reasons the order breaks the shop's rules. */
  warnings: z.array(z.string()),
  /** The updated invoice email (OR-04); scripts before 0.47.0 leave it out. */
  email: z.enum(EMAIL_RESULTS).optional(),
});
export type OrdersSaveData = z.infer<typeof ordersSaveDataSchema>;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Why the due date breaks the shop's rules, in plain words. */
export function dateProblemText(problem: DateProblem, rules: AvailabilityRules): string {
  switch (problem) {
    case 'paused':
      return 'Orders are paused right now.';
    case 'blocked':
      return 'That day is blocked on your Schedule.';
    case 'too_soon':
      return `That day is sooner than your lead time of ${plural(rules.leadTimeDays, 'day')}.`;
    case 'too_far':
      return `That day is further out than you take orders (${plural(rules.bookingHorizonMonths, 'month')}).`;
    case 'full':
      return `That day already has ${plural(rules.maxOrdersPerDay ?? 0, 'order')}, your daily limit.`;
  }
}

/** Why one item breaks its good's rules, in plain words. */
export function goodProblemText(problem: GoodProblem, good: { name: string; minQty: number | null; maxQty: number | null; qtyStep: number | null }): string {
  switch (problem) {
    case 'not_sold':
      return `${good.name} isn’t for sale right now.`;
    case 'not_on_date':
      return `${good.name} isn’t offered on that date.`;
    case 'not_on_weekday':
      return `${good.name} isn’t offered on that day of the week.`;
    case 'too_few':
      return `${good.name} has a minimum of ${good.minQty ?? 1}.`;
    case 'too_many':
      return `${good.name} has a maximum of ${good.maxQty ?? 0}.`;
    case 'wrong_step':
      return `${good.name} is sold in steps of ${good.qtyStep ?? 1}.`;
    case 'out_of_stock':
      return `${good.name} doesn’t have that many left.`;
  }
}

/* ---------- Payments and status changes: orders.addPayment and friends (P3-T03) ---------- */

const orderIdField = z.string().trim().min(1, 'Choose an order.').max(64);


export const ordersAddPaymentPayload = z.object({
  orderId: orderIdField,
  amount: cents.min(1, 'Enter an amount above $0.').max(10_000_000, 'Use an amount under $100,000.'),
  method: z.enum(PAYMENT_METHODS, { message: 'Choose how the customer paid.' }),
  /** YYYY-MM-DD; blank means today in the shop's time zone. */
  date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the payment date.')]).default(''),
  note: z.string().trim().max(500, 'Keep the note under 500 characters.').default(''),
  /** Record it even though it's more than the balance. */
  override: z.boolean().default(false),
  ...emailFields,
}).refine(needsSiteUrl, SITE_URL_MISSING);
export type OrdersAddPaymentPayload = z.input<typeof ordersAddPaymentPayload>;

export const ordersAddPaymentDataSchema = z.object({
  /** False when there were warnings and `override` was off; nothing was written. */
  saved: z.boolean(),
  status: z.enum(ORDER_STATUSES),
  warnings: z.array(z.string()),
  /** Scripts before 0.24.0 leave it out. */
  email: z.enum(EMAIL_RESULTS).optional(),
});
export type OrdersAddPaymentData = z.infer<typeof ordersAddPaymentDataSchema>;

export const ordersDeletePaymentPayload = z.object({
  orderId: orderIdField,
  paymentId: z.string().trim().min(1, 'Choose a payment.').max(64),
});

export const ordersSetStatusPayload = z.object({
  orderId: orderIdField,
  status: z.enum(ORDER_STATUSES, { message: 'Choose a status.' }),
});

export const ordersSendInvoicePayload = z.object({ orderId: orderIdField, ...emailFields }).refine(needsSiteUrl, SITE_URL_MISSING);
export type OrdersSendInvoicePayload = z.input<typeof ordersSendInvoicePayload>;

/** The order's status after a payment is removed, the status is changed or the invoice is sent. */
export const orderStatusDataSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  /** Only from orders.sendInvoice; scripts before 0.24.0 leave it out. */
  email: z.enum(EMAIL_RESULTS).optional(),
});
export type OrderStatusData = z.infer<typeof orderStatusDataSchema>;

/** The customer tapped "I sent payment" but it never arrived (OR-03). Replies with `orderStatusDataSchema`. */
export const ordersPaymentNotReceivedPayload = z.object({ orderId: orderIdField, ...emailFields }).refine(needsSiteUrl, SITE_URL_MISSING);
export type OrdersPaymentNotReceivedPayload = z.input<typeof ordersPaymentNotReceivedPayload>;

/** orders.deleteTests (TEST-01): how many test orders were removed, with their lines and payments. */
export const ordersDeleteTestsDataSchema = z.object({ deleted: z.number().int().nonnegative() });
export type OrdersDeleteTestsData = z.infer<typeof ordersDeleteTestsDataSchema>;
