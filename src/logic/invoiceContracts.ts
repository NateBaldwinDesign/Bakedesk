/** Requests and replies for the customer's private order page (plan Section 10.2, P5-T03, D-060). */
import { z } from 'zod';
import { dropThemeSchema, INVOICE_TOKEN, shopThemeSchema } from './contracts';
import { ORDER_STATUSES } from './model';
import { shopHeaderSchema } from './headerLogo';
import { LINK_METHODS } from './invoice';
import { PAYMENT_METHODS } from './orderContracts';

export { INVOICE_TOKEN };

const tokenPayload = z.object({ token: z.string().regex(INVOICE_TOKEN, 'We couldn’t find that order.') });

export const invoiceGetPayload = tokenPayload.extend({
  /** Set by the checkout right after ordering (PAY-CHECKOUT-03), so it doesn't count as the customer opening the invoice. */
  checkout: z.boolean().optional(),
});
export const invoiceCancelPayload = tokenPayload;
export const invoiceMarkSentPayload = tokenPayload.extend({
  method: z.enum(PAYMENT_METHODS),
  note: z.string().trim().max(300, 'Keep the note under 300 characters.').default(''),
});

const cents = z.number().int();

export const invoiceDataSchema = z.object({
  shop: z.object({
    name: z.string(),
    logoUrl: z.string(),
    contactEmail: z.string(),
    contactPhone: z.string(),
    /** The storefront's header logo and name setting, so the order page matches it (INV-HEADER-01). */
    ...shopHeaderSchema.shape,
    /** Email Logo position; older scripts leave it out and the invoice stays left-aligned. */
    headerLogoAlign: z.enum(['left', 'center']).optional(),
  }),
  theme: shopThemeSchema,
  /** The open drop's own colors and its last order day, while one is open with colors (DR-02). */
  dropTheme: dropThemeSchema.nullable().default(null),
  order: z.object({
    orderNumber: z.string(),
    status: z.enum(ORDER_STATUSES),
    customerName: z.string(),
    dueDate: z.string().nullable(),
    dueTime: z.string().nullable(),
    /** The order's time, or its drop's pickup times; blank for none. Older scripts leave them out (DROP-PICKUP-01). */
    pickupFrom: z.string().optional(),
    pickupUntil: z.string().optional(),
    fulfillment: z.string(),
    /** The delivery address, or the shop's pickup address once a pickup order is paid in full; blank otherwise (DELIVERY-01). */
    place: z.string(),
    /** How to pick up, with the same rule as the pickup address. Older scripts leave it out. */
    pickupInstructions: z.string().optional(),
    lines: z.array(
      z.object({
        goodName: z.string(),
        variant: z.string(),
        qty: z.number().int(),
        lineTotal: cents.nullable(),
        itemNote: z.string(),
        /** On an add-on line, the line number of its good (ADDON-01). Older scripts don't send it. */
        addOnFor: z.number().int().nullable().optional(),
      }),
    ),
    subtotal: cents.nullable(),
    adjustments: z.array(z.object({ name: z.string(), amount: cents })),
    total: cents.nullable(),
    depositRequired: cents.nullable(),
    amountPaid: cents,
    balanceDue: cents.nullable(),
    paymentDueDate: z.iso.date().nullable().optional(),
    paymentOverdue: z.boolean().optional(),
    /** Positive priced submissions issue immediately; unpriced/zero and legacy unsent orders wait for pricing. */
    invoiceSent: z.boolean(),
    customerMarkedPaid: z.boolean(),
    canceledByCustomer: z.boolean(),
  }),
  payments: z.array(z.object({ date: z.string().nullable(), amount: cents })),
  /** What to pay now; null when nothing is asked for yet. */
  amountDue: cents.nullable(),
  /** Only the methods the baker set up, and only once the invoice is sent and something is due. */
  paymentMethods: z.array(z.object({ method: z.enum(LINK_METHODS), handle: z.string() })),
  /** The baker's payment notes, sent with the payment methods. Scripts before 0.23.0 leave it out. */
  paymentNotes: z.string().default(''),
  /** How to pay in cash, when the baker takes it; sent like the payment methods. Scripts before 0.82.0 leave it out (PAY-CASH-01). */
  cashNote: z.string().default(''),
  /** The payment links again as a way to tip, only for a complete order (DELIVERY-01). Older scripts leave it out. */
  tipMethods: z.array(z.object({ method: z.enum(LINK_METHODS), handle: z.string() })).optional(),
  canCancel: z.boolean(),
});
export type InvoiceData = z.infer<typeof invoiceDataSchema>;
