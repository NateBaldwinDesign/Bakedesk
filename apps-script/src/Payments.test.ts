import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { orderDetailSchema, ordersAddPaymentDataSchema, orderStatusDataSchema } from '../../src/logic/orderContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const data = <T>(reply: ApiResponse, schema: { parse: (value: unknown) => T }) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return schema.parse(reply.data);
};
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

/** A $30 order with a $15 deposit and a customer who tapped 'I sent payment'. */
async function shop(status = 'Pending Deposit', changes: Record<string, string> = {}) {
  const signedIn = await signedInShop();
  signedIn.env.tabs.appendRows('Orders', [
    {
      order_id: 'o1',
      order_number: '2026-0001',
      status,
      customer_name: 'Ada',
      due_date: '2026-12-10',
      total: '30.00',
      deposit_required: '15.00',
      amount_paid: '0',
      balance_due: '30.00',
      customer_marked_paid_at: '2026-11-29T10:00:00Z',
      ...changes,
    },
    { order_id: 'o2', order_number: '2026-0002', status: 'Request', customer_name: 'Bo', total: '10' },
  ]);
  signedIn.env.tabs.appendRows('OrderItems', [
    { order_id: 'o1', line_no: '1', good_name: 'Pie', qty: '1', order_status: status },
    { order_id: 'o2', line_no: '1', good_name: 'Tart', qty: '1', order_status: 'Request' },
  ]);
  return signedIn;
}

const orderCells = (env: Awaited<ReturnType<typeof shop>>['env'], id = 'o1') =>
  env.tabs.readRows('Orders').find((row) => row.order_id === id) ?? {};
const itemStatus = (env: Awaited<ReturnType<typeof shop>>['env'], id = 'o1') =>
  env.tabs.readRows('OrderItems').find((row) => row.order_id === id)?.order_status;

describe('orders.addPayment (P3-T03)', () => {
  it('records a partial payment and keeps the order in Requests', async () => {
    const { env, call } = await shop();
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 300);
    const reply = data(call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'venmo', note: 'Deposit' }), ordersAddPaymentDataSchema);
    expect(reply).toEqual({ saved: true, status: 'Request', warnings: [], email: 'off' });

    const payment = env.tabs.readRows('Payments')[0];
    expect(payment).toMatchObject({ order_id: 'o1', date: '2026-11-30', amount: '15.00', method: 'venmo', note: 'Deposit' });
    expect(payment?.payment_id).toMatch(/^pay_[a-z0-9]{10}$/);
    expect(orderCells(env)).toMatchObject({ status: 'Request', amount_paid: '15.00', balance_due: '15.00', customer_marked_paid_at: '' });
    expect(itemStatus(env)).toBe('Request');
    expect(itemStatus(env, 'o2')).toBe('Request');
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(env.tabs.readRows('Log').at(-1)?.message).toMatch(/\$15\.00 .*2026-0001/);

    const detail = data(call('orders.get', { orderId: 'o1' }), orderDetailSchema);
    expect(detail).toMatchObject({ status: 'Request', amountPaid: 1500, balanceDue: 1500, customerMarkedPaidAt: '' });
    expect(detail.payments).toHaveLength(1);
  });

  it('adds up every payment and marks the order Paid with the date', async () => {
    const { env, call } = await shop();
    call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'cash', date: '2026-11-20' });
    const reply = data(call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'zelle' }), ordersAddPaymentDataSchema);
    expect(reply.status).toBe('Paid');
    expect(orderCells(env)).toMatchObject({ status: 'Paid', amount_paid: '30.00', balance_due: '0.00', paid_at: '2026-11-30T12:00:00.000Z' });
    expect(env.tabs.readRows('Payments').map((row) => row.date)).toEqual(['2026-11-20', '2026-11-30']);
  });

  it('warns before recording more than the balance, and records it when told to', async () => {
    const { env, call } = await shop();
    const warned = data(call('orders.addPayment', { orderId: 'o1', amount: 4000, method: 'venmo' }), ordersAddPaymentDataSchema);
    expect(warned.saved).toBe(false);
    expect(warned.warnings.join(' ')).toMatch(/\$40\.00 is more than the \$30\.00 balance/);
    expect(env.tabs.readRows('Payments')).toHaveLength(0);

    const saved = data(call('orders.addPayment', { orderId: 'o1', amount: 4000, method: 'venmo', override: true }), ordersAddPaymentDataSchema);
    expect(saved).toMatchObject({ saved: true, status: 'Paid' });
    // A number, so the formula guard doesn't turn the minus sign into text.
    expect(orderCells(env).balance_due).toBe('-10');
  });

  it('records a payment on an order that has no total yet without a warning', async () => {
    const { call } = await shop('Request', { total: '', deposit_required: '', balance_due: '' });
    const reply = data(call('orders.addPayment', { orderId: 'o1', amount: 500, method: 'other' }), ordersAddPaymentDataSchema);
    expect(reply).toEqual({ saved: true, status: 'Request', warnings: [], email: 'off' });
  });

  it('refuses bad amounts, methods and dates, and unknown orders', async () => {
    const { call } = await shop();
    expect(errorOf(call('orders.addPayment', { orderId: 'o1', amount: 0, method: 'venmo' }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringMatching(/above \$0/) });
    expect(errorOf(call('orders.addPayment', { orderId: 'o1', amount: 12.5, method: 'venmo' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('orders.addPayment', { orderId: 'o1', amount: 100, method: 'bitcoin' }))?.message).toMatch(/how the customer paid/);
    expect(errorOf(call('orders.addPayment', { orderId: 'o1', amount: 100, method: 'cash', date: 'soon' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('orders.addPayment', { orderId: 'nope', amount: 100, method: 'cash' }))?.code).toBe('NOT_FOUND');
  });

  it('keeps a formula typed as a note as plain text', async () => {
    const { env, call } = await shop();
    call('orders.addPayment', { orderId: 'o1', amount: 100, method: 'cash', note: '=HYPERLINK("x")' });
    expect(env.tabs.readRows('Payments')[0]?.note).toBe('\'=HYPERLINK("x")');
  });
});

describe('orders.deletePayment (P3-T03)', () => {
  it('removes the payment and moves a Paid order back', async () => {
    const { env, call } = await shop();
    call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'cash' });
    call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'cash' });
    const [first] = env.tabs.readRows('Payments');
    const reply = data(call('orders.deletePayment', { orderId: 'o1', paymentId: first?.payment_id }), orderStatusDataSchema);
    expect(reply.status).toBe('Request');
    expect(env.tabs.readRows('Payments')).toHaveLength(1);
    expect(orderCells(env)).toMatchObject({ status: 'Request', amount_paid: '15.00', balance_due: '15.00', paid_at: '' });
    expect(itemStatus(env)).toBe('Request');
  });

  it('refuses a payment that belongs to another order or doesn’t exist', async () => {
    const { env, call } = await shop();
    call('orders.addPayment', { orderId: 'o2', amount: 500, method: 'cash' });
    const theirs = env.tabs.readRows('Payments')[0]?.payment_id;
    expect(errorOf(call('orders.deletePayment', { orderId: 'o1', paymentId: theirs }))?.code).toBe('NOT_FOUND');
    expect(errorOf(call('orders.deletePayment', { orderId: 'o1', paymentId: 'pay_missing' }))?.code).toBe('NOT_FOUND');
    expect(env.tabs.readRows('Payments')).toHaveLength(1);
  });
});

