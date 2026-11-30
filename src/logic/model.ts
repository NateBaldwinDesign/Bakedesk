/**
 * The shop's data as the shared logic sees it (plan Section 4), already read from the Sheet:
 * money in integer cents, dates as YYYY-MM-DD, times as HH:MM. The logic files import only the
 * types, so these schemas reach the site only where something really validates with them.
 */
import { z } from 'zod';

export const ORDER_STATUSES = ['Request', 'Pending Deposit', 'Confirmed', 'Paid', 'Complete', 'Canceled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
/** What the Orders list and the print reports show by default (plan Section 4, status model). */
export const OPEN_STATUSES: readonly OrderStatus[] = ['Pending Deposit', 'Confirmed', 'Paid'];

const cents = z.number().int();
const count = z.number().int().nonnegative();
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeText = z.string().regex(/^\d{2}:\d{2}$/);

export const optionGroupSchema = z.object({
  name: z.string(),
  required: z.boolean(),
  choices: z.array(z.object({ label: z.string(), priceChange: cents })),
});
export type OptionGroup = z.infer<typeof optionGroupSchema>;

export const categorySchema = z.object({ categoryId: z.string(), name: z.string(), sort: z.number() });
export type Category = z.infer<typeof categorySchema>;

export const goodSchema = z.object({
  goodId: z.string(),
  name: z.string(),
  categoryId: z.string(),
  status: z.enum(['Active', 'Hidden', 'Archived']),
  sellable: z.boolean(),
  priceType: z.enum(['fixed', 'variable', 'none']),
  price: cents.nullable(),
  unitLabel: z.string(),
  piecesPerUnit: count.nullable(),
  minQty: count.nullable(),
  maxQty: count.nullable(),
  qtyStep: z.number().int().positive().nullable(),
  options: z.array(optionGroupSchema),
  /** Only these dates when not empty. */
  availableDates: z.array(dateText),
  /** Only these weekdays when not empty; 0 is Sunday. */
  availableWeekdays: z.array(z.number().int().min(0).max(6)),
  stockMode: z.enum(['none', 'total', 'per_date']),
  stock: count.nullable(),
});
export type Good = z.infer<typeof goodSchema>;

export const orderLineSchema = z.object({
  /** Null for a custom one-off line. */
  goodId: z.string().nullable(),
  goodName: z.string(),
  variant: z.string(),
  qty: count,
  /** Null until the baker prices a variable-price good. */
  unitPrice: cents.nullable(),
  itemNote: z.string(),
});
export type OrderLine = z.infer<typeof orderLineSchema>;

export const orderSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  status: z.enum(ORDER_STATUSES),
  customerName: z.string(),
  customerPhone: z.string(),
  dueDate: dateText,
  dueTime: timeText.nullable(),
  fulfillment: z.enum(['pickup', 'delivery', 'shipping']),
  address: z.string(),
  customerNotes: z.string(),
  internalNotes: z.string(),
  total: cents.nullable(),
  amountPaid: cents,
  lines: z.array(orderLineSchema),
});
export type Order = z.infer<typeof orderSchema>;

export const adjustmentSchema = z.object({
  name: z.string(),
  kind: z.enum(['tax', 'fee', 'discount']),
  mode: z.enum(['flat', 'percent']),
  /** Cents when flat; a percent such as 8.25 when percent. */
  amount: z.number().nonnegative(),
  /** Fees only: whether tax applies to this fee. */
  taxable: z.boolean(),
});
export type Adjustment = z.infer<typeof adjustmentSchema>;

export const depositRuleSchema = z.object({
  mode: z.enum(['percent', 'flat', 'none']),
  /** A percent when mode is percent; cents when flat. */
  value: z.number().nonnegative(),
});
export type DepositRule = z.infer<typeof depositRuleSchema>;

export const availabilityRulesSchema = z.object({
  paused: z.boolean(),
  leadTimeDays: count,
  maxOrdersPerDay: count.nullable(),
  bookingHorizonMonths: count,
  blockedDates: z.array(dateText),
});
export type AvailabilityRules = z.infer<typeof availabilityRulesSchema>;

/** The Section 9.5 test shop (`tests/fixtures/seed.json`). */
export const seedSchema = z.object({
  categories: z.array(categorySchema),
  goods: z.array(goodSchema),
  deposit: depositRuleSchema,
  adjustments: z.array(adjustmentSchema),
  orders: z.array(orderSchema),
});
