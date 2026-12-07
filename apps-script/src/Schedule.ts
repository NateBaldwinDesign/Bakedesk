/** `schedule.get`: one month of the admin Schedule (plan Section 8). */
import { z } from 'zod';
import { dateInTimezone } from '../../src/logic/availability';
import { scheduleGetPayload, type ScheduleData } from '../../src/logic/scheduleContracts';
import { boolCell, intCell, textCell } from '../../src/logic/sheetCells';
import type { AvailabilityRules } from '../../src/logic/model';
import type { ShopEnv } from './Env';
import { readSettings } from './Settings';
import { listBlocked } from './SetupData';
import { logSkipped, parsePayload, readTable } from './Table';

// Only the two cells the count needs, so a damaged price elsewhere in the row doesn't hide an order.
const orderDayRow = z.object({
  due_date: textCell,
  status: textCell,
  is_test: z.string().optional().transform((text) => boolCell.safeParse(text ?? '').data ?? false),
});

/** Orders due on each day of `month` (YYYY-MM). Canceled and test orders free their day, as in availability.ts. */
function countOrders(env: ShopEnv, month: string): Record<string, number> {
  const read = readTable(env, 'Orders', orderDayRow);
  logSkipped(env, 'schedule.get', read);
  const counts: Record<string, number> = {};
  for (const row of read.rows) {
    if (row.is_test || row.status.toLowerCase() === 'canceled' || !row.due_date.startsWith(`${month}-`)) continue;
    counts[row.due_date] = (counts[row.due_date] ?? 0) + 1;
  }
  return counts;
}

const settingNumber = (text: string | undefined, fallback: number) => intCell.safeParse(text ?? '').data ?? fallback;

/** Today in the shop's time zone, YYYY-MM-DD. */
export const shopToday = (env: ShopEnv, settings: Record<string, string>): string =>
  dateInTimezone(env.now(), settings.timezone?.trim() || env.timezone());

/** The availability settings and blocked dates, as the shared availability logic reads them. */
export function readRules(env: ShopEnv, settings: Record<string, string>): AvailabilityRules {
  const maxOrders = intCell.safeParse(settings.max_orders_per_day ?? '').data ?? null;
  return {
    paused: boolCell.safeParse(settings.paused ?? '').data ?? false,
    maxOrdersPerDay: maxOrders !== null && maxOrders > 0 ? maxOrders : null,
    leadTimeDays: settingNumber(settings.lead_time_days, 0),
    bookingHorizonMonths: settingNumber(settings.booking_horizon_months, 3),
    blockedDates: listBlocked(env).blockedDates.map((blocked) => blocked.date),
  };
}

export function getSchedule(payload: unknown, env: ShopEnv): ScheduleData {
  const { month } = parsePayload(scheduleGetPayload, payload);
  const settings = readSettings(env);
  return {
    today: shopToday(env, settings),
    ...readRules(env, settings),
    blockedDates: listBlocked(env).blockedDates,
    orderCounts: countOrders(env, month),
  };
}
