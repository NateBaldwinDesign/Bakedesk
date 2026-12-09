/**
 * Messages to order (BK-03, D-083): a short note a customer sends from the storefront to ask about a good that
 * isn't open for ordering. Saved on the Messages tab; the baker reads them on Settings > Messages.
 */
import { z } from 'zod';
import { looksLikeEmail, phoneDigits, SUBMIT_LIMITS } from './storefrontContracts';

export const MESSAGE_MAX = 1000;

export const messageSendPayload = z
  .object({
    /** The good the customer asked about; blank for a general message. */
    goodId: z.string().trim().max(64),
    name: z.string().trim().min(1, 'Please add your name.').max(SUBMIT_LIMITS.name),
    email: z
      .string()
      .trim()
      .max(SUBMIT_LIMITS.email)
      .refine((value) => value === '' || looksLikeEmail(value), 'Please use an email address like you@example.com.'),
    phone: z.string().trim().max(SUBMIT_LIMITS.phone),
    message: z.string().trim().min(1, 'Please write your message.').max(MESSAGE_MAX),
    /** The hidden honeypot field; people never see it, so it stays blank. */
    website: z.string().max(500),
    /** How long the form was open, in milliseconds. */
    elapsedMs: z.number().nonnegative(),
  })
  .refine((input) => input.email !== '' || phoneDigits(input.phone).length >= 7, 'Please add an email or a phone number.');
export type MessageSendInput = z.infer<typeof messageSendPayload>;

export const messageSendDataSchema = z.object({ sent: z.boolean() });

export const shopMessageSchema = z.object({
  messageId: z.string(),
  goodId: z.string(),
  goodName: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  message: z.string(),
  answered: z.boolean(),
  /** Older scripts omit this field; those messages are active. */
  archived: z.boolean().optional(),
  createdAt: z.string(),
});
export type ShopMessage = z.infer<typeof shopMessageSchema>;

export const messagesListDataSchema = z.object({ messages: z.array(shopMessageSchema) });
export type MessagesListData = z.infer<typeof messagesListDataSchema>;

export const messagesAnswerPayload = z.object({ messageId: z.string().min(1).max(64), answered: z.boolean() });
export const messagesDeletePayload = z.object({ messageId: z.string().trim().min(1).max(64) });
export const messagesArchivePayload = messagesDeletePayload.extend({ archived: z.boolean() });
