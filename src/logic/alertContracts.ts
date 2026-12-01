/** Owner alerts (plan Section 10.3, P6-T01): what the Alerts screen saves and what a test alert reports. */
import { z } from 'zod';
import { siteUrlField } from './orderContracts';

export const PUSH_PROVIDERS = ['none', 'ntfy'] as const;
export type PushProvider = (typeof PUSH_PROVIDERS)[number];

export const alertsSavePayload = z.object({
  emailOn: z.boolean(),
  push: z.enum(PUSH_PROVIDERS),
  /** Where this site lives, so alerts can link to the order. */
  siteUrl: siteUrlField,
  /** From the owner's free ntfy.sh account. Left out keeps the saved one; blank removes it. */
  ntfyToken: z
    .string()
    .trim()
    .regex(/^(tk_[A-Za-z0-9]{20,60})?$/, 'That doesn’t look like an ntfy access token. It starts with tk_.')
    .optional(),
  /** Customer reminders (P6-T02). Left out keeps the saved choice. */
  reminderBalance: z.boolean().optional(),
  reminderPickup: z.boolean().optional(),
});
export type AlertsSaveInput = z.infer<typeof alertsSavePayload>;

export const ALERT_EMAIL_RESULTS = ['off', 'sent', 'limit', 'failed'] as const;
export const ALERT_PUSH_RESULTS = ['off', 'sent', 'failed'] as const;

export const alertsTestDataSchema = z.object({
  email: z.enum(ALERT_EMAIL_RESULTS),
  push: z.enum(ALERT_PUSH_RESULTS),
  /** What ntfy said when a phone alert didn't send. */
  pushProblem: z.string().optional(),
});
export type AlertsTestData = z.infer<typeof alertsTestDataSchema>;
