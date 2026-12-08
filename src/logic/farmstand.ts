/**
 * The farmstand (FS-01, D-155): goods sold in person only, first come, first served. The baker lists the goods, opens
 * the stand with one tap and it closes itself at the usual closing time. Shared by the browser and the shop script.
 * Pass `now` in; never read the clock here.
 */
import { z } from 'zod';

import { FARMSTAND_STATUSES, type FarmstandStatus } from './farmstandStatus';

export * from './farmstandStatus';

/** Most of one good the baker can count on the stand, the most goods on it and the longest location line. */
export const FARMSTAND_QTY_MAX = 999;
export const FARMSTAND_ITEMS_MAX = 60;
export const FARMSTAND_LOCATION_MAX = 120;
/** The usual closing time until the baker picks one: 6:00 PM. */
export const DEFAULT_CLOSE_TIME = '18:00';

export const farmstandItemSchema = z.object({
  goodId: z.string().trim().min(1).max(64),
  status: z.enum(FARMSTAND_STATUSES),
  /** How many are left; null shows no count, 0 shows Sold out. */
  qty: z.number().int().min(0).max(FARMSTAND_QTY_MAX).nullable().default(null),
});
export type FarmstandItem = z.infer<typeof farmstandItemSchema>;

/** The saved list from `farmstand_goods_json`, skipping rows that can't be read and repeats of a good. */
export function parseFarmstandItems(text: string | undefined): FarmstandItem[] {
  let raw: unknown;
  try {
    raw = JSON.parse((text ?? '').trim() || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: FarmstandItem[] = [];
  for (const row of raw) {
    const item = farmstandItemSchema.safeParse(row);
    if (!item.success || seen.has(item.data.goodId)) continue;
    seen.add(item.data.goodId);
    items.push(item.data);
  }
  return items;
}

/** `farmstand.setOpen` (FS-01): the script works out when it closes itself; the app never sends a time. */
export const farmstandSetOpenPayload = z.object({ open: z.boolean() });
export type FarmstandSetOpenInput = z.infer<typeof farmstandSetOpenPayload>;

const CLOSE_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** The saved usual closing time, or 6:00 PM when it is blank or unreadable. */
export const closeTimeOf = (text: string | undefined): string => {
  const trimmed = (text ?? '').trim();
  return CLOSE_TIME.test(trimmed) ? trimmed : DEFAULT_CLOSE_TIME;
};

export const isCloseTime = (text: string): boolean => CLOSE_TIME.test(text.trim());

const halfHourLabel = (hour: number, minute: number) =>
  `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;

/** Every half hour of the day, for the Usual closing time picker. */
export const CLOSE_TIME_CHOICES: readonly { value: string; label: string }[] = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2);
  const minute = (index % 2) * 30;
  return { value: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, label: halfHourLabel(hour, minute) };
});

function zoneFormat(timezone: string): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  };
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone });
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  }
}

/** The wall clock in the zone at `at`, as if it were UTC, in milliseconds. */
function wallClock(format: Intl.DateTimeFormat, at: number): number {
  const part = (type: string) => Number(format.formatToParts(new Date(at)).find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'));
}

/** The instant the zone's clock reads the given time on the day `now` falls on there. */
function sameDayAt(format: Intl.DateTimeFormat, now: Date, hour: number, minute: number, second: number): Date {
  const today = new Date(wallClock(format, now.getTime()));
  const wanted = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), hour, minute, second);
  let guess = wanted - (wallClock(format, wanted) - wanted);
  guess = wanted - (wallClock(format, guess) - guess);
  return new Date(guess);
}

/**
 * When the farmstand closes itself if the baker opens it at `now`: today's usual closing time in the shop's time zone,
 * or 11:59 PM tonight when that time has already passed.
 */
export function openUntilFor(now: Date, closeTime: string, timezone: string): Date {
  const format = zoneFormat(timezone);
  const [hour, minute] = closeTimeOf(closeTime).split(':').map(Number) as [number, number];
  const close = sameDayAt(format, now, hour, minute, 0);
  return close.getTime() > now.getTime() ? close : sameDayAt(format, now, 23, 59, 59);
}

/** Goods the farmstand can show: Active, with a set price. A good doesn't need to be For sale on the menu. */
export const canFarmstand = (good: { status: string; priceType: string; price: number | null; kind?: string }): boolean =>
  good.status === 'Active' && good.priceType === 'fixed' && good.price !== null && good.kind !== 'addon';

export type FarmstandNote = { kind: 'soldOut' | 'comingSoon' | 'count'; label: string };

/** The small badge on a farmstand item's photo, or null for an available item with no count. */
export function farmstandItemNote(item: { status: FarmstandStatus; qty: number | null }): FarmstandNote | null {
  switch (item.status) {
    case 'sold_out':
      return { kind: 'soldOut', label: 'Sold out' };
    case 'coming_soon':
      return { kind: 'comingSoon', label: 'Coming soon' };
    case 'available':
      if (item.qty === 0) return { kind: 'soldOut', label: 'Sold out' };
      return item.qty === null ? null : { kind: 'count', label: `${item.qty} left` };
  }
}

/** A time of day like 6:00 PM, in `timezone` or the device's own; blank when the instant can't be read. */
export function clockLabel(instant: string, timezone?: string): string {
  const at = Date.parse(instant);
  if (!Number.isFinite(at)) return '';
  const options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', timezone ? { ...options, timeZone: timezone } : options);
  } catch {
    format = new Intl.DateTimeFormat('en-US', options);
  }
  return format.format(new Date(at)).replace(/\s/g, ' ');
}
