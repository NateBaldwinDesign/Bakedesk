/**
 * Request and reply for `reports.orders`, the orders behind the Print Center (plan Section 9).
 * Kept apart from contracts.ts so only the Bake & print tab downloads it (D-033).
 */
import { z } from 'zod';
import { orderSchema } from './model';

/** The longest date range one report covers. */
export const REPORT_MAX_DAYS = 92;

const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-19.');
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

export const reportsOrdersPayload = z
  .object({ from: dateText, to: dateText })
  .refine(({ from, to }) => from <= to, { message: 'The start date must come before the end date.' })
  .refine(({ from, to }) => dayNumber(to) - dayNumber(from) < REPORT_MAX_DAYS, {
    message: `Pick ${REPORT_MAX_DAYS} days or fewer.`,
  });
/** One drop's orders, whatever their dates (NAV-DROPS-01). */
export const reportsDropPayload = z.object({ dropId: z.string().trim().min(1, 'Choose a drop.').max(64) });
export type ReportsOrdersPayload = z.infer<typeof reportsOrdersPayload>;

export const printOrderSchema = orderSchema.extend({
  /** Order-form answers, labeled with each question's print label. */
  answers: z.array(z.object({ label: z.string(), value: z.string() })),
});
export type PrintOrder = z.infer<typeof printOrderSchema>;

export const reportsOrdersDataSchema = z.object({
  /** Every order due in the range except canceled ones; the Print Center picks statuses itself. */
  orders: z.array(printOrderSchema),
  /** Orders whose rows couldn't be read, so the baker knows the report may be missing some. */
  problems: z.array(z.string()),
});
export type ReportsOrdersData = z.infer<typeof reportsOrdersDataSchema>;
