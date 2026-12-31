import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { ordersListDataSchema, orderDetailSchema } from '../../src/logic/orderContracts';
import { alertOverduePayments, runAutoComplete, runReminders } from './Reminders';
import { listOrders } from './Orders';
import { setStatus } from './Payments';
import { OWNER, signedInShop } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

const order = (id: string, cells: Record<string, string>) => ({
  order_id: id,
  order_number: `2026-000${id.slice(1)}`,
  status: 'Request',
  customer_name: 'Ada Baker',
  customer_email: 'ada@example.com',
  due_date: '2026-12-01',
  fulfillment: 'pickup',
  total: '30.00',
  amount_paid: '10.00',
  balance_due: '20.00',
  invoice_token: TOKEN,
  invoice_sent_at: '2026-11-20T10:00:00Z',
  payment_due_date: '2026-12-01',
  ...cells,
});

/** Today in the shop is Monday, November 30 (the test clock, Denver time). */
async function shop() {
  const signedIn = await signedInShop();
  signedIn.call('settings.save', { values: { business_name: 'Crumb & Co' } });
  const saved = signedIn.call('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE });
  if (!saved.ok) throw new Error(saved.error.message);
  signedIn.env.tabs.appendRows('Orders', [
    order('o1', { status: 'Paid', amount_paid: '30.00', balance_due: '0' }),
    order('o2', { status: 'Paid', amount_paid: '30.00', balance_due: '0', due_date: '2026-12-02' }),
    order('o3', { customer_email: '', customer_phone: '555-0100', customer_name: 'Bo' }),
    order('o4', { status: 'Request', invoice_sent_at: '' }),
    order('o5', { due_date: '2026-12-02', fulfillment: 'delivery' }),
  ]);
  signedIn.env.tabs.appendRows('Payments', [
    { payment_id: 'p1', order_id: 'o1', date: '2026-11-29', amount: '30.00' },
    { payment_id: 'p2', order_id: 'o2', date: '2026-11-29', amount: '30.00' },
    { payment_id: 'p5', order_id: 'o5', date: '2026-11-29', amount: '10.00' },
  ]);
  return signedIn;
}

const cell = (env: Awaited<ReturnType<typeof shop>>['env'], id: string, column: string) =>
  env.tabs.readRows('Orders').find((row) => row.order_id === id)?.[column] ?? '';

describe('drop pickup emails (DROP-PICKUP-01)', () => {
  async function dropShop() {
    const signedIn = await shop();
    const { env } = signedIn;
    env.tabs.appendRows('Drops', [{ drop_id: 'd1', name: 'Holiday', pickup_date: '2026-12-01', opens_on: '2026-11-20', closes_on: '2026-11-30', goods_json: '[]', pickup_from: '14:00', pickup_until: '16:00' }]);
    env.tabs.updateCells('Orders', 0, { drop_id: 'd1' });
    return signedIn;
  }

  it('puts the drop’s pickup time in the day-before reminder', async () => {
    const { env } = await dropShop();
    expect(runReminders(env)).toMatchObject({ waiting: 0 });
    const reminder = env.mailbox.find((mail) => mail.subject.includes('0001 is tomorrow'));
    expect(reminder?.body).toContain('between 2:00 PM and 4:00 PM');
  });

  it('emails paid drop orders once on pickup day, adding the column to an older Sheet', async () => {
    const { env } = await dropShop();
    const old = env.sheet.get('Orders')!;
    const at = old.headers.indexOf('pickup_ready_sent_at');
    env.sheet.set('Orders', { headers: old.headers.filter((_, i) => i !== at), rows: old.rows.map((row) => row.filter((_, i) => i !== at)) });
    env.clock.now = new Date('2026-12-01T15:00:00Z');
    runReminders(env);
    runReminders(env);
    const ready = env.mailbox.filter((mail) => mail.subject.includes('ready for pickup'));
    expect(ready).toHaveLength(1);
    expect(ready[0]?.body).toContain('today, Tuesday, December 1 between 2:00 PM and 4:00 PM');
    expect(cell(env, 'o1', 'pickup_ready_sent_at')).toBe('2026-12-01T15:00:00.000Z');
  });

  it('keeps the last emails for invoices, and tells the baker which can’t wait', async () => {
    const { env } = await dropShop();
    env.clock.now = new Date('2026-12-01T15:00:00Z');
    env.mailQuota = 10;
    expect(runReminders(env).sent).toBe(0);
    expect(cell(env, 'o1', 'pickup_ready_sent_at')).toBe('');
    expect(env.mailbox.find((mail) => mail.subject.includes('waiting'))?.body).toContain('For pickups today (1)');
  });
});

describe('daily reminders (P6-T02)', () => {
  it('retries a failed payment email on its due day, stamps only successful delivery and never repeats it', async () => {
    const { env } = await shop();
    const send = env.mail.send;
    env.mail.send = () => { throw new Error('Temporary mail failure'); };
    expect(runReminders(env)).toEqual({ sent: 0, waiting: 0 });
    expect(cell(env, 'o5', 'payment_reminded_at')).toBe('');
    env.mail.send = send;
    env.clock.now = new Date('2026-12-01T15:00:00Z');
    expect(runReminders(env)).toEqual({ sent: 2, waiting: 0 });
    expect(cell(env, 'o5', 'payment_reminded_at')).toBe('2026-12-01T15:00:00.000Z');
    expect(runReminders(env)).toEqual({ sent: 0, waiting: 0 });
  });

  it('keeps overdue claims and partial payments visible, alerts once after success, and cancels only by hand', async () => {
    const { env } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'held', name: 'Pie', stock_mode: 'total', stock: '1', price: '30' }]);
    env.tabs.appendRows('OrderItems', [{ order_id: 'o5', line_no: '1', good_id: 'held', qty: '2' }]);
    env.tabs.updateCells('Orders', 4, { customer_marked_paid_at: '2026-12-01T12:00:00Z' });
    env.tabs.appendRows('Orders', [
      order('test', { is_test: 'TRUE' }), order('done', { status: 'Complete' }), order('canceled', { status: 'Canceled' }),
      order('legacy', { payment_due_date: '' }),
    ]);
    env.clock.now = new Date('2026-12-02T07:00:00Z');
    const list = listOrders({ view: 'requests' }, env);
    expect(list.overdueCount).toBe(3);
    expect(list.orders.find((row) => row.orderId === 'o5')).toMatchObject({ paymentOverdue: true, customerMarkedPaid: true, balanceDue: 2000 });
    env.mailQuota = 0;
    alertOverduePayments(env);
    expect(cell(env, 'o5', 'payment_overdue_alerted_at')).toBe('');
    env.mailQuota = 100;
    // Theme fallback must not acquire a second lock while the alert is sent.
    const accent = env.tabs.readRows('Settings').findIndex((row) => row.key === 'accent_color');
    env.tabs.updateCells('Settings', accent, { value: 'not a color' });
    alertOverduePayments(env);
    expect(cell(env, 'o5', 'payment_overdue_alerted_at')).not.toBe('');
    const alerts = env.mailbox.filter((mail) => mail.to === OWNER && mail.subject.includes('payment overdue'));
    expect(alerts).toHaveLength(3);
    alertOverduePayments(env);
    expect(env.mailbox.filter((mail) => mail.subject.includes('payment overdue'))).toHaveLength(3);
    expect(cell(env, 'o5', 'status')).toBe('Request');
    expect(env.tabs.readRows('Goods')[0]?.stock).toBe('1');
    const cancel = () => setStatus({ orderId: 'o5', status: 'Canceled' }, env);
    expect(cancel().status).toBe('Canceled');
    expect(cancel().status).toBe('Canceled');
    expect(env.tabs.readRows('Goods')[0]?.stock).toBe('3');
  });

  it('emails payment reminders to Requests and pickup reminders only to fully paid orders', async () => {
    const { env } = await shop();
    expect(runReminders(env)).toEqual({ sent: 2, waiting: 0 });
    const [first, second] = env.mailbox;
    expect(first?.to).toBe('ada@example.com');
    expect(first?.subject).toBe('Crumb & Co: Your order 2026-0001 is tomorrow');
    expect(first?.body).toContain('ready for pickup tomorrow, Tuesday, December 1');
    expect(first?.body).not.toContain('Balance due');
    expect(first?.body).toContain(`${SITE}#/i/${TOKEN}`);
    expect(second?.subject).toBe('Crumb & Co: Payment due 2026-0005');
    expect(second?.body).toContain('Balance due: $20.00');
    expect(second?.body).toContain('Payment due: Tuesday, December 1');
    expect(cell(env, 'o5', 'payment_reminded_at')).toBe('2026-11-30T12:00:00.000Z');
    expect(cell(env, 'o1', 'pickup_reminded_at')).toBe('2026-11-30T12:00:00.000Z');
    expect(env.tabs.readRows('Log').some((row) => row.message === 'Emailed a reminder for order 2026-0001.')).toBe(true);

    env.clock.now = new Date('2026-11-30T20:00:00Z');
    expect(runReminders(env)).toEqual({ sent: 0, waiting: 0 });
  });

  it('follows the owner’s switches', async () => {
    const { env, call } = await shop();
    call('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE, reminderBalance: false, reminderPickup: true });
    expect(runReminders(env)).toEqual({ sent: 1, waiting: 0 });
    expect(env.mailbox[0]?.body).not.toContain('Balance due');
    call('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE, reminderPickup: false });
    expect(cell(env, 'o5', 'balance_reminded_at')).toBe('');
    expect(runReminders(env)).toEqual({ sent: 0, waiting: 0 });
  });

  it('keeps the last 10 emails for invoices and alerts, and tells the owner what waited', async () => {
    const { env } = await shop();
    env.mailQuota = 10;
    expect(runReminders(env)).toEqual({ sent: 0, waiting: 2 });
    expect(env.mailbox).toHaveLength(1);
    expect(env.mailbox[0]?.to).toBe(OWNER);
    expect(env.mailbox[0]?.subject).toBe('Crumb & Co: 2 customer reminders are waiting');
    expect(cell(env, 'o1', 'balance_reminded_at')).toBe('');
  });

  it('marks orders with no email as needing a text, until the baker texts them', async () => {
    const { call } = await shop();
    const list = ordersListDataSchema.parse((call('orders.list', { view: 'all', search: '' }) as { data: unknown }).data);
    expect(list.orders.find((row) => row.orderId === 'o3')?.needsReminder).toEqual(['balance']);
    expect(list.orders.find((row) => row.orderId === 'o1')?.needsReminder).toEqual([]);

    const marked = call('orders.markReminded', { orderId: 'o3' });
    expect(marked).toMatchObject({ ok: true, data: { needsReminder: [] } });
    const detail = orderDetailSchema.parse((call('orders.get', { orderId: 'o3' }) as { data: unknown }).data);
    expect(detail.needsReminder).toEqual([]);
  });

  it('completes only fully paid orders and leaves unpaid legacy work for review', async () => {
    const { env } = await shop();
    env.tabs.appendRows('Orders', [
      order('o6', { status: 'Paid', amount_paid: '30.00', balance_due: '0', due_date: '2026-11-29' }),
      order('o7', { due_date: '2026-10-01' }),
      order('o8', { status: 'Pending Deposit', due_date: '2026-11-29' }),
      order('o9', { status: 'Paid', due_date: '2026-11-30' }),
    ]);
    env.tabs.appendRows('OrderItems', [{ order_id: 'o6', line_no: '1', order_status: 'Paid' }]);
    env.tabs.appendRows('Payments', [{ payment_id: 'p6', order_id: 'o6', date: '2026-11-28', amount: '30.00' }]);
    expect(runAutoComplete(env)).toBe(1);
    expect(cell(env, 'o6', 'status')).toBe('Complete');
    expect(cell(env, 'o6', 'completed_at')).toBe('2026-11-30T12:00:00.000Z');
    expect(env.tabs.readRows('OrderItems').find((row) => row.order_id === 'o6')?.order_status).toBe('Complete');
    expect(cell(env, 'o7', 'status')).toBe('Request');
    expect(cell(env, 'o7', 'balance_due')).toBe('20.00');
    expect(cell(env, 'o8', 'status')).toBe('Pending Deposit');
    expect(cell(env, 'o9', 'status')).toBe('Paid');
    expect(env.tabs.readRows('Log').some((row) => row.message === 'Marked 1 past order complete: 2026-0006.')).toBe(true);
    expect(runAutoComplete(env)).toBe(0);
  });

  it('lets only the signed-in owner mark reminders', async () => {
    const { handleRequest } = await import('./Main');
    const { env } = await shop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'orders.markReminded', payload: { orderId: 'o3' } }), env))?.code).toBe('UNAUTHORIZED');
  });
});

