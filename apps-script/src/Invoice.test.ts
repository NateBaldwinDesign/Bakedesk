import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { invoiceDataSchema } from '../../src/logic/invoiceContracts';
import { orderDetailSchema, ordersListDataSchema } from '../../src/logic/orderContracts';
import { memoryDocStore, signedInShop, TEST_DROP_ROW } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const OTHER = 'Zzz999'.repeat(5) + 'zz';

const data = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return invoiceDataSchema.parse(reply.data);
};
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

/** A $30 order with a $15 deposit, its invoice sent, and another customer's order. */
async function shop(changes: Record<string, string> = {}) {
  const signedIn = await signedInShop();
  const { env } = signedIn;
  const { handleRequest } = await import('./Main');
  const visit = (action: string, payload?: unknown) => handleRequest(JSON.stringify({ action, payload }), env);
  const settings = env.tabs.readRows('Settings');
  const set = (key: string, value: string) => env.tabs.updateCells('Settings', settings.findIndex((row) => row.key === key), { value });
  set('venmo_handle', '@crumbs');
  set('zelle_contact', 'baker@example.com');
  set('default_pickup_address', '1 Main St');
  set('payment_notes', 'Deposits are non-refundable within 48 hours.');
  env.tabs.appendRows('Orders', [
    {
      order_id: 'o1',
      order_number: '2026-0001',
      status: 'Pending Deposit',
      customer_name: 'Ada',
      customer_email: 'ada@example.com',
      customer_phone: '555-0100',
      internal_notes: 'Secret baker note',
      due_date: '2026-12-10',
      fulfillment: 'pickup',
      subtotal: '30.00',
      total: '30.00',
      deposit_required: '15.00',
      amount_paid: '0',
      balance_due: '30.00',
      invoice_token: TOKEN,
      invoice_sent_at: '2026-11-29T10:00:00Z',
      ...changes,
    },
    { order_id: 'o2', order_number: '2026-0002', status: 'Request', customer_name: 'Quincy Vale', total: '10', invoice_token: OTHER },
  ]);
  env.tabs.appendRows('Goods', [{ good_id: 'pie', name: 'Pie', price: '30', stock_mode: 'total', stock: '1' }]);
  env.tabs.appendRows('OrderItems', [
    { order_id: 'o1', line_no: '1', good_id: 'pie', good_name: 'Pie', qty: '1', unit_price: '30', line_total: '30', order_status: 'Pending Deposit' },
    { order_id: 'o2', line_no: '1', good_name: 'Tart', qty: '1', order_status: 'Request' },
  ]);
  const cells = () => env.tabs.readRows('Orders').find((row) => row.order_id === 'o1') ?? {};
  const stock = () => env.tabs.readRows('Goods').find((row) => row.good_id === 'pie')?.stock;
  return { ...signedIn, visit, cells, stock };
}

