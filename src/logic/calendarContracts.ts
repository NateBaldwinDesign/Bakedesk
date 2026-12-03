/** Google Calendar sync (CAL-01): what the Google Calendar screen reads and saves. */
import { z } from 'zod';
import { siteUrlField } from './orderContracts';

/** `bakedesk`: a separate calendar called BakeDesk. `main`: the baker's main calendar. */
export const CALENDAR_TARGETS = ['bakedesk', 'main'] as const;
export type CalendarTarget = (typeof CALENDAR_TARGETS)[number];

export const calendarDataSchema = z.object({
  on: z.boolean(),
  target: z.enum(CALENDAR_TARGETS),
  /** When BakeDesk last brought the calendar up to date (ISO time), or ''. */
  syncedAt: z.string(),
});
export type CalendarData = z.infer<typeof calendarDataSchema>;

export const calendarSavePayload = z.object({
  on: z.boolean(),
  target: z.enum(CALENDAR_TARGETS),
  /** Where this site lives, so events can link back to the order. */
  siteUrl: siteUrlField,
});
export type CalendarSaveInput = z.infer<typeof calendarSavePayload>;

/** calendar.save and calendar.sync: the saved choices and how many events changed. */
export const calendarSyncDataSchema = calendarDataSchema.extend({
  added: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
  /** True when there were more changes than one sync makes; the rest happen next time. */
  more: z.boolean(),
});
export type CalendarSyncData = z.infer<typeof calendarSyncDataSchema>;