describe('pickup place and thank-yous (DELIVERY-01)', () => {
  const setting = (env: Awaited<ReturnType<typeof shop>>['env'], key: string, value: string) =>
    env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === key), { value });

  it('puts the address only in a paid customer’s pickup reminder', async () => {
    const { env } = await shop();
    setting(env, 'default_pickup_address', '1 Main St');
    setting(env, 'pickup_instructions', 'Please knock.');
    runReminders(env);
    const holding = env.mailbox.filter((mail) => mail.body.includes('1 Main St'));
    expect(holding.map((mail) => mail.subject)).toEqual(['Crumb & Co: Your order 2026-0001 is tomorrow']);
    expect(holding[0]?.body).toContain('Please knock.');
    expect(env.mailbox.length).toBeGreaterThan(1);
  });

  /** Order 1 was yesterday and is complete by this morning. */
  async function finished() {
    const signedIn = await shop();
    const { env } = signedIn;
    setting(env, 'thank_you_on', 'TRUE');
    setting(env, 'venmo_handle', '@crumbs');
    setting(env, 'default_pickup_address', '1 Main St');
    env.tabs.updateCells('Orders', 0, { status: 'Complete', due_date: '2026-11-29' });
    env.tabs.appendRows('OrderItems', [{ order_id: 'o1', line_no: '1', good_name: 'Sourdough', qty: '1' }]);
    const thanks = () => env.mailbox.filter((mail) => mail.subject.includes('Thank you, Ada'));
    return { ...signedIn, thanks };
  }

  it('thanks a customer once, with the review and tip links and never the address', async () => {
    const { env, thanks } = await finished();
    runReminders(env);
    runReminders(env);
    expect(thanks()).toHaveLength(1);
    expect(thanks()[0]?.body).toContain('I hope you enjoyed Sourdough');
    expect(thanks()[0]?.body).toContain(`${SITE}#/?review=1`);
    expect(thanks()[0]?.body).toContain(`${SITE}#/i/${TOKEN}`);
    expect(thanks()[0]?.body).not.toContain('1 Main St');
    expect(cell(env, 'o1', 'thank_you_sent_at')).not.toBe('');
  });

  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['the switch is off', { thank_you_on: 'FALSE' }, {}],
    ['the order is a test', {}, { is_test: 'TRUE' }],
    ['the order is too old', {}, { due_date: '2026-11-26' }],
    ['the order isn’t complete', {}, { status: 'Paid' }],
    ['there’s no email', {}, { customer_email: '' }],
  ])('sends none when %s', async (_name, settings, cells) => {
    const { env, thanks } = await finished();
    for (const [key, value] of Object.entries(settings)) setting(env, key, value);
    env.tabs.updateCells('Orders', 0, cells);
    runReminders(env);
    expect(thanks()).toHaveLength(0);
  });

  it('leaves out the review button when reviews are off, and the tip without payment links', async () => {
    const { env, thanks } = await finished();
    setting(env, 'reviews_on', 'FALSE');
    setting(env, 'venmo_handle', '');
    runReminders(env);
    expect(thanks()[0]?.body).not.toMatch(/review=1|tip/);
  });

  it('waits for tomorrow when few emails are left, without alerting the baker', async () => {
    const { env, thanks } = await finished();
    for (const at of [1, 2, 3, 4]) env.tabs.updateCells('Orders', at, { status: 'Canceled' });
    env.mailQuota = 10;
    expect(runReminders(env)).toMatchObject({ sent: 0, waiting: 0 });
    expect(env.mailbox).toHaveLength(0);
    env.clock.now = new Date('2026-12-01T15:00:00Z');
    env.mailQuota = 100;
    runReminders(env);
    expect(thanks()).toHaveLength(1);
  });
});