describe('invoice.get (P5-T03)', () => {
  it('needs no sign-in and shows only this order, with the deposit due and the payment handles', async () => {
    const { visit } = await shop();
    const invoice = data(visit('invoice.get', { token: TOKEN }));
    expect(invoice.order).toMatchObject({ orderNumber: '2026-0001', customerName: 'Ada', place: '', total: 3000, invoiceSent: true });
    expect(invoice.order.lines).toEqual([{ goodName: 'Pie', variant: '', qty: 1, lineTotal: 3000, itemNote: '' }]);
    expect(invoice.amountDue).toBe(3000);
    expect(invoice.paymentMethods).toEqual([
      { method: 'venmo', handle: '@crumbs' },
      { method: 'zelle', handle: 'baker@example.com' },
    ]);
    expect(invoice.paymentNotes).toBe('Deposits are non-refundable within 48 hours.');
    expect(invoice.canCancel).toBe(true);
    const text = JSON.stringify(invoice);
    for (const secret of ['ada@example.com', '555-0100', 'Secret baker note', 'Quincy Vale', 'Tart', '2026-0002']) expect(text).not.toContain(secret);
  });

  it('shows the cash note with the payment methods, only once something is due (PAY-CASH-01)', async () => {
    const due = await shop();
    const setting = (key: string, value: string) =>
      due.env.tabs.updateCells('Settings', due.env.tabs.readRows('Settings').findIndex((row) => row.key === key), { value });
    setting('cash_note', 'Cash at pickup is fine.');
    expect(data(due.visit('invoice.get', { token: TOKEN })).cashNote).toBe('Cash at pickup is fine.');
    due.env.tabs.updateCells('Orders', 0, { invoice_sent_at: '' });
    expect(data(due.visit('invoice.get', { token: TOKEN })).cashNote).toBe('');
  });

  it('uses the storefront header logo and name setting (INV-HEADER-01)', async () => {
    const { env, visit } = await shop();
    const setting = (key: string, value: string) => env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === key), { value });
    setting('logo_file_id', 'a'.repeat(30));
    setting('header_logo_file_id', 'b'.repeat(30));
    setting('header_logo', 'header');
    setting('header_name_on', 'FALSE');
    const { shop: header } = data(visit('invoice.get', { token: TOKEN }));
    expect(header.headerLogoUrl).toContain('b'.repeat(30));
    expect(header.headerLogoDarkUrl).toBeUndefined();
    expect(header.headerNameOn).toBe(false);
  });

  it.each(['left', 'center', '', 'invalid'])('shares the validated email logo position with the invoice (%s)', async (value) => {
    const { env, visit } = await shop();
    env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === 'email_header_logo_align'), { value });
    expect(data(visit('invoice.get', { token: TOKEN })).shop).toHaveProperty('headerLogoAlign', value === 'center' ? 'center' : 'left');
  });

  it('stamps the first view once, after the invoice is sent', async () => {
    const { env, visit, cells } = await shop();
    visit('invoice.get', { token: TOKEN });
    const first = cells().invoice_first_viewed_at;
    expect(first).toBe('2026-11-30T12:00:00.000Z');
    expect(env.tabs.readRows('Log').at(-1)?.message).toMatch(/opened the invoice for order 2026-0001/);
    visit('invoice.get', { token: TOKEN });
    expect(env.tabs.readRows('Log').filter((row) => row.action === 'invoice.get')).toHaveLength(1);
  });

  it('doesn’t stamp the first view or alert the owner when checkout asks (PAY-CHECKOUT-03)', async () => {
    const { env, visit, cells } = await shop();
    visit('invoice.get', { token: TOKEN, checkout: true });
    expect(cells().invoice_first_viewed_at).toBe('');
    expect(env.tabs.readRows('Log').filter((row) => row.action === 'invoice.get')).toHaveLength(0);
    visit('invoice.get', { token: TOKEN });
    expect(cells().invoice_first_viewed_at).not.toBe('');
  });

  it('shows an estimate with no payment links before the invoice is sent', async () => {
    const { visit, cells } = await shop({ status: 'Request', invoice_sent_at: '' });
    const invoice = data(visit('invoice.get', { token: TOKEN }));
    expect(invoice.order.invoiceSent).toBe(false);
    expect(invoice.amountDue).toBeNull();
    expect(invoice.paymentMethods).toEqual([]);
    expect(invoice.paymentNotes).toBe('');
    expect(cells().invoice_first_viewed_at).toBe('');
  });

  it('gives the same not-found reply for a wrong, near or badly formed code', async () => {
    const { visit } = await shop();
    const near = `${TOKEN.slice(0, -1)}z`;
    for (const token of [near, 'short', `${TOKEN}'; DROP`, '']) {
      expect(errorOf(visit('invoice.get', { token }))?.code).toMatch(/NOT_FOUND|BAD_REQUEST/);
    }
    expect(errorOf(visit('invoice.get', { token: near }))?.message).toBe('We couldn’t find that order. Please check the link, or contact the shop.');
  });
});

