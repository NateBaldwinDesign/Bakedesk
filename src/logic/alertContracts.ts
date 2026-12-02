/** Owner alerts (plan Section 10.3, P6-T01): what the Alerts screen saves and what a test alert reports. */
import { z } from 'zod';
import { siteUrlField } from './orderContracts';

export const PUSH_PROVIDERS = ['none', 'telegram'] as const;
export type PushProvider = (typeof PUSH_PROVIDERS)[number];

/** Blank, or a bot token as @BotFather sends it: the bot's number, a colon and a long secret. */
export const TELEGRAM_TOKEN_PATTERN = /^(\d{6,12}:[A-Za-z0-9_-]{30,50})?$/;

export const alertsSavePayload = z.object({
  emailOn: z.boolean(),
  push: z.enum(PUSH_PROVIDERS),
  /** Where this site lives, so alerts can link to the order. */
  siteUrl: siteUrlField,
  /** The owner's Telegram bot token from @BotFather (P6-T03). Left out keeps the saved one; blank removes it. */
  telegramToken: z
    .string()
    .trim()
    .regex(TELEGRAM_TOKEN_PATTERN, 'That doesn’t look like a Telegram bot token. BotFather sends one like 123456789:AAH…')
    .optional(),
  /** Customer reminders (P6-T02). Left out keeps the saved choice. */
  reminderBalance: z.boolean().optional(),
  reminderPickup: z.boolean().optional(),
  /** Sold-out alerts (BK-06). Left out keeps the saved choice. */
  soldOut: z.boolean().optional(),
});
export type AlertsSaveInput = z.infer<typeof alertsSavePayload>;

export const ALERT_EMAIL_RESULTS = ['off', 'sent', 'limit', 'failed'] as const;
export const ALERT_PUSH_RESULTS = ['off', 'sent', 'failed'] as const;

export const alertsTestDataSchema = z.object({
  email: z.enum(ALERT_EMAIL_RESULTS),
  push: z.enum(ALERT_PUSH_RESULTS),
  /** What Telegram said when a phone alert didn't send. */
  pushProblem: z.string().optional(),
});
export type AlertsTestData = z.infer<typeof alertsTestDataSchema>;

/** alerts.connectTelegram: who messaged the bot, or null when nobody has in the last 24 hours. */
export const alertsConnectDataSchema = z.object({ name: z.string().nullable() });
export type AlertsConnectData = z.infer<typeof alertsConnectDataSchema>;
