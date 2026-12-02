/** Owner alerts (plan Section 10.3, P6-T01): what the Alerts screen saves and what a test alert reports. */
import { z } from 'zod';
import { siteUrlField } from './orderContracts';

export const alertsSavePayload = z.object({
  emailOn: z.boolean(),
  /** Where this site lives, so alerts can link to the order. */
  siteUrl: siteUrlField,
  /** Customer reminders (P6-T02). Left out keeps the saved choice. */
  reminderBalance: z.boolean().optional(),
  reminderPickup: z.boolean().optional(),
  /** Sold-out alerts (BK-06). Left out keeps the saved choice. */
  soldOut: z.boolean().optional(),
});
export type AlertsSaveInput = z.infer<typeof alertsSavePayload>;

export const ALERT_EMAIL_RESULTS = ['off', 'sent', 'limit', 'failed'] as const;

export const alertsTestDataSchema = z.object({
  email: z.enum(ALERT_EMAIL_RESULTS),
});
export type AlertsTestData = z.infer<typeof alertsTestDataSchema>;

/** emails.test (EM-01): a sample invoice email sent to the owner with the saved email settings. */
export const emailsTestDataSchema = z.object({ email: z.enum(['sent', 'limit', 'failed']) });
export type EmailsTestData = z.infer<typeof emailsTestDataSchema>;
