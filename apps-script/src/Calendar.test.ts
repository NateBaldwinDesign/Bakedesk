import { describe, expect, it } from 'vitest';
import { calendarDataSchema, calendarSyncDataSchema } from '../../src/logic/calendarContracts';
import type { ApiResponse } from '../../src/logic/contracts';
import { MAX_CALENDAR_CHANGES } from './Calendar';
import { MAIN_CALENDAR, signedInShop, type TestEnv } from './testEnv';

const SITE = 'https://baker.example/Bakedesk/';

const order = (id: string, cells: Record<string, string> = {}) => ({
  order_id: id,
  order_number: `2026-${id}`,
  status: 'Paid',
  customer_name: 'Ada Baker',
  customer_email: 'ada@example.com',
  customer_phone: '555-0100',
  due_date: '2026-12-03',
  due_time: '10:00',
  fulfillment: 'pickup',
  total: '30.00',
  amount_paid: '10.00',
  ...cells,
});

function data<T>(reply: ApiResponse, schema: { parse(value: unknown): T }): T {
  if (!reply.ok) throw new Error(reply.error.message);
  return schema.parse(reply.data);
}

/** Today in the shop is Monday, November 30 (the test clock, Denver time). */
async function shop() {
  const signedIn = await signedInShop();
  signedIn.env.tabs.appendRows('Orders', [order('o1'), order('o2', { status: 'Request' }), order('o3', { status: 'Paid', due_time: '', due_date: '2026-12-04' })]);
  signedIn.env.tabs.appendRows('OrderItems', [{ order_id: 'o1', line_no: '1', good_id: 'loaf', good_name: 'Sourdough Loaf', variant: '', qty: '2' }]);
  signedIn.env.tabs.appendRows('Payments', ['o1', 'o3'].map((id) => ({ payment_id: `pay-${id}`, order_id: id, date: '2026-11-30', amount: '30.00' })));
  return signedIn;
}

const turnOn = (call: Awaited<ReturnType<typeof shop>>['call'], target: 'bakedesk' | 'main' = 'bakedesk') =>
  data(call('calendar.save', { on: true, target, siteUrl: SITE }), calendarSyncDataSchema);

const bakedeskCalendar = (env: TestEnv) => [...env.calendars].find(([, calendar]) => calendar.name === 'BakeDesk');
const titles = (env: TestEnv, calendarId: string) =>
  [...(env.calendars.get(calendarId)?.events.values() ?? [])].map((item) => item.event.title).sort();

