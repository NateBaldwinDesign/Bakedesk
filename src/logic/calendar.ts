/**
 * Google Calendar sync (CAL-01): the events BakeDesk keeps on the baker's calendar, worked out from
 * orders and drops. Pure: the shop script reads the Sheet, calls `desiredEvents`, then `planSync`
 * against what is already on the calendar. Pickup and delivery times block time (busy); drop windows
 * and orders with no time are free all-day reminders. Never includes phone numbers, emails or money.
 */
import { addDays } from './availability';
import { fingerprint } from './fingerprint';
import { directionsLinks } from './route';
import type { OrderStatus } from './model';

/** Orders the baker has agreed to make. Complete stays so the week's history remains. */
export const CALENDAR_STATUSES: readonly OrderStatus[] = ['Confirmed', 'Paid', 'Complete'];

/** Events are kept from a week ago to about 13 months ahead; older ones are left alone. */
export const CALENDAR_DAYS_BEFORE = 7;
export const CALENDAR_DAYS_AHEAD = 400;

/** A timed order blocks this long; a day's deliveries block this long per stop. */
export const EVENT_MINUTES = 60;

export interface CalendarOrder {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  customerName: string;
  dueDate: string;
  dueTime: string | null;
  fulfillment: 'pickup' | 'delivery' | 'shipping';
  address: string;
  dropId: string;
  /** One line per item, such as "2 × Sourdough Loaf". */
  items: readonly string[];
}

export interface CalendarDrop {
  dropId: string;
  name: string;
  opensOn: string;
  closesOn: string;
  pickupDate: string;
  ended: boolean;
}

/** All-day dates are inclusive. Timed events start at HH:MM in the shop's time zone. */
export type EventTiming = { kind: 'allDay'; start: string; end: string } | { kind: 'timed'; date: string; start: string; minutes: number };

export interface CalendarEvent {
  /** Stable name for what the event stands for, such as `order:ID` or `deliveries:2026-05-12`. */
  key: string;
  title: string;
  timing: EventTiming;
  /** True shows the baker as busy; false is a free reminder that doesn't block time. */
  busy: boolean;
  description: string;
  location: string;
  /** Changes whenever anything shown changes, so sync can replace only what's different. */
  fingerprint: string;
}

export interface SavedEvent {
  eventId: string;
  key: string;
  fingerprint: string;
}

export interface CalendarInput {
  orders: readonly CalendarOrder[];
  drops: readonly CalendarDrop[];
  /** Today in the shop's time zone. */
  today: string;
  /** Where the site lives, for links back to the order; blank leaves links out. */
  siteUrl: string;
  /** Where delivery routes start and end (the pickup address); blank starts at the first stop (CAL-02). */
  home?: string;
  /** Each day's delivery order IDs in driving order, from Google (CAL-02). Days not listed go in time order. */
  routes?: Readonly<Record<string, readonly string[]>>;
}

export const calendarWindow = (today: string) => ({ from: addDays(today, -CALENDAR_DAYS_BEFORE), to: addDays(today, CALENDAR_DAYS_AHEAD) });

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const LAST_MINUTE = 23 * 60 + 59;

const orderLink = (siteUrl: string, orderId: string) => (siteUrl ? `${siteUrl}#/admin/orders/${encodeURIComponent(orderId)}` : '');
const dropLink = (siteUrl: string, dropId: string) => (siteUrl ? `${siteUrl}#/admin/schedule/drops/${encodeURIComponent(dropId)}` : '');
const label = (order: CalendarOrder) => `${order.customerName.trim() || 'Customer'} (#${order.orderNumber})`;
const lines = (...parts: readonly (string | false)[]) => parts.filter((part): part is string => part !== false && part !== '').join('\n');

function finish(event: Omit<CalendarEvent, 'fingerprint'>): CalendarEvent {
  return { ...event, fingerprint: fingerprint(JSON.stringify([event.key, event.title, event.timing, event.busy, event.description, event.location])) };
}

const allDay = (start: string, end = start): EventTiming => ({ kind: 'allDay', start, end });

/** One hour from `time`, or a day of stops at an hour each, never past 23:59. */
function timed(date: string, time: string, minutes: number): EventTiming {
  return { kind: 'timed', date, start: time, minutes: Math.max(1, Math.min(minutes, LAST_MINUTE - minutesOf(time))) };
}

const FULFILLMENT_TITLE: Record<CalendarOrder['fulfillment'], string> = { pickup: 'Pickup', delivery: 'Delivery', shipping: 'Ship' };

function orderEvent(order: CalendarOrder, siteUrl: string): CalendarEvent {
  const title = `${FULFILLMENT_TITLE[order.fulfillment]}: ${label(order)}`;
  return finish({
    key: `order:${order.orderId}`,
    title,
    timing: order.dueTime ? timed(order.dueDate, order.dueTime, EVENT_MINUTES) : allDay(order.dueDate),
    busy: order.dueTime !== null,
    description: lines(`Order #${order.orderNumber} for ${order.customerName}`, ...order.items, order.address && `Address: ${order.address}`, orderLink(siteUrl, order.orderId)),
    location: order.fulfillment === 'pickup' ? '' : order.address,
  });
}

