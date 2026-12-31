import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { dropsEmailCustomersDataSchema, dropsRecipientsDataSchema, type DropsEmailCustomersInput } from '../../src/logic/dropEmailContracts';
import { handleRequest } from './Main';
import { signedInShop } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);
const order = (id: string, cells: Record<string, string> = {}) => ({
  order_id: id, order_number: `N-${id}`, status: 'Paid', drop_id: 'd1', customer_name: `Customer ${id}`, customer_email: `${id}@example.com`,
  due_date: '2026-12-01', fulfillment: 'pickup', total: '30.00', amount_paid: '30.00', balance_due: '0', invoice_token: TOKEN, ...cells,
});

/** Today in the shop is November 30, the day before pickup. */
async function shop() {
  const { env, call } = await signedInShop();
  const drop = { name: 'Holiday', pickup_date: '2026-12-01', opens_on: '2026-11-20', closes_on: '2026-11-30', goods_json: '[]' };
  env.tabs.appendRows('Drops', [{ ...drop, drop_id: 'd1', pickup_from: '14:00', pickup_until: '16:00' }, { ...drop, drop_id: 'd2', is_test: 'TRUE' }]);
  const orders = [
    order('a'), order('b'), order('noEmail', { customer_email: '' }), order('unpaid', { status: 'Request' }),
    order('gone', { status: 'Canceled' }), order('done', { status: 'Complete' }), order('test', { is_test: 'TRUE' }), order('other', { drop_id: 'd2', is_test: 'TRUE' }),
  ];
  env.tabs.appendRows('Orders', orders);
  env.tabs.appendRows('Payments', orders.filter((row) => row.order_id !== 'unpaid').map((row) => ({ payment_id: `p${row.order_id}`, order_id: row.order_id, date: '2026-11-29', amount: '30.00' })));
  const recipients = (dropId = 'd1') => {
    const reply = call('drops.recipients', { dropId });
    if (!reply.ok) throw new Error(reply.error.message);
    return dropsRecipientsDataSchema.parse(reply.data);
  };
  let requests = 0;
  const send = (changes: Partial<DropsEmailCustomersInput> = {}) =>
    call('drops.emailCustomers', {
      dropId: 'd1', orderIds: ['a', 'b'], kind: 'ready', message: 'Use the cabinet outside.', siteUrl: 'https://baker.example/', requestId: `request_${(requests += 1)}`, ...changes,
    });
  const results = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return dropsEmailCustomersDataSchema.parse(reply.data).results;
  };
  const cell = (id: string, column: string) => env.tabs.readRows('Orders').find((row) => row.order_id === id)?.[column] ?? '';
  env.mailbox.length = 0;
  return { env, recipients, send, results, cell };
}

describe('emailing a drop’s customers (DROP-PICKUP-01)', () => {
  it('needs the baker’s session', async () => {
    const { env } = await shop();
    for (const action of ['drops.recipients', 'drops.emailCustomers']) {
      expect(errorOf(handleRequest(JSON.stringify({ action, payload: { dropId: 'd1' } }), env))?.code).toBe('UNAUTHORIZED');
    }
  });

  it('lists only this drop’s paid orders, and test orders only in a test drop', async () => {
    const { recipients } = await shop();
    expect(recipients().recipients.map((row) => [row.orderId, row.hasEmail])).toEqual([['a', true], ['b', true], ['noEmail', false]]);
    expect(recipients('d2').recipients.map((row) => row.orderId)).toEqual(['other']);
  });

  it('sends each chosen customer their own order with the time and the message, and notes it', async () => {
    const { env, send, results, cell, recipients } = await shop();
    expect(results(send())).toEqual([{ orderId: 'a', email: 'sent' }, { orderId: 'b', email: 'sent' }]);
    expect(env.mailbox.map((mail) => mail.to)).toEqual(['a@example.com', 'b@example.com']);
    expect(env.mailbox[0]?.body).toContain('Customer a');
    expect(env.mailbox[0]?.body).not.toContain('Customer b');
    expect(env.mailbox[0]?.body).toContain('between 2:00 PM and 4:00 PM');
    expect(env.mailbox[0]?.body).toContain('Use the cabinet outside.');
    expect(cell('a', 'pickup_ready_sent_at')).not.toBe('');
    expect(recipients().recipients[0]?.readySentAt).not.toBe('');
  });

  it('adds the pickup place to pickup orders, with the drop’s own instructions (DELIVERY-01)', async () => {
    const { env, send } = await shop();
    const set = (key: string, value: string) => env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === key), { value });
    set('default_pickup_address', '1 Main St');
    set('pickup_instructions', 'Please knock.');
    env.tabs.updateCells('Drops', 0, { own_pickup_instructions: 'TRUE', pickup_instructions: 'In the side cabinet.', delivery_from: '17:00' });
    env.tabs.updateCells('Orders', 1, { fulfillment: 'delivery', address: '9 Oak St' });
    send();
    expect(env.mailbox[0]?.body).toContain('1 Main St');
    expect(env.mailbox[0]?.body).toContain('In the side cabinet.');
    expect(env.mailbox[0]?.body).toContain('Use the cabinet outside.');
    expect(env.mailbox[0]?.body).not.toContain('Please knock.');
    expect(env.mailbox[1]?.body).not.toMatch(/1 Main St|side cabinet|2:00 PM/);
    expect(env.mailbox[1]?.body).toContain('5:00 PM');
  });

  it('counts a reminder as the automatic one only from the day before', async () => {
    const { env, send, cell } = await shop();
    env.clock.now = new Date('2026-11-29T18:00:00Z');
    send({ kind: 'reminder', orderIds: ['a'], message: '' });
    expect(cell('a', 'pickup_reminded_at')).toBe('');
    env.clock.now = new Date('2026-11-30T18:00:00Z');
    send({ kind: 'reminder', orderIds: ['a'], message: '' });
    expect(cell('a', 'pickup_reminded_at')).not.toBe('');
    expect(env.mailbox).toHaveLength(2);
  });

  it('sends nothing when Gmail can’t send them all', async () => {
    const { env, send } = await shop();
    env.mailQuota = 1;
    expect(errorOf(send())).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Gmail has 1 left today') });
    expect(env.mailbox).toHaveLength(0);
  });

  it.each(['unpaid', 'gone', 'done', 'test', 'other', 'noEmail', 'nope'])('sends nothing when the list has an order it shouldn’t (%s)', async (id) => {
    const { env, send } = await shop();
    expect(errorOf(send({ orderIds: ['a', id] }))?.code).toBe('CONFLICT');
    expect(env.mailbox).toHaveLength(0);
  });

  it('never emails twice for the same confirmation, and reports the ones that failed', async () => {
    const { env, send, results, cell } = await shop();
    const mail = env.mail.send;
    env.mail.send = (message) => {
      if (message.to.startsWith('b@')) throw new Error('No');
      mail(message);
    };
    const first = results(send({ requestId: 'same_request' }));
    expect(first).toEqual([{ orderId: 'a', email: 'sent' }, { orderId: 'b', email: 'failed' }]);
    expect(cell('b', 'pickup_ready_sent_at')).toBe('');
    expect(results(send({ requestId: 'same_request' }))).toEqual(first);
    expect(env.mailbox).toHaveLength(1);
  });

  it('refuses a blank own message, a long one, and a repeated order', async () => {
    const { send } = await shop();
    expect(errorOf(send({ kind: 'message', message: '  ' }))?.message).toContain('Write a message first');
    expect(errorOf(send({ message: 'x'.repeat(1001) }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(send({ orderIds: ['a', 'a'] }))?.code).toBe('BAD_REQUEST');
  });
});