describe('invoice.markSent (P5-T03)', () => {
  it('keeps successive payment notes with the original customer notes, even after verification', async () => {
    const { env, call, visit, cells } = await shop({ customer_notes: 'No walnuts, please.' });
    data(visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'Sent from Ada' }));
    expect(cells().customer_notes).toBe('No walnuts, please.\n\nPayment sent (Venmo, 2026-11-30T12:00:00.000Z):\nSent from Ada');
    env.clock.now = new Date('2026-11-30T12:02:00Z');
    env.cache.remove(`marksent:${env.sha256Hex(TOKEN)}`);
    data(visit('invoice.markSent', { token: TOKEN, method: 'zelle', note: 'The rest is from Bo' }));
    call('orders.addPayment', { orderId: 'o1', amount: 3000, method: 'zelle' });
    const detail = orderDetailSchema.parse((call('orders.get', { orderId: 'o1' }) as { data: unknown }).data);
    expect(detail.customerNotes).toContain('No walnuts, please.');
    expect(detail.customerNotes).toContain('Sent from Ada');
    expect(detail.customerNotes).toContain('Payment sent (Zelle, 2026-11-30T12:02:00.000Z):\nThe rest is from Bo');
    expect(detail.internalNotes).toBe('Secret baker note');
    expect(detail.customerMarkedPaidAt).toBe('');
    expect(JSON.stringify(data(visit('invoice.get', { token: TOKEN })))).not.toContain('The rest is from Bo');
  });

  it('leaves customer notes unchanged when no payment note is entered', async () => {
    const { visit, cells } = await shop({ customer_notes: 'Original request' });
    data(visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: '  ' }));
    expect(cells().customer_notes).toBe('Original request');
  });

  it('flags the order for the baker and notes the method in the Log', async () => {
    const { env, call, visit, cells } = await shop();
    const invoice = data(visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'Sent from Ada' }));
    expect(invoice.order.customerMarkedPaid).toBe(true);
    expect(cells().customer_marked_paid_at).toBe('2026-11-30T12:00:00.000Z');
    expect(env.tabs.readRows('Log').at(-1)?.message).toMatch(/sent payment for order 2026-0001 by Venmo: “Sent from Ada”/);
    const list = ordersListDataSchema.parse((call('orders.list', { view: 'all', search: '' }) as { data: unknown }).data);
    expect(list.orders.find((order) => order.orderId === 'o1')?.customerMarkedPaid).toBe(true);
  });

  it('allows one note a minute per order', async () => {
    const { visit } = await shop();
    visit('invoice.markSent', { token: TOKEN, method: 'zelle' });
    expect(errorOf(visit('invoice.markSent', { token: TOKEN, method: 'zelle' }))?.code).toBe('RATE_LIMITED');
  });

  it('refuses an overlong note and keeps a formula-looking note as plain text', async () => {
    const { env, visit, cells } = await shop();
    expect(errorOf(visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'x'.repeat(301) }))?.code).toBe('BAD_REQUEST');
    expect(cells().customer_marked_paid_at).toBe('');
    visit('invoice.markSent', { token: TOKEN, method: 'other', note: '=HYPERLINK("x")' });
    expect(String(env.tabs.readRows('Log').at(-1)?.message)).toMatch(/^The customer says/);
    expect(cells().customer_notes).toBe('Payment sent (Other, 2026-11-30T12:00:00.000Z):\n=HYPERLINK("x")');
  });

  it('refuses an invalid private link without changing notes or reporting payment', async () => {
    const { visit, cells } = await shop({ customer_notes: 'Original request' });
    for (const token of ['', 'short', 'x'.repeat(32)]) {
      expect(visit('invoice.markSent', { token, method: 'venmo', note: 'Not mine' }).ok).toBe(false);
    }
    expect(cells().customer_notes).toBe('Original request');
    expect(cells().customer_marked_paid_at).toBe('');
  });

  it('refuses when nothing is due yet', async () => {
    const { visit } = await shop({ invoice_sent_at: '' });
    expect(errorOf(visit('invoice.markSent', { token: TOKEN, method: 'venmo' }))?.code).toBe('BAD_REQUEST');
  });
});

