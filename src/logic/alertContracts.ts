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
});
export type AlertsSaveInput = z.infer<typeof alertsSavePayload>;

export const ALERT_EMAIL_RESULTS = ['off', 'sent', 'limit', 'failed'] as const;
export const ALERT_PUSH_RESULTS = ['off', 'sent', 'failed'] as const;

export const alertsTestDataSchema = z.object({
  email: z.enum(ALERT_EMAIL_RESULTS),
  push: z.enum(ALERT_PUSH_RESULTS),
});
export type AlertsTestData = z.infer<typeof alertsTestDataSchema>;