describe('calendar.get and calendar.save (CAL-01)', () => {
  it('starts off', async () => {
    const { call } = await shop();
    expect(data(call('calendar.get'), calendarDataSchema)).toEqual({ on: false, target: 'bakedesk', syncedAt: '' });
  });

  it('makes a BakeDesk calendar in the shop’s time zone and adds the agreed orders', async () => {
    const { env, call } = await shop();
    const result = turnOn(call);
    expect(result).toMatchObject({ on: true, target: 'bakedesk', added: 2, removed: 0, more: false, syncedAt: '2026-11-30T12:00:00.000Z' });
    const found = bakedeskCalendar(env);
    expect(found?.[1].timezone).toBe('America/Denver');
    const [calendarId, calendar] = found ?? ['', null];
    expect(titles(env, calendarId)).toEqual(['Pickup: Ada Baker (#2026-o1)', 'Pickup: Ada Baker (#2026-o3)']);
    const pickup = [...(calendar?.events.values() ?? [])].find((item) => item.key === 'order:o1');
    expect(pickup?.event).toMatchObject({ busy: true, timing: { kind: 'timed', date: '2026-12-03', start: '10:00', minutes: 60 } });
    expect(pickup?.event.description).toContain('2 × Sourdough Loaf');
    expect(pickup?.event.description).toContain(`${SITE}admin/order?id=o1`);
    expect(pickup?.event.description).not.toContain('555-0100');
    expect(pickup?.timezone).toBe('America/Denver');
    expect(env.calendars.get(MAIN_CALENDAR)?.events.size).toBe(0);
    expect(data(call('calendar.get'), calendarDataSchema)).toMatchObject({ on: true, target: 'bakedesk' });
  });

  it('changes nothing when synced again, and puts back an event the baker deleted', async () => {
    const { env, call } = await shop();
    turnOn(call);
    expect(data(call('calendar.sync'), calendarSyncDataSchema)).toMatchObject({ added: 0, removed: 0 });
    const [, calendar] = bakedeskCalendar(env) ?? [];
    const [firstId] = calendar?.events.keys() ?? [];
    calendar?.events.delete(firstId ?? '');
    expect(data(call('calendar.sync'), calendarSyncDataSchema)).toMatchObject({ added: 1, removed: 0 });
  });

  it('moves events to the main calendar, leaves the baker’s own events alone, and reuses the BakeDesk calendar later', async () => {
    const { env, call } = await shop();
    turnOn(call);
    const [bakedeskId] = bakedeskCalendar(env) ?? [''];
    const mine = { key: '', timezone: 'America/Denver', event: { key: '', title: 'Dentist', timing: { kind: 'allDay' as const, start: '2026-12-03', end: '2026-12-03' }, busy: true, description: '', location: '', fingerprint: '' } };
    env.calendars.get(MAIN_CALENDAR)?.events.set('mine', mine);

    expect(turnOn(call, 'main')).toMatchObject({ target: 'main', added: 2 });
    expect(titles(env, bakedeskId)).toEqual([]);
    expect(titles(env, MAIN_CALENDAR)).toEqual(['Dentist', 'Pickup: Ada Baker (#2026-o1)', 'Pickup: Ada Baker (#2026-o3)']);

    turnOn(call, 'bakedesk');
    expect([...env.calendars.values()].filter((calendar) => calendar.name === 'BakeDesk')).toHaveLength(1);
    expect(titles(env, MAIN_CALENDAR)).toEqual(['Dentist']);
    expect(titles(env, bakedeskId)).toHaveLength(2);
  });

  it('removes BakeDesk’s events when turned off', async () => {
    const { env, call } = await shop();
    turnOn(call);
    const [bakedeskId] = bakedeskCalendar(env) ?? [''];
    expect(data(call('calendar.save', { on: false, target: 'bakedesk', siteUrl: SITE }), calendarSyncDataSchema)).toMatchObject({ on: false, removed: 2 });
    expect(titles(env, bakedeskId)).toEqual([]);
  });

  it('makes a new BakeDesk calendar when the old one was deleted', async () => {
    const { env, call } = await shop();
    turnOn(call);
    const [oldId] = bakedeskCalendar(env) ?? [''];
    env.calendars.delete(oldId);
    expect(data(call('calendar.sync'), calendarSyncDataSchema).added).toBe(2);
    expect(bakedeskCalendar(env)?.[0]).not.toBe(oldId);
  });

  it('makes a limited number of changes per sync and says more are coming', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Orders', Array.from({ length: MAX_CALENDAR_CHANGES + 5 }, (_, index) => order(`m${index}`)));
    env.tabs.appendRows('Payments', Array.from({ length: MAX_CALENDAR_CHANGES + 5 }, (_, index) => ({ payment_id: `p${index}`, order_id: `m${index}`, date: '2026-11-30', amount: '30.00' })));
    expect(turnOn(call)).toMatchObject({ added: MAX_CALENDAR_CHANGES, more: true });
    expect(data(call('calendar.sync'), calendarSyncDataSchema)).toMatchObject({ added: 7, more: false });
  });

  it('explains when Google Calendar can’t be reached', async () => {
    const { env, call } = await shop();
    env.calendar.create = () => {
      throw new Error('Calendar permission missing');
    };
    const reply = call('calendar.save', { on: true, target: 'bakedesk', siteUrl: SITE });
    expect(reply.ok).toBe(false);
    if (!reply.ok) expect(reply.error.message).toMatch(/Google Calendar/);
  });
});

describe('keeping the calendar up to date (CAL-01)', () => {
  it('updates the calendar after an order changes', async () => {
    const { env, call } = await shop();
    turnOn(call);
    const [bakedeskId] = bakedeskCalendar(env) ?? [''];
    expect(call('orders.setStatus', { orderId: 'o1', status: 'Canceled' }).ok).toBe(true);
    expect(titles(env, bakedeskId)).toEqual(['Pickup: Ada Baker (#2026-o3)']);
    expect(call('orders.addPayment', { orderId: 'o2', amount: 3000, method: 'cash' }).ok).toBe(true);
    expect(titles(env, bakedeskId)).toEqual(['Pickup: Ada Baker (#2026-o2)', 'Pickup: Ada Baker (#2026-o3)']);
  });

  it('leaves the calendar alone while sync is off', async () => {
    const { env, call } = await shop();
    expect(call('orders.addPayment', { orderId: 'o2', amount: 3000, method: 'cash' }).ok).toBe(true);
    expect([...env.calendars.values()].every((calendar) => calendar.events.size === 0)).toBe(true);
  });

  it('still saves the order when the calendar fails, and notes it in the Log', async () => {
    const { env, call } = await shop();
    turnOn(call);
    env.calendar.listEvents = () => {
      throw new Error('Calendar is down');
    };
    expect(call('orders.setStatus', { orderId: 'o1', status: 'Canceled' }).ok).toBe(true);
    expect(env.tabs.readRows('Log').some((row) => row.action === 'calendar.sync' && row.message.includes('Calendar is down'))).toBe(true);
  });
});