describe('invoice.cancel (P5-T03, D-060)', () => {
  it('cancels an unpaid order, gives its stock back and marks it as canceled by the customer', async () => {
    const { call, visit, cells, stock } = await shop();
    const invoice = data(visit('invoice.cancel', { token: TOKEN }));
    expect(invoice.order).toMatchObject({ status: 'Canceled', canceledByCustomer: true });
    expect(invoice.canCancel).toBe(false);
    expect(invoice.paymentMethods).toEqual([]);
    expect(cells()).toMatchObject({ status: 'Canceled', canceled_by_customer_at: '2026-11-30T12:00:00.000Z' });
    expect(stock()).toBe('2');

    const detail = orderDetailSchema.parse((call('orders.get', { orderId: 'o1' }) as { data: unknown }).data);
    expect(detail.canceledByCustomerAt).toBe('2026-11-30T12:00:00.000Z');
    call('orders.setStatus', { orderId: 'o1', status: 'Request' });
    expect(cells().canceled_by_customer_at).toBe('');
  });

  it('refuses once a payment is recorded or the order is confirmed', async () => {
    const paid = await shop();
    paid.call('orders.addPayment', { orderId: 'o1', amount: 500, method: 'cash' });
    expect(errorOf(paid.visit('invoice.cancel', { token: TOKEN }))?.code).toBe('BAD_REQUEST');
    const confirmed = await shop({ status: 'Confirmed' });
    expect(errorOf(confirmed.visit('invoice.cancel', { token: TOKEN }))?.code).toBe('BAD_REQUEST');
    expect(confirmed.cells().status).toBe('Confirmed');
  });
});

describe('order page copy in Firestore (FB-07)', () => {
  const COPY = `invoices/${TOKEN}`;
  async function withStore(changes: Record<string, string> = {}) {
    const opened = await shop(changes);
    const store = memoryDocStore();
    opened.env.firestore = () => store;
    const copy = () => {
      const saved = store.docs.get(COPY)?.data.data;
      return typeof saved === 'string' ? invoiceDataSchema.parse(JSON.parse(saved)) : null;
    };
    return { ...opened, store, copy };
  }

  it('saves what the customer sees, and skips the write when nothing changed', async () => {
    const { visit, store, copy } = await withStore();
    const invoice = data(visit('invoice.get', { token: TOKEN }));
    expect(copy()).toEqual(invoice);
    expect(store.docs.get(COPY)?.data.publishedAt).toBe('2026-11-30T12:00:00.000Z');
    const writes = store.commits.length;
    visit('invoice.get', { token: TOKEN });
    expect(store.commits.length).toBe(writes);
  });

  it('keeps the copy current after the customer pays, cancels, or the baker sends the invoice', async () => {
    const paying = await withStore();
    paying.visit('invoice.markSent', { token: TOKEN, method: 'venmo' });
    expect(paying.copy()?.order.customerMarkedPaid).toBe(true);

    const canceling = await withStore();
    canceling.visit('invoice.cancel', { token: TOKEN });
    expect(canceling.copy()?.order.status).toBe('Canceled');

    const sending = await withStore({ invoice_sent_at: '' });
    sending.call('orders.sendInvoice', { orderId: 'o1', email: false });
    expect(sending.copy()?.order.invoiceSent).toBe(true);
  });

  it('removes the copy once the link no longer finds an order', async () => {
    const { env, visit, store } = await withStore();
    visit('invoice.get', { token: TOKEN });
    env.tabs.deleteRow('Orders', env.tabs.readRows('Orders').findIndex((row) => row.order_id === 'o1'));
    expect(errorOf(visit('invoice.get', { token: TOKEN }))?.code).toBe('NOT_FOUND');
    expect(store.docs.has(COPY)).toBe(false);
  });

  it('still answers the customer when Firestore fails', async () => {
    const { visit, store } = await withStore();
    store.beforeCommit = () => {
      throw new Error('Firestore is down');
    };
    expect(data(visit('invoice.get', { token: TOKEN })).order.orderNumber).toBe('2026-0001');
  });
});

