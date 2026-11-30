/**
 * Request and reply for `schedule.get`, the admin Schedule's month view (plan Section 8). Kept apart from
 * contracts.ts so pages that don't use it don't download it (D-033).
 */
import { z } from 'zod';
import { blockedDateSchema } from './setupContracts';

export const scheduleGetPayload = z.object({
  /** The month to count orders for, like 2026-12. */
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12.'),
});

export const scheduleDataSchema = z.object({
  /** Today in the shop's time zone. */
  today: z.string(),
  paused: z.boolean(),
  /** Null when there is no daily limit. */
  maxOrdersPerDay: z.number().int().nullable(),
  leadTimeDays: z.number().int(),
  bookingHorizonMonths: z.number().int(),
  blockedDates: z.array(blockedDateSchema),
  /** Orders due on each day of the month that has any; canceled orders aren't counted. */
  orderCounts: z.record(z.string(), z.number().int()),
});
export type ScheduleData = z.infer<typeof scheduleDataSchema>;
