import { describe, expect, it } from 'vitest';
import { calendarWindow, desiredEvents, planSync, type CalendarDrop, type CalendarOrder } from './calendar';
import { fingerprint } from './fingerprint';

const TODAY = '2026-05-10';
const SITE = 'https://baker.github.io/bakedesk/';

const order = (overrides: Partial<CalendarOrder> = {}): CalendarOrder => ({
  orderId: 'o1',
  orderNumber: '1042',
  status: 'Paid',
  customerName: 'Jane Doe',
  dueDate: '2026-05-12',
  dueTime: '10:30',
  fulfillment: 'pickup',
  address: '',
  dropId: '',
  items: ['2 × Sourdough Loaf', '1 × Cookie Box'],
  ...overrides,
});

const drop = (overrides: Partial<CalendarDrop> = {}): CalendarDrop => ({
  dropId: 'd1',
  name: 'Spring Drop',
  opensOn: '2026-05-01',
  closesOn: '2026-05-14',
  pickupDate: '2026-05-16',
  ended: false,
  ...overrides,
});

const build = (orders: CalendarOrder[], drops: CalendarDrop[] = [], siteUrl = SITE) => desiredEvents({ orders, drops, today: TODAY, siteUrl });
const byKey = (orders: CalendarOrder[], drops: CalendarDrop[] = []) => new Map(build(orders, drops).map((event) => [event.key, event]));

describe('desiredEvents: orders', () => {
  it('blocks one hour for a pickup with a time', () => {
    const [event] = build([order()]);
    expect(event).toMatchObject({
      key: 'order:o1',
      title: 'Pickup: Jane Doe (#1042)',
      timing: { kind: 'timed', date: '2026-05-12', start: '10:30', minutes: 60 },
      busy: true,
      location: '',
    });
    expect(event?.description).toContain('2 × Sourdough Loaf');
    expect(event?.description).toContain(`${SITE}admin/order?id=o1`);
  });

  it('makes a free all-day reminder when the order has no time', () => {
    const [event] = build([order({ dueTime: null })]);
    expect(event).toMatchObject({ timing: { kind: 'allDay', start: '2026-05-12', end: '2026-05-12' }, busy: false });
  });

  it('includes Paid and Complete orders only, after the server verifies payment', () => {
    const statuses = ['Request', 'Pending Deposit', 'Confirmed', 'Paid', 'Complete', 'Canceled'] as const;
    const events = build(statuses.map((status, index) => order({ orderId: `o${index}`, status })));
    expect(events.map((event) => event.key).sort()).toEqual(['order:o3', 'order:o4']);
  });

  it('titles shipping orders and leaves out the link when the site address is unknown', () => {
    const [event] = desiredEvents({ orders: [order({ fulfillment: 'shipping' })], drops: [], today: TODAY, siteUrl: '' });
    expect(event?.title).toBe('Ship: Jane Doe (#1042)');
    expect(event?.description).not.toContain('/admin/');
  });

  it('never lists the phone, email or balance', () => {
    const [event] = build([order()]);
    expect(event?.description).not.toMatch(/phone|email|balance|\$/i);
  });

  it('leaves out orders outside the sync window', () => {
    const events = build([order({ orderId: 'old', dueDate: '2026-05-02' }), order({ orderId: 'far', dueDate: '2027-07-01' })]);
    expect(events).toEqual([]);
  });
});

