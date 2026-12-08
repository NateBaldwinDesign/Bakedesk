/**
 * Google Calendar sync (CAL-01): `calendar.get`, `calendar.save`, `calendar.sync`, and the quiet sync that
 * runs after order and drop changes and every morning. BakeDesk only lists, adds and removes events it
 * marked as its own, so the baker's other events are never touched.
 */
import { desiredEvents, calendarWindow, planSync, type CalendarDrop } from '../../src/logic/calendar';
import { calendarSavePayload, type CalendarData, type CalendarSyncData, type CalendarTarget } from '../../src/logic/calendarContracts';
import { readDrops } from './Drops';
import { deliveryRoutes } from './Route';
import { ShopError, type ShopEnv } from './Env';
import { calendarOrders } from './Orders';
import { shopToday } from './Schedule';
import { putSettings, readSettings } from './Settings';
import { logLine, parsePayload } from './Table';

/** Changes per sync, to stay well inside Google's limits on making many events quickly. The rest happen next time. */
export const MAX_CALENDAR_CHANGES = 60;

/** Actions after which the calendar may need updating. Requests never reach the calendar, so order.submit isn't here. */
export const CALENDAR_ACTIONS: ReadonlySet<string> = new Set([
  'orders.save',
  'orders.setStatus',
  'orders.sendInvoice',
  'orders.addPayment',
  'orders.deletePayment',
  'orders.paymentNotReceived',
  'drops.save',
  'drops.delete',
  'invoice.cancel',
]);

const CALENDAR_NAME = 'BakeDesk';

const targetOf = (settings: Record<string, string>): CalendarTarget => (settings.calendar_target?.trim() === 'main' ? 'main' : 'bakedesk');
const isOn = (settings: Record<string, string>) => settings.calendar_on?.trim().toUpperCase() === 'TRUE';
const timezoneOf = (env: ShopEnv, settings: Record<string, string>) => settings.timezone?.trim() || env.timezone();

function calendarData(settings: Record<string, string>): CalendarData {
  return {
    on: isOn(settings),
    target: targetOf(settings),
    syncedAt: settings.calendar_synced_at?.trim() ?? '',
  };
}

/** Runs Google Calendar work, turning a Google failure into a message the baker can act on. */
function withCalendar<T>(env: ShopEnv, work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof ShopError) throw error;
    env.logError(`calendar: ${error instanceof Error ? error.message : String(error)}`);
    throw new ShopError(
      'SERVER',
      'Google Calendar didn’t answer. If you just updated the shop script, run authorize in Apps Script to let BakeDesk use your calendar, then try again.',
    );
  }
}

/** The calendar to use: the main one, or the BakeDesk calendar (made again if it was deleted). */
function calendarIdFor(env: ShopEnv, settings: Record<string, string>, target: CalendarTarget): string {
  if (target === 'main') return env.calendar.mainId();
  const saved = settings.calendar_id?.trim() ?? '';
  if (saved && env.calendar.usable(saved)) return saved;
  const created = env.calendar.create(CALENDAR_NAME, timezoneOf(env, settings));
  env.withLock(() => putSettings(env, { calendar_id: created }));
  settings.calendar_id = created;
  return created;
}

const calendarDrops = (env: ShopEnv, action: string): CalendarDrop[] =>
  readDrops(env, action).map(({ dropId, name, opensOn, closesOn, pickupDate, ended }) => ({
    dropId,
    name,
    opensOn,
    closesOn,
    pickupDate,
    ended,
  }));

interface SyncCount {
  added: number;
  removed: number;
  more: boolean;
}

/** Removes every BakeDesk event in the sync window from one calendar. */
function clearCalendar(env: ShopEnv, calendarId: string, settings: Record<string, string>): SyncCount {
  if (!calendarId || !env.calendar.usable(calendarId)) return { added: 0, removed: 0, more: false };
  const { from, to } = calendarWindow(shopToday(env, settings));
  const saved = env.calendar.listEvents(calendarId, from, to, timezoneOf(env, settings));
  const batch = saved.slice(0, MAX_CALENDAR_CHANGES);
  for (const event of batch) env.calendar.removeEvent(calendarId, event.eventId);
  return { added: 0, removed: batch.length, more: saved.length > batch.length };
}