describe('drop pickup times on the order page (DROP-PICKUP-01)', () => {
  it('shows the drop’s times, unless the order has its own or moved to another day', async () => {
    const { env, visit } = await shop({ drop_id: TEST_DROP_ROW.drop_id });
    env.tabs.appendRows('Drops', [{ ...TEST_DROP_ROW, pickup_from: '14:00', pickup_until: '16:00' }]);
    const times = () => data(visit('invoice.get', { token: TOKEN })).order;
    expect(times()).toMatchObject({ pickupFrom: '14:00', pickupUntil: '16:00' });
    env.tabs.updateCells('Orders', 0, { due_time: '10:00' });
    expect(times()).toMatchObject({ pickupFrom: '10:00', pickupUntil: '' });
    env.tabs.updateCells('Orders', 0, { due_time: '', due_date: '2026-12-11' });
    expect(times()).toMatchObject({ pickupFrom: '', pickupUntil: '' });
  });
});

describe('order links (P5-T03)', () => {
  it('gives every new storefront and manual order its own link code', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
    call('orders.save', {
      dropId: TEST_DROP_ROW.drop_id,
      customer: { name: 'Cy', email: '', phone: '' },
      dueDate: '2026-12-12',
      fulfillment: 'pickup',
      lines: [{ goodId: null, name: 'Cake', qty: 1, unitPrice: 1000 }],
    });
    const added = env.tabs.readRows('Orders').at(-1);
    expect(added?.invoice_token).toMatch(/^[A-Za-z0-9]{32}$/);
  });
});

describe('private pickup place (DELIVERY-01)', () => {
  async function ready(cells: Record<string, string>, paid = true) {
    const signedIn = await shop(cells);
    const { env } = signedIn;
    env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === 'pickup_instructions'), { value: 'Please knock.' });
    if (paid) env.tabs.appendRows('Payments', [{ payment_id: 'p1', order_id: 'o1', date: '2026-11-29', amount: '30.00' }]);
    return signedIn;
  }

  it('shows once the order is paid', async () => {
    const { visit } = await ready({ status: 'Paid' });
    expect(data(visit('invoice.get', { token: TOKEN })).order).toMatchObject({ status: 'Paid', place: '1 Main St', pickupInstructions: 'Please knock.' });
  });

  it.each<[string, Record<string, string>, boolean]>([
    ['a request', { status: 'Request' }, false],
    ['an unpaid order marked paid by hand in the Sheet', { status: 'Paid' }, false],
    ['a finished order', { status: 'Complete' }, true],
    ['a canceled order', { status: 'Canceled' }, true],
    ['a delivery', { status: 'Paid', fulfillment: 'delivery', address: '9 Oak St' }, true],
  ])('never shows for %s', async (_name, cells, paid) => {
    const { visit } = await ready(cells, paid);
    expect(JSON.stringify(visit('invoice.get', { token: TOKEN }))).not.toMatch(/1 Main St|Please knock/);
  });

  it('offers a tip only once the order is complete', async () => {
    expect(data((await ready({ status: 'Paid' })).visit('invoice.get', { token: TOKEN })).tipMethods).toBeUndefined();
    expect(data((await ready({ status: 'Complete' })).visit('invoice.get', { token: TOKEN })).tipMethods?.[0]).toEqual({ method: 'venmo', handle: '@crumbs' });
  });

  it('refreshes the saved copy when the baker adds or removes a payment, and at status changes', async () => {
    const { env, call } = await ready({}, false);
    let copy = '';
    env.firestore = () => ({ commit: (writes: { data?: { data?: string } }[]) => writes.forEach((write) => { if (write.data?.data) copy = write.data.data; }) }) as never;
    const pay = call('orders.addPayment', { orderId: 'o1', date: '2026-11-30', amount: 3000, method: 'venmo', reference: '', note: '' });
    expect(pay).toMatchObject({ ok: true });
    expect(copy).toContain('1 Main St');
    const paymentId = env.tabs.readRows('Payments')[0]?.payment_id;
    expect(call('orders.deletePayment', { orderId: 'o1', paymentId })).toMatchObject({ ok: true });
    expect(copy).not.toBe('');
    expect(copy).not.toContain('1 Main St');
  });
});
