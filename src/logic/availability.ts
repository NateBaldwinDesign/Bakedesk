/**
 * Which due dates and goods can be ordered (plan Section 6, availability). Pure: the caller passes
 * today's date in the shop's timezone and the orders to count. Requests reserve capacity and stock
 * as soon as they arrive; canceled orders release them. When editing an order, leave it out of `orders`.
 */
import type { AvailabilityRules, Good, Order } from './model';

const parts = (date: string) => date.split('-').map(Number) as [number, number, number];
const toText = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const [year, month, day] = parts(date);
  return toText(new Date(Date.UTC(year, month - 1, day + days)));
}

/** Same day of a later month, or that month's last day when it is shorter. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = parts(date);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return toText(new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))));
}

/** The calendar date at `now` in `timezone` (such as America/Denver), as YYYY-MM-DD; UTC when the zone is unknown. */
export function dateInTimezone(now: Date, timezone: string): string {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return toText(now);
  }
  const part = (type: string) => format.formatToParts(now).find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** 0 is Sunday. */
export function weekday(date: string): number {
  const [year, month, day] = parts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

const reserving = (orders: readonly Order[], date: string) =>
  orders.filter((order) => order.status !== 'Canceled' && order.dueDate === date);

/** Orders still open on `date`, or null when there is no daily cap. */
export function remainingCapacity(date: string, rules: AvailabilityRules, orders: readonly Order[]): number | null {
  if (rules.maxOrdersPerDay === null) return null;
  return Math.max(0, rules.maxOrdersPerDay - reserving(orders, date).length);
}

export type DateProblem = 'paused' | 'blocked' | 'too_soon' | 'too_far' | 'full';

/** Why `date` can't be ordered, or null when it can. */
export function checkDate(date: string, today: string, rules: AvailabilityRules, orders: readonly Order[]): DateProblem | null {
  if (rules.paused) return 'paused';
  if (rules.blockedDates.includes(date)) return 'blocked';
  if (date < addDays(today, rules.leadTimeDays)) return 'too_soon';
  if (date > addMonths(today, rules.bookingHorizonMonths)) return 'too_far';
  if (remainingCapacity(date, rules, orders) === 0) return 'full';
  return null;
}

/**
 * Units of `good` still available on `date`, or null when stock isn't tracked. With `total` stock the
 * Sheet's `stock` is what is left (the script lowers it as orders arrive); with `per_date` it is each day's limit.
 */
export function stockLeft(good: Good, date: string, orders: readonly Order[]): number | null {
  switch (good.stockMode) {
    case 'none':
      return null;
    case 'total':
      return good.stock ?? 0;
    case 'per_date': {
      const used = reserving(orders, date)
        .flatMap((order) => order.lines)
        .filter((line) => line.goodId === good.goodId)
        .reduce((sum, line) => sum + line.qty, 0);
      return Math.max(0, (good.stock ?? 0) - used);
    }
  }
}

export type GoodProblem =
  | 'not_sold' | 'not_on_date' | 'not_on_weekday' | 'too_few' | 'too_many' | 'wrong_step'
  | 'missing_option' | 'unknown_option' | 'out_of_stock';

export interface GoodRequest {
  date: string;
  qty: number;
  /** Chosen label per option group name. */
  choices: Readonly<Record<string, string>>;
}

/** Why this much of `good` can't be ordered for that date, or null when it can. */
export function checkGood(good: Good, request: GoodRequest, orders: readonly Order[]): GoodProblem | null {
  if (good.status !== 'Active' || !good.sellable) return 'not_sold';
  if (good.availableDates.length > 0 && !good.availableDates.includes(request.date)) return 'not_on_date';
  if (good.availableWeekdays.length > 0 && !good.availableWeekdays.includes(weekday(request.date))) return 'not_on_weekday';
  if (request.qty < Math.max(1, good.minQty ?? 1)) return 'too_few';
  if (good.maxQty !== null && request.qty > good.maxQty) return 'too_many';
  if (good.qtyStep !== null && (request.qty - (good.minQty ?? 0)) % good.qtyStep !== 0) return 'wrong_step';
  for (const group of good.options) {
    const chosen = request.choices[group.name];
    if (chosen === undefined || chosen === '') {
      if (group.required) return 'missing_option';
    } else if (!group.choices.some((choice) => choice.label === chosen)) {
      return 'unknown_option';
    }
  }
  const left = stockLeft(good, request.date, orders);
  if (left !== null && request.qty > left) return 'out_of_stock';
  return null;
}