/** Brings the chosen calendar up to date with the Sheet. */
function syncNow(env: ShopEnv, settings: Record<string, string>, action: string): SyncCount {
  const timezone = timezoneOf(env, settings);
  const calendarId = calendarIdFor(env, settings, targetOf(settings));
  const today = shopToday(env, settings);
  const orders = calendarOrders(env, action);
  const home = settings.default_pickup_address?.trim() ?? '';
  const desired = desiredEvents({
    orders,
    drops: calendarDrops(env, action),
    today,
    siteUrl: settings.site_url ?? '',
    home,
    routes: deliveryRoutes(env, home, orders, action),
  });
  const { from, to } = calendarWindow(today);
  const plan = planSync(desired, env.calendar.listEvents(calendarId, from, to, timezone));

  let budget = MAX_CALENDAR_CHANGES;
  const removing = plan.remove.slice(0, budget);
  for (const eventId of removing) env.calendar.removeEvent(calendarId, eventId);
  budget -= removing.length;
  const adding = plan.create.slice(0, budget);
  for (const event of adding) env.calendar.addEvent(calendarId, event, timezone);

  const syncedAt = env.now().toISOString();
  env.withLock(() => putSettings(env, { calendar_synced_at: syncedAt }));
  settings.calendar_synced_at = syncedAt;
  return {
    added: adding.length,
    removed: removing.length,
    more: removing.length + adding.length < plan.remove.length + plan.create.length,
  };
}

/** calendar.get: whether sync is on, which calendar, and when it last ran. */
export const getCalendar = (env: ShopEnv): CalendarData => calendarData(readSettings(env));

/**
 * calendar.save: turns sync on or off and picks the calendar. Turning it off, or moving to the other
 * calendar, first removes BakeDesk's events from the calendar it used before.
 */
export function saveCalendar(payload: unknown, env: ShopEnv): CalendarSyncData {
  const input = parsePayload(calendarSavePayload, payload);
  const settings = readSettings(env);
  const wasOn = isOn(settings);
  const previous = targetOf(settings);

  const cleared = withCalendar(env, () =>
    wasOn && (!input.on || input.target !== previous)
      ? clearCalendar(env, previous === 'main' ? env.calendar.mainId() : (settings.calendar_id?.trim() ?? ''), settings)
      : { added: 0, removed: 0, more: false },
  );

  const values = {
    calendar_on: input.on ? 'TRUE' : 'FALSE',
    calendar_target: input.target,
    ...(input.siteUrl ? { site_url: input.siteUrl } : {}),
  };
  env.withLock(() => putSettings(env, values));
  Object.assign(settings, values);

  const synced = input.on ? withCalendar(env, () => syncNow(env, settings, 'calendar.save')) : { added: 0, removed: 0, more: false };
  return {
    ...calendarData(settings),
    added: synced.added,
    removed: cleared.removed + synced.removed,
    more: cleared.more || synced.more,
  };
}

/** calendar.sync: the Sync now button. */
export function syncCalendar(env: ShopEnv): CalendarSyncData {
  const settings = readSettings(env);
  if (!isOn(settings)) return { ...calendarData(settings), added: 0, removed: 0, more: false };
  const synced = withCalendar(env, () => syncNow(env, settings, 'calendar.sync'));
  return { ...calendarData(settings), ...synced };
}

/** After an order or drop change, and each morning: never throws, so the change itself always succeeds. */
export function syncCalendarQuietly(env: ShopEnv, action: string): void {
  try {
    const settings = readSettings(env);
    if (isOn(settings)) syncNow(env, settings, action);
  } catch (error) {
    try {
      logLine(env, 'warn', 'calendar.sync', `Couldn’t update Google Calendar after ${action}: ${error instanceof Error ? error.message : String(error)}`);
    } catch {
      // The Log tab may be unavailable too; the next sync tries again.
    }
  }
}