describe('orders.setStatus (P3-T03)', () => {
  it('allows completion only after recording the full payment', async () => {
    const { env, call } = await shop('Paid');
    expect(call('orders.setStatus', { orderId: 'o1', status: 'Complete' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(call('orders.setStatus', { orderId: 'o1', status: 'Paid' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    call('orders.addPayment', { orderId: 'o1', amount: 3000, method: 'venmo' });
    expect(data(call('orders.setStatus', { orderId: 'o1', status: 'Complete' }), orderStatusDataSchema).status).toBe('Complete');
    expect(orderCells(env)).toMatchObject({ status: 'Complete', completed_at: '2026-11-30T12:00:00.000Z' });
    expect(itemStatus(env)).toBe('Complete');

    call('orders.setStatus', { orderId: 'o1', status: 'Canceled' });
    expect(orderCells(env)).toMatchObject({ status: 'Canceled', completed_at: '' });
    expect(itemStatus(env)).toBe('Canceled');
    expect(env.tabs.readRows('Log').at(-1)?.message).toMatch(/2026-0001.*Canceled/);
  });

  it('gives “total” stock back when an order is canceled, and takes it again if the order comes back (P5-T02)', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'pie', name: 'Pie', price: '30', stock_mode: 'total', stock: '1' }]);
    env.tabs.appendRows('OrderItems', [{ order_id: 'o1', line_no: '2', good_id: 'pie', good_name: 'Pie', qty: '2', order_status: 'Pending Deposit' }]);
    const stock = () => env.tabs.readRows('Goods').find((row) => row.good_id === 'pie')?.stock;

    call('orders.setStatus', { orderId: 'o1', status: 'Canceled' });
    expect(stock()).toBe('3');
    call('orders.setStatus', { orderId: 'o1', status: 'Canceled' });
    expect(stock()).toBe('3');
    call('orders.setStatus', { orderId: 'o1', status: 'Request' });
    expect(stock()).toBe('1');
    call('orders.setStatus', { orderId: 'o1', status: 'Paid' });
    expect(stock()).toBe('1');
  });

  it('refuses a status that isn’t one of the six', async () => {
    const { call } = await shop();
    expect(errorOf(call('orders.setStatus', { orderId: 'o1', status: 'Baking' }))?.message).toMatch(/Choose a status/);
  });
});

describe('orders.sendInvoice (P3-T03)', () => {
  it('keeps a Request unpaid and makes a long random invoice code once', async () => {
    const { env, call } = await shop('Request');
    expect(data(call('orders.sendInvoice', { orderId: 'o1' }), orderStatusDataSchema).status).toBe('Request');
    const sent = orderCells(env);
    expect(sent.invoice_token).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(sent.invoice_sent_at).toBe('2026-11-30T12:00:00.000Z');
    expect(itemStatus(env)).toBe('Request');

    env.clock.now = new Date('2026-12-01T12:00:00Z');
    call('orders.sendInvoice', { orderId: 'o1' });
    expect(orderCells(env)).toMatchObject({ invoice_token: sent.invoice_token, invoice_sent_at: '2026-12-01T12:00:00.000Z' });
  });

  it('does not confirm an unpaid order even without a deposit', async () => {
    const { call } = await shop('Request', { deposit_required: '0' });
    expect(data(call('orders.sendInvoice', { orderId: 'o1' }), orderStatusDataSchema).status).toBe('Request');
  });

  it('refuses an order that isn’t priced yet or is canceled', async () => {
    const unpriced = await shop('Request', { total: '' });
    expect(errorOf(unpriced.call('orders.sendInvoice', { orderId: 'o1' }))?.message).toMatch(/total above \$0/);
    const canceled = await shop('Canceled');
    expect(errorOf(canceled.call('orders.sendInvoice', { orderId: 'o1' }))?.code).toBe('BAD_REQUEST');
    expect(orderCells(canceled.env).invoice_token ?? '').toBe('');
  });
});

describe('emailing the customer (P5-T04)', () => {
  const SITE = 'https://baker.github.io/Bakedesk/';
  const withEmail = { customer_email: 'ada@example.com' };

  it.each(['Received from Ada & Bo <thanks>', '', '   '])('includes only a nonblank payment note in the receipt body (%j)', async (note) => {
    const { env, call } = await shop('Request', { ...withEmail, internal_notes: 'Private baker note' });
    const saved = data(call('orders.addPayment', { orderId: 'o1', amount: 3000, method: 'zelle', note, email: true, siteUrl: SITE }), ordersAddPaymentDataSchema);
    expect(saved).toMatchObject({ saved: true, status: 'Paid', email: 'sent' });
    const sent = env.mailbox[0];
    expect(sent?.subject).toBe('Your shop: Payment received 2026-0001');
    if (note.trim()) {
      expect(sent?.body).toContain(`Note from the baker: ${note}`);
      expect(sent?.htmlBody).toContain('Received from Ada &amp; Bo &lt;thanks&gt;');
      expect(data(call('orders.get', { orderId: 'o1' }), orderDetailSchema).payments[0]?.note).toBe(note);
    } else {
      expect(sent?.body).not.toContain('Note from the baker');
      expect(sent?.htmlBody).not.toContain('Note from the baker');
    }
    expect(JSON.stringify(sent)).not.toContain('Private baker note');
  });

  it('emails the invoice when asked, from the shop with replies going to the shop', async () => {
    const { env, call } = await shop('Request', withEmail);
    env.tabs.appendRows('Settings', [
      { key: 'business_name', value: 'Crumb & Co' },
      { key: 'contact_email', value: 'hello@crumb.example' },
    ]);
    const reply = data(call('orders.sendInvoice', { orderId: 'o1', email: true, siteUrl: SITE }), orderStatusDataSchema);
    expect(reply).toEqual({ status: 'Request', email: 'sent' });
    expect(env.mailbox).toHaveLength(1);
    const [sent] = env.mailbox;
    expect(sent).toMatchObject({ to: 'ada@example.com', name: 'Crumb & Co', replyTo: 'hello@crumb.example' });
    expect(sent?.htmlBody).toContain(`${SITE}#/i/${orderCells(env).invoice_token}`);
    expect(sent?.body).toContain('Due now: $30.00');
    expect(env.tabs.readRows('Log').some((row) => row.message === 'Emailed the invoice for order 2026-0001.')).toBe(true);
  });

  it('sends nothing when the box is off or the customer has no email', async () => {
    const off = await shop('Request', withEmail);
    expect(data(off.call('orders.sendInvoice', { orderId: 'o1', siteUrl: SITE }), orderStatusDataSchema).email).toBe('off');
    expect(off.env.mailbox).toHaveLength(0);
    const none = await shop('Request', { customer_email: 'not an email' });
    expect(data(none.call('orders.sendInvoice', { orderId: 'o1', email: true, siteUrl: SITE }), orderStatusDataSchema)).toEqual({
      status: 'Request',
      email: 'noAddress',
    });
    expect(none.env.mailbox).toHaveLength(0);
  });

  it('still sends the invoice when Gmail’s daily limit is reached or sending fails', async () => {
    const limited = await shop('Request', withEmail);
    limited.env.mailQuota = 0;
    expect(data(limited.call('orders.sendInvoice', { orderId: 'o1', email: true, siteUrl: SITE }), orderStatusDataSchema).email).toBe('limit');
    expect(orderCells(limited.env).invoice_sent_at).not.toBe('');

    const errors: string[] = [];
    const broken = await shop('Request', withEmail);
    broken.env.mail.send = () => {
      throw new Error('Service invoked too many times');
    };
    broken.env.logError = (line) => void errors.push(line);
    expect(data(broken.call('orders.sendInvoice', { orderId: 'o1', email: true, siteUrl: SITE }), orderStatusDataSchema)).toEqual({
      status: 'Request',
      email: 'failed',
    });
    expect(errors.join()).toMatch(/too many times/);
  });

  it('only links to an https site address', async () => {
    const { env, call } = await shop('Request', withEmail);
    for (const siteUrl of ['', 'javascript:alert(1)', 'http://baker.example/', `${SITE}#/admin`, 'https://a.example/"><script>']) {
      expect(errorOf(call('orders.sendInvoice', { orderId: 'o1', email: true, siteUrl }))?.code).toBe('BAD_REQUEST');
    }
    expect(env.mailbox).toHaveLength(0);
  });

  it('emails a receipt link when a payment is saved, but not when it only warns', async () => {
    const { env, call } = await shop('Pending Deposit', { ...withEmail, invoice_token: 'T'.repeat(32) });
    const warned = data(call('orders.addPayment', { orderId: 'o1', amount: 4000, method: 'venmo', email: true, siteUrl: SITE }), ordersAddPaymentDataSchema);
    expect(warned.saved).toBe(false);
    expect(env.mailbox).toHaveLength(0);

    const saved = data(call('orders.addPayment', { orderId: 'o1', amount: 1500, method: 'venmo', email: true, siteUrl: SITE }), ordersAddPaymentDataSchema);
    expect(saved).toMatchObject({ saved: true, email: 'sent' });
    expect(env.mailbox[0]?.body).toContain('We got your payment of $15.00');
    expect(env.mailbox[0]?.body).toContain('Balance due: $15.00');
    expect(env.mailbox[0]?.htmlBody).toContain(`${SITE}#/i/${'T'.repeat(32)}`);
  });
});

describe('orders.paymentNotReceived (OR-03)', () => {
  const SITE = 'https://baker.github.io/Bakedesk/';
  const withEmail = { customer_email: 'ada@example.com', invoice_token: 'T'.repeat(32) };

  it('clears “the customer says they sent payment” and emails what is still due', async () => {
    const { env, call } = await shop('Pending Deposit', withEmail);
    const reply = data(call('orders.paymentNotReceived', { orderId: 'o1', email: true, siteUrl: SITE }), orderStatusDataSchema);
    expect(reply).toEqual({ status: 'Request', email: 'sent' });
    expect(orderCells(env).status).toBe('Request');
    expect(orderCells(env).customer_marked_paid_at).toBe('');
    expect(env.mailbox[0]?.to).toBe('ada@example.com');
    expect(env.mailbox[0]?.subject).toMatch(/Payment not received yet 2026-0001$/);
    expect(env.mailbox[0]?.body).toContain('Still due: $30.00');
    expect(env.mailbox[0]?.htmlBody).toContain(`${SITE}#/i/${'T'.repeat(32)}`);
  });

  it('sends nothing when the box is off, and refuses when the customer never said they paid', async () => {
    const { env, call } = await shop('Pending Deposit', withEmail);
    expect(data(call('orders.paymentNotReceived', { orderId: 'o1' }), orderStatusDataSchema).email).toBe('off');
    expect(env.mailbox).toHaveLength(0);
    expect(errorOf(call('orders.paymentNotReceived', { orderId: 'o1' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('orders.paymentNotReceived', { orderId: 'nope' }))?.code).toBe('NOT_FOUND');
    expect(errorOf(call('orders.paymentNotReceived', { orderId: 'o1', email: true }))?.code).toBe('BAD_REQUEST');
  });

  it('refuses callers who aren’t signed in', async () => {
    const { env } = await shop('Pending Deposit', withEmail);
    const { handleRequest } = await import('./Main');
    const reply = handleRequest(JSON.stringify({ action: 'orders.paymentNotReceived', payload: { orderId: 'o1' } }), env);
    expect(errorOf(reply)?.code).toBe('UNAUTHORIZED');
    expect(orderCells(env).customer_marked_paid_at).not.toBe('');
  });
});