/** A day's deliveries, earliest time first; stops with no time go last. */
export function deliveryOrder(stops: readonly CalendarOrder[]): CalendarOrder[] {
  return [...stops].sort((a, b) => (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') || a.orderNumber.localeCompare(b.orderNumber));
}

/** Stops in `route` order (order IDs); any stop the route doesn't name follows in time order. */
function inRouteOrder(stops: readonly CalendarOrder[], route: readonly string[] | undefined): CalendarOrder[] {
  const timeOrder = deliveryOrder(stops);
  if (!route) return timeOrder;
  const place = (order: CalendarOrder) => {
    const index = route.indexOf(order.orderId);
    return index === -1 ? route.length : index;
  };
  return timeOrder.map((order, index) => ({ order, index })).sort((a, b) => place(a.order) - place(b.order) || a.index - b.index).map(({ order }) => order);
}

function directionsText(home: string, stops: readonly CalendarOrder[]): string[] {
  const links = directionsLinks(home, stops.map((stop) => stop.address));
  if (links.length === 1) return [`Directions: ${links[0]}`];
  return links.map((link, index) => `Directions, part ${index + 1} of ${links.length}: ${link}`);
}

function deliveriesEvent(date: string, stops: readonly CalendarOrder[], siteUrl: string, home: string, route: readonly string[] | undefined): CalendarEvent {
  const ordered = inRouteOrder(stops, route);
  const first = ordered[0];
  const firstTime = first?.dueTime ?? null;
  const stopText = ordered.map((stop, index) =>
    lines(`${index + 1}. ${label(stop)}`, stop.address && `   ${stop.address}`, ...stop.items.map((item) => `   ${item}`), orderLink(siteUrl, stop.orderId) && `   ${orderLink(siteUrl, stop.orderId)}`),
  );
  return finish({
    key: `deliveries:${date}`,
    title: ordered.length === 1 && first ? `Delivery: ${label(first)}` : `Deliveries: ${plural(ordered.length, 'stop')}`,
    timing: firstTime ? timed(date, firstTime, EVENT_MINUTES * ordered.length) : allDay(date),
    busy: firstTime !== null,
    description: [...stopText, lines(...directionsText(home, ordered))].filter((part) => part !== '').join('\n\n'),
    location: ordered.length === 1 && first ? first.address : '',
  });
}

function dropEvents(drop: CalendarDrop, orders: readonly CalendarOrder[], siteUrl: string): CalendarEvent[] {
  const link = dropLink(siteUrl, drop.dropId);
  const events: CalendarEvent[] = [];
  if (!drop.ended && drop.opensOn <= drop.closesOn) {
    events.push(
      finish({
        key: `drop-window:${drop.dropId}`,
        title: `Drop open: ${drop.name}`,
        timing: allDay(drop.opensOn, drop.closesOn),
        busy: false,
        description: lines(`Customers can order from ${drop.name}. Pickup is ${drop.pickupDate}.`, link),
        location: '',
      }),
    );
  }
  const sorted = [...orders].sort((a, b) => a.orderNumber.localeCompare(b.orderNumber));
  events.push(
    finish({
      key: `drop-pickup:${drop.dropId}`,
      title: `Drop pickup: ${drop.name} (${plural(orders.length, 'order')})`,
      timing: allDay(drop.pickupDate),
      busy: true,
      description: lines(...sorted.map((order) => `${label(order)}: ${order.items.join(', ')}`), link),
      location: '',
    }),
  );
  return events;
}

function overlaps(timing: EventTiming, from: string, to: string): boolean {
  return timing.kind === 'allDay' ? timing.end >= from && timing.start <= to : timing.date >= from && timing.date <= to;
}

/** Every event BakeDesk should have on the calendar in the sync window. */
export function desiredEvents({ orders, drops, today, siteUrl, home = '', routes = {} }: CalendarInput): CalendarEvent[] {
  const site = siteUrl.trim();
  const counted = orders.filter((order) => CALENDAR_STATUSES.includes(order.status));
  const dropIds = new Set(drops.map((drop) => drop.dropId));
  const byDrop = new Map<string, CalendarOrder[]>();
  const deliveriesByDay = new Map<string, CalendarOrder[]>();
  const events: CalendarEvent[] = [];

  for (const order of counted) {
    if (order.dropId && dropIds.has(order.dropId)) {
      byDrop.set(order.dropId, [...(byDrop.get(order.dropId) ?? []), order]);
    } else if (order.fulfillment === 'delivery') {
      deliveriesByDay.set(order.dueDate, [...(deliveriesByDay.get(order.dueDate) ?? []), order]);
    } else {
      events.push(orderEvent(order, site));
    }
  }
  for (const [date, stops] of deliveriesByDay) events.push(deliveriesEvent(date, stops, site, home, routes[date]));
  for (const drop of drops) events.push(...dropEvents(drop, byDrop.get(drop.dropId) ?? [], site));

  const { from, to } = calendarWindow(today);
  return events.filter((event) => overlaps(event.timing, from, to));
}

/** What to add and what to remove so the calendar matches `desired`. A changed event is removed and added again. */
export function planSync(desired: readonly CalendarEvent[], saved: readonly SavedEvent[]): { create: CalendarEvent[]; remove: string[] } {
  const wanted = new Map(desired.map((event) => [event.key, event]));
  const kept = new Set<string>();
  const remove: string[] = [];
  for (const event of saved) {
    const match = wanted.get(event.key);
    if (match && match.fingerprint === event.fingerprint && !kept.has(event.key)) kept.add(event.key);
    else remove.push(event.eventId);
  }
  return { create: desired.filter((event) => !kept.has(event.key)), remove };
}
