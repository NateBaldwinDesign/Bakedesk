import { describe, expect, it } from 'vitest';
import { calendarSyncDataSchema } from '../../src/logic/calendarContracts';
import type { ApiResponse } from '../../src/logic/contracts';
import { routeDataSchema } from '../../src/logic/routeContracts';
import { signedInShop } from './testEnv';

const HOME = '9 Bakery Ln, Denver';

const delivery = (id: string, address: string, cells: Record<string, string> = {}) => ({
  order_id: id,
  order_number: `2026-${id}`,
  status: 'Paid',
  customer_name: `Customer ${id}`,
  customer_email: 'c@example.com',
  customer_phone: '555-0100',
  due_date: '2026-12-03',
  due_time: '',
  fulfillment: 'delivery',
  address,
  total: '30.00',
  amount_paid: '30.00',
  ...cells,
});

function data<T>(reply: ApiResponse, schema: { parse(value: unknown): T }): T {
  if (!reply.ok) throw new Error(reply.error.message);
  return schema.parse(reply.data);
}

async function shop(home = HOME) {
  const signedIn = await signedInShop();
  signedIn.env.tabs.appendRows('Settings', [{ key: 'default_pickup_address', value: home }]);
  signedIn.env.tabs.appendRows('Orders', [
    delivery('a', '1 Oak Ave', { due_time: '09:00' }),
    delivery('b', '2 Elm St'),
    delivery('c', '3 Pine Rd', { status: 'Request' }),
    delivery('d', '4 Ash Ct', { fulfillment: 'pickup' }),
    delivery('e', '5 Fir Way', { due_date: '2026-12-04' }),
  ]);
  signedIn.env.tabs.appendRows('Payments', ['a', 'b', 'd', 'e'].map((id) => ({ payment_id: `p-${id}`, order_id: id, date: '2026-11-30', amount: '30.00' })));
  return signedIn;
}

describe('route.get (CAL-02)', () => {
  it('lists the day’s agreed deliveries in Google’s driving order with directions from home', async () => {
    const { env, call } = await shop();
    const route = data(call('route.get', { date: '2026-12-03' }), routeDataSchema);
    expect(route.sorted).toBe(true);
    expect(route.home).toBe(HOME);
    expect(route.stops.map((stop) => stop.orderId)).toEqual(['b', 'a']);
    expect(route.stops[0]).toEqual({ orderId: 'b', orderNumber: '2026-b', customerName: 'Customer b', dueTime: null, address: '2 Elm St' });
    expect(env.routeLookups).toEqual([{ home: HOME, addresses: ['1 Oak Ave', '2 Elm St'] }]);
    expect(route.links).toHaveLength(1);
    expect(decodeURIComponent(route.links[0] ?? '')).toContain('waypoints=2 Elm St|1 Oak Ave');
    expect(JSON.stringify(route)).not.toContain('555-0100');
  });

  it('marks stops with goods to hand to someone in person (DELIVERY-01)', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'pie', name: 'Cream Pie', price: '10', hand_to_customer: 'TRUE' }]);
    env.tabs.appendRows('OrderItems', [{ order_item_id: 'i1', order_id: 'a', good_id: 'pie', good_name: 'Cream Pie', qty: '1' }]);
    const stops = data(call('route.get', { date: '2026-12-03' }), routeDataSchema).stops;
    expect(Object.fromEntries(stops.map((stop) => [stop.orderId, stop.handOver]))).toEqual({ a: true, b: undefined });
  });

  it('keeps time order when Google can’t sort the stops, and notes it in the Log', async () => {
    const { env, call } = await shop();
    env.mapsWorks = false;
    const route = data(call('route.get', { date: '2026-12-03' }), routeDataSchema);
    expect(route.sorted).toBe(false);
    expect(route.stops.map((stop) => stop.orderId)).toEqual(['a', 'b']);
    expect(route.links).toHaveLength(1);
    expect(env.tabs.readRows('Log').some((row) => row.action === 'route.get')).toBe(true);
  });

  it('doesn’t ask Google with no home address or only one stop', async () => {
    const noHome = await shop('');
    expect(data(noHome.call('route.get', { date: '2026-12-03' }), routeDataSchema)).toMatchObject({ sorted: false, home: '' });
    const single = await shop();
    expect(data(single.call('route.get', { date: '2026-12-04' }), routeDataSchema).stops).toHaveLength(1);
    expect([...noHome.env.routeLookups, ...single.env.routeLookups]).toEqual([]);
  });

  it('rejects a date that isn’t one', async () => {
    const { call } = await shop();
    const reply = call('route.get', { date: 'soon' });
    expect(reply.ok).toBe(false);
  });
});

describe('the Deliveries calendar event (CAL-02)', () => {
  it('lists the stops in driving order with a directions link', async () => {
    const { env, call } = await shop();
    data(call('calendar.save', { on: true, target: 'main', siteUrl: '' }), calendarSyncDataSchema);
    const events = [...(env.calendars.values().next().value?.events.values() ?? [])];
    const deliveries = events.find((item) => item.key === 'deliveries:2026-12-03')?.event;
    expect(deliveries?.title).toBe('Deliveries: 2 stops');
    const text = deliveries?.description ?? '';
    expect(text.indexOf('Customer b')).toBeLessThan(text.indexOf('Customer a'));
    expect(text).toContain('Directions: https://www.google.com/maps/dir/?api=1');
  });
});
