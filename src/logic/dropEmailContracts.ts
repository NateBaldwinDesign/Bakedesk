/** Emailing a drop's customers by hand (DROP-PICKUP-01): `drops.recipients` and `drops.emailCustomers`. */
import { z } from 'zod';
import { siteUrlField } from './contracts';
import { DROP_EMAIL_KINDS } from './email';
import { EMAIL_RESULTS } from './orderContracts';

export const DROP_EMAIL_LIMITS = { message: 1000, orders: 200 } as const;

const dropIdField = z.string().trim().min(1).max(64);

export const dropsRecipientsPayload = z.object({ dropId: dropIdField });

export const dropRecipientSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  customerName: z.string(),
  /** False when the order has no email address, so the baker can text or call instead. */
  hasEmail: z.boolean(),
  dueDate: z.string(),
  dueTime: z.string().nullable(),
  delivery: z.boolean(),
  /** When each email last went out, or ''. */
  reminderSentAt: z.string(),
  readySentAt: z.string(),
});
export type DropRecipient = z.infer<typeof dropRecipientSchema>;

export const dropsRecipientsDataSchema = z.object({ recipients: z.array(dropRecipientSchema), today: z.string() });
export type DropsRecipientsData = z.infer<typeof dropsRecipientsDataSchema>;

export const dropsEmailCustomersPayload = z
  .object({
    dropId: dropIdField,
    orderIds: z
      .array(z.string().trim().min(1).max(64))
      .min(1, 'Choose at least one customer.')
      .max(DROP_EMAIL_LIMITS.orders, `Send to ${DROP_EMAIL_LIMITS.orders} orders or fewer at a time.`)
      .refine((ids) => new Set(ids).size === ids.length, 'An order is on the list twice.'),
    kind: z.enum(DROP_EMAIL_KINDS),
    message: z.string().trim().max(DROP_EMAIL_LIMITS.message, `Keep the message to ${DROP_EMAIL_LIMITS.message} characters or fewer.`),
    siteUrl: siteUrlField.refine((url) => url !== '', 'The site address is missing. Reload the app and try again.'),
    /** Made once per confirmation, so a repeated request never emails anyone twice. */
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  })
  .refine((input) => input.kind !== 'message' || input.message !== '', { message: 'Write a message first.', path: ['message'] });
export type DropsEmailCustomersInput = z.input<typeof dropsEmailCustomersPayload>;

export const dropsEmailCustomersDataSchema = z.object({
  results: z.array(z.object({ orderId: z.string(), email: z.enum(EMAIL_RESULTS) })),
});
export type DropsEmailCustomersData = z.infer<typeof dropsEmailCustomersDataSchema>;