describe('desiredEvents: deliveries', () => {
  const delivery = (orderId: string, dueTime: string | null, address: string) =>
    order({ orderId, orderNumber: orderId.toUpperCase(), customerName: `Customer ${orderId}`, fulfillment: 'delivery', dueTime, address });

  it('groups a day’s deliveries into one busy event from the earliest time, an hour per stop', () => {
    const events = build([delivery('b', '14:00', '2 Elm St'), delivery('a', '11:00', '1 Oak Ave'), delivery('c', null, '3 Pine Rd')]);
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event).toMatchObject({
      key: 'deliveries:2026-05-12',
      title: 'Deliveries: 3 stops',
      timing: { kind: 'timed', date: '2026-05-12', start: '11:00', minutes: 180 },
      busy: true,
      location: '',
    });
    const text = event?.description ?? '';
    expect(text.indexOf('Customer a')).toBeLessThan(text.indexOf('Customer b'));
    expect(text.indexOf('Customer b')).toBeLessThan(text.indexOf('Customer c'));
    expect(text).toContain('1 Oak Ave');
  });

  it('uses the address as the place for a single stop', () => {
    const [event] = build([delivery('a', '11:00', '1 Oak Ave')]);
    expect(event).toMatchObject({ title: 'Delivery: Customer a (#A)', location: '1 Oak Ave' });
  });

  it('is a free all-day reminder when no stop has a time', () => {
    const [event] = build([delivery('a', null, '1 Oak Ave'), delivery('b', null, '2 Elm St')]);
    expect(event).toMatchObject({ timing: { kind: 'allDay', start: '2026-05-12', end: '2026-05-12' }, busy: false });
  });

  it('lists the stops in route order with directions from home and back', () => {
    const stops = [delivery('a', '11:00', '1 Oak Ave'), delivery('b', null, '2 Elm St')];
    const [event] = desiredEvents({ orders: stops, drops: [], today: TODAY, siteUrl: SITE, home: '9 Bakery Ln', routes: { '2026-05-12': ['b', 'a'] } });
    const text = event?.description ?? '';
    expect(text.indexOf('1. Customer b')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('Customer b')).toBeLessThan(text.indexOf('Customer a'));
    expect(text).toContain(
      'Directions: https://www.google.com/maps/dir/?api=1&origin=9%20Bakery%20Ln&destination=9%20Bakery%20Ln&waypoints=2%20Elm%20St%7C1%20Oak%20Ave&travelmode=driving',
    );
  });

  it('numbers the directions parts on a long route', () => {
    const stops = ['a', 'b', 'c', 'd', 'e'].map((id) => delivery(id, null, `${id} St`));
    const text = desiredEvents({ orders: stops, drops: [], today: TODAY, siteUrl: SITE, home: 'Home' })[0]?.description ?? '';
    expect(text).toContain('Directions, part 1 of 2: https://');
    expect(text).toContain('Directions, part 2 of 2: https://');
  });

  it('ends before midnight', () => {
    const [event] = build([delivery('a', '22:30', '1 Oak Ave'), delivery('b', '23:00', '2 Elm St')]);
    expect(event?.timing).toEqual({ kind: 'timed', date: '2026-05-12', start: '22:30', minutes: 89 });
  });
});

describe('desiredEvents: drops', () => {
  it('adds a free window while the drop is open and a busy pickup day with its orders', () => {
    const events = byKey([order({ orderId: 'x', dropId: 'd1', dueDate: '2026-05-16' }), order({ orderId: 'y', dropId: 'd1', status: 'Request', dueDate: '2026-05-16' })], [drop()]);
    expect(events.get('drop-window:d1')).toMatchObject({
      title: 'Drop open: Spring Drop',
      timing: { kind: 'allDay', start: '2026-05-01', end: '2026-05-14' },
      busy: false,
    });
    const pickup = events.get('drop-pickup:d1');
    expect(pickup).toMatchObject({ title: 'Drop pickup: Spring Drop (1 order)', timing: { kind: 'allDay', start: '2026-05-16', end: '2026-05-16' }, busy: true });
    expect(pickup?.description).toContain(`${SITE}admin/schedule/drop?id=d1`);
    expect(events.has('order:x')).toBe(false);
  });

  it('drops the open window once the drop has ended, but keeps the pickup day', () => {
    const events = byKey([], [drop({ ended: true })]);
    expect([...events.keys()]).toEqual(['drop-pickup:d1']);
    expect(events.get('drop-pickup:d1')?.title).toBe('Drop pickup: Spring Drop (0 orders)');
  });

  it('gives a drop order with an unknown drop its own event', () => {
    expect([...byKey([order({ dropId: 'gone' })]).keys()]).toEqual(['order:o1']);
  });
});

describe('calendarWindow', () => {
  it('runs from a week ago to about 13 months ahead', () => {
    expect(calendarWindow(TODAY)).toEqual({ from: '2026-05-03', to: '2027-06-14' });
  });
});

describe('fingerprint', () => {
  it('changes when anything shown changes', () => {
    const [a] = build([order()]);
    const [b] = build([order({ customerName: 'Janet Doe' })]);
    expect(a?.fingerprint).toMatch(/^[0-9a-f]{8}$/);
    expect(a?.fingerprint).not.toBe(b?.fingerprint);
    expect(fingerprint('same')).toBe(fingerprint('same'));
  });
});

describe('planSync', () => {
  const [event] = build([order()]);
  if (!event) throw new Error('no event');

  it('creates missing events and keeps matching ones', () => {
    expect(planSync([event], [])).toEqual({ create: [event], remove: [] });
    expect(planSync([event], [{ eventId: 'g1', key: event.key, fingerprint: event.fingerprint }])).toEqual({ create: [], remove: [] });
  });

  it('replaces changed events and removes extras and duplicates', () => {
    const saved = [
      { eventId: 'g1', key: event.key, fingerprint: 'old' },
      { eventId: 'g2', key: 'order:gone', fingerprint: 'x' },
    ];
    expect(planSync([event], saved)).toEqual({ create: [event], remove: ['g1', 'g2'] });
    const twice = [
      { eventId: 'g1', key: event.key, fingerprint: event.fingerprint },
      { eventId: 'g3', key: event.key, fingerprint: event.fingerprint },
    ];
    expect(planSync([event], twice)).toEqual({ create: [], remove: ['g3'] });
  });
});
