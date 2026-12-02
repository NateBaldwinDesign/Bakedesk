import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { ordersListDataSchema, orderDetailSchema } from '../../src/logic/orderContracts';
import { runAutoComplete, runReminders } from './Reminders';
import { OWNER, signedInShop } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

const order = (id: string, cells: Record<string, string>) => ({
  order_id: id,
  order_number: `2026-000${id.slice(1)}`,
  status: 'Confirmed',
  customer_name: 'Ada Baker',
  customer_email: 'ada@example.com',
  due_date: '2026-12-01',
  fulfillment: 'pickup',
  total: '30.00',
  amount_paid: '10.00',
  balance_due: '20.00',
  invoice_token: TOKEN,
  invoice_sent_at: '2026-11-20T10:00:00Z',
  ...cells,
});

/** Today in the shop is Monday, November 30 (the test clock, Denver time). */
async function shop() {
  const signedIn = await signedInShop();
  signedIn.call('settings.save', { values: { business_name: 'Crumb & Co' } });
  const saved = signedIn.call('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE });
  if (!saved.ok) throw new Error(saved.error.message);
  signedIn.env.tabs.appendRows('Orders', [
    order('o1', {}),
    order('o2', { status: 'Paid', amount_paid: '30.00', balance_due: '0', due_date: '2026-12-02' }),
    order('o3', { customer_email: '', customer_phone: '555-0100', customer_name: 'Bo' }),
    order('o4', { status: 'Request', invoice_sent_at: '' }),
    order('o5', { due_date: '2026-12-02', fulfillment: 'delivery' }),
  ]);
  return signedIn;
}

const cell = (env: Awaited<ReturnType<typeof shop>>['env'], id: string, column: string) =>
  env.tabs.readRows('Orders').find((row) => row.order_id === id)?.[column] ?? '';

describe('daily reminders (P6-T02)', () => {
  it('emails each customer once, with the balance and the pickup in one email', async () => {
    const { env } = await shop();
    expect(runReminders(env)).toEqual({ sent: 2, waiting: 0 });
    const [first, second] = env.mailbox;
    expect(first?.to).toBe('ada@example.com');
    expect(first?.subject).toBe('Crumb & Co: Your order 2026-0001 is tomorrow');
    expect(first?.body).toContain('ready for pickup tomorrow, Tuesday, December 1');
    expect(first?.body).toContain('Balance due: $20.00');
    expect(first?.body).toContain(`${SITE}#/i/${TOKEN}`);
    expect(second?.subject).toBe('Crumb & Co: Balance due 2026-0005');
    expect(cell(env, 'o1', 'balance_reminded_at')).toBe('2026-11-30T12:00:00.000Z');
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
    const list = ordersListDataSchema.parse((call('orders.list', { view: 'open', search: '' }) as { data: unknown }).data);
    expect(list.orders.find((row) => row.orderId === 'o3')?.needsReminder).toEqual(['balance', 'pickup']);
    expect(list.orders.find((row) => row.orderId === 'o1')?.needsReminder).toEqual([]);

    const marked = call('orders.markReminded', { orderId: 'o3' });
    expect(marked).toMatchObject({ ok: true, data: { needsReminder: [] } });
    const detail = orderDetailSchema.parse((call('orders.get', { orderId: 'o3' }) as { data: unknown }).data);
    expect(detail.needsReminder).toEqual([]);
  });

  it('completes Paid and Confirmed orders the day after their due date (BK-01)', async () => {
    const { env } = await shop();
    env.tabs.appendRows('Orders', [
      order('o6', { status: 'Paid', amount_paid: '30.00', balance_due: '0', due_date: '2026-11-29' }),
      order('o7', { due_date: '2026-10-01' }),
      order('o8', { status: 'Pending Deposit', due_date: '2026-11-29' }),
      order('o9', { status: 'Paid', due_date: '2026-11-30' }),
    ]);
    env.tabs.appendRows('OrderItems', [{ order_id: 'o6', line_no: '1', order_status: 'Paid' }]);
    expect(runAutoComplete(env)).toBe(2);
    expect(cell(env, 'o6', 'status')).toBe('Complete');
    expect(cell(env, 'o6', 'completed_at')).toBe('2026-11-30T12:00:00.000Z');
    expect(env.tabs.readRows('OrderItems').find((row) => row.order_id === 'o6')?.order_status).toBe('Complete');
    expect(cell(env, 'o7', 'status')).toBe('Complete');
    expect(cell(env, 'o7', 'balance_due')).toBe('20.00');
    expect(cell(env, 'o8', 'status')).toBe('Pending Deposit');
    expect(cell(env, 'o9', 'status')).toBe('Paid');
    expect(env.tabs.readRows('Log').some((row) => row.message === 'Marked 2 past orders complete: 2026-0006, 2026-0007.')).toBe(true);
    expect(runAutoComplete(env)).toBe(0);
  });

  it('lets only the signed-in owner mark reminders', async () => {
    const { handleRequest } = await import('./Main');
    const { env } = await shop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'orders.markReminded', payload: { orderId: 'o3' } }), env))?.code).toBe('UNAUTHORIZED');
  });
});
