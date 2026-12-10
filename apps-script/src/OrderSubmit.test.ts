import { describe, expect, it } from 'vitest';
import { orderSubmitDataSchema, storefrontDataSchema, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { OWNER, signedInShop, type TestEnv } from './testEnv';
import { orderDetailSchema } from '../../src/logic/orderContracts';
import { reportsOrdersDataSchema } from '../../src/logic/reportContracts';
import { bakeList, openOrdersReport } from '../../src/logic/reports';
import { readOrderGoods } from './OrderEditor';

const setSetting = (env: TestEnv, key: string, value: string) => {
  const index = env.tabs.readRows('Settings').findIndex((row) => row.key === key);
  env.tabs.updateCells('Settings', index, { value });
};

async function shop() {
  const { env, call } = await signedInShop();
  // Storefront requests are off by default since DR-01; these tests cover them for when they're on.
  setSetting(env, 'storefront_requests', 'TRUE');
  env.tabs.appendRows('Goods', [
    {
      good_id: 'g1',
      name: 'Cookies',
      allow_customer_notes: 'TRUE',
      allow_inspiration_photos: 'TRUE',
      price: '3',
      sort: '1',
      // Saved before options were removed (D-093); the script ignores it.
      options_json: JSON.stringify([{ name: 'Flavor', required: true, choices: [{ label: 'Plain', priceChange: 0 }, { label: 'Fancy', priceChange: 100 }] }]),
    },
    { good_id: 'g2', name: 'Fudge', price: '10', stock_mode: 'total', stock: '3', sort: '2' },
    { good_id: 'g3', name: 'Wedding Cake', price_type: 'variable', allow_inspiration_photos: 'TRUE', sort: '3' },
    { good_id: 'g4', name: 'Bread', price: '5', stock_mode: 'per_date', stock: '2', sort: '4' },
    { good_id: 'g5', name: 'Custom Cake', price_type: 'variable', allow_inspiration_photos: 'TRUE', sort: '5' },
  ]);
  const submit = (changes: Partial<OrderSubmitInput> = {}) =>
    handleRequest(JSON.stringify({ action: 'order.submit', payload: { ...base(), ...changes } }), env);
  const ok = (changes: Partial<OrderSubmitInput> = {}) => {
    const reply = submit(changes);
    if (!reply.ok) throw new Error(reply.error.message);
    return orderSubmitDataSchema.parse(reply.data);
  };
  const orders = () => env.tabs.readRows('Orders');
  return { env, call, submit, ok, orders };
}

function base(): OrderSubmitInput {
  return {
    customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
    dueDate: '2026-12-05',
    fulfillment: 'pickup',
    address: '',
    lines: [{ goodId: 'g1', qty: 2, note: 'Extra crispy' }],
    answers: [],
    notes: 'Thank you',
    termsAccepted: false,
    photos: [],
    website: '',
    elapsedMs: 20_000,
  };
}

describe('order.submit (P5-T01 part 3)', () => {
  it('saves separate choices at the same price and carries them to the invoice and emails', async () => {
    const { env, call, ok, orders } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}' });
    const reply = ok({ lines: [
      { goodId: 'g1', qty: 1, note: '', option: 'Round' },
      { goodId: 'g1', qty: 2, note: '', option: 'Square' },
    ] });
    expect(reply.total).toBe(900);
    expect(env.tabs.readRows('OrderItems').map((line) => [line.variant, line.unit_price, line.qty])).toEqual([
      ['Option: Round', '3.00', '1'], ['Option: Square', '3.00', '2'],
    ]);
    expect(reply.invoice?.order.lines.map((line) => line.variant)).toEqual(['Option: Round', 'Option: Square']);
    const email = env.mailbox.find((mail) => mail.to === 'ada@example.com');
    for (const text of ['1 × Cookies (Round)', '2 × Cookies (Square)']) {
      expect(email?.body).toContain(text);
      expect(email?.htmlBody).toContain(text);
    }
    expect(email?.body).not.toContain('Option:');
    expect(email?.htmlBody).not.toContain('Option:');
    const orderId = orders()[0]!.order_id!;
    const detail = call('orders.get', { orderId });
    expect(detail.ok && orderDetailSchema.parse(detail.data).lines.map((line) => line.variant)).toEqual(['Option: Round', 'Option: Square']);
    expect(call('orders.addPayment', { orderId, amount: 900, method: 'cash' }).ok).toBe(true);
    const filter = { from: '2026-12-05', to: '2026-12-05' };
    const report = call('reports.orders', filter);
    if (!report.ok) throw new Error(report.error.message);
    const reportOrders = reportsOrdersDataSchema.parse(report.data).orders;
    expect(openOrdersReport(reportOrders, filter).days[0]?.orders[0]?.lines.map((line) => line.variant)).toEqual(['Option: Round', 'Option: Square']);
    expect(bakeList(reportOrders, readOrderGoods(env, 'test').rows, [], filter).total.map((row) => [row.variant, row.qty])).toEqual([
      ['Option: Round', 1], ['Option: Square', 2],
    ]);
  });

  it('refuses oversized choices and safely saves formula-looking choice labels', async () => {
    const { env, submit, ok, orders } = await shop();
    expect(submit({ lines: [{ goodId: 'g1', qty: 1, note: '', option: 'x'.repeat(81) }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(orders()).toHaveLength(0);
    env.tabs.updateCells('Goods', 0, { options_json: JSON.stringify({ choices: ['=1+1 <b>'] }) });
    ok({ lines: [{ goodId: 'g1', qty: 1, note: '', option: '=1+1 <b>' }] });
    expect(env.tabs.readRows('OrderItems')[0]?.variant).toBe('Option: =1+1 <b>');
    const mail = env.mailbox.find((mail) => mail.to === 'ada@example.com')?.htmlBody;
    expect(mail).toContain('&lt;b&gt;');
    expect(mail).not.toContain('=1+1 <b>');
  });

  it.each([undefined, 'Gone'])('refuses a missing or stale option %j without writing an order', async (option) => {
    const { env, submit, orders } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}' });
    expect(submit({ lines: [{ goodId: 'g1', qty: 1, note: '', option }] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(orders()).toHaveLength(0);
    expect(env.tabs.readRows('OrderItems')).toHaveLength(0);
  });

  it('shares stock and maximum quantity across option lines', async () => {
    const { env, submit, orders } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}', stock_mode: 'total', stock: '3' });
    const lines = [{ goodId: 'g1', qty: 2, note: '', option: 'Round' }, { goodId: 'g1', qty: 2, note: '', option: 'Square' }];
    expect(submit({ lines })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    env.tabs.updateCells('Goods', 0, { stock: '10', max_qty: '3' });
    expect(submit({ lines })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(orders()).toHaveLength(0);
  });

  it.each(['', 'FALSE'])('refuses customer item notes when the saved setting is %j, without saving an order', async (setting) => {
    const { env, submit, orders } = await shop();
    env.tabs.updateCells('Goods', 0, { allow_customer_notes: setting });
    expect(submit()).toMatchObject({
      ok: false,
      error: { code: 'CONFLICT', message: expect.stringMatching(/Cookies.*doesn.t accept.*notes/) },
    });
    expect(orders()).toHaveLength(0);
    expect(env.tabs.readRows('OrderItems')).toHaveLength(0);
  });

  it('still accepts goods with notes off when no item note is supplied', async () => {
    const { env, ok } = await shop();
    env.tabs.updateCells('Goods', 0, { allow_customer_notes: 'FALSE' });
    ok({ lines: [{ goodId: 'g1', qty: 1, note: '' }] });
    expect(env.tabs.readRows('OrderItems')[0]?.item_note).toBe('');
  });

  it('allows the last second of the payment day in the shop timezone, but not the next day', async () => {
    const { env, ok, submit, orders } = await shop();
    setSetting(env, 'lead_time_days', '0');
    env.clock.now = new Date('2026-12-03T06:59:59Z');
    expect(ok().total).toBe(600);
    env.clock.now = new Date('2026-12-03T07:00:00Z');
    env.store.clear();
    expect(submit()).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('Ordering is closed') } });
    expect(orders()).toHaveLength(1);
  });

  it('offers the full invoice immediately but stays a Request with a saved payment deadline', async () => {
    const { env, ok, orders } = await shop();
    const reply = ok();
    expect(orders()[0]).toMatchObject({
      status: 'Request', payment_due_date: '2026-12-02', deposit_required: '6.00',
      invoice_sent_at: expect.any(String),
    });
    expect(orders()[0]?.invoice_sent_at).not.toBe('');
    const invoice = handleRequest(JSON.stringify({ action: 'invoice.get', payload: { token: reply.orderToken } }), env);
    expect(invoice).toMatchObject({ ok: true, data: { amountDue: 600, order: { status: 'Request', paymentDueDate: '2026-12-02' } } });
  });

  it('returns the payment details with the order, without counting it as the customer opening the invoice (PAY-CHECKOUT-03)', async () => {
    const { env, ok, orders } = await shop();
    setSetting(env, 'venmo_handle', 'annathan');
    const reply = ok();
    expect(reply.invoice).toMatchObject({
      amountDue: 600,
      paymentMethods: [{ method: 'venmo', handle: 'annathan' }],
      order: { orderNumber: '2026-0001', status: 'Request', paymentDueDate: '2026-12-02', invoiceSent: true },
    });
    expect(orders()[0]?.invoice_first_viewed_at).toBe('');
    expect(env.tabs.readRows('Log').some((row) => /opened the invoice/.test(row.message ?? ''))).toBe(false);
  });

  it('leaves out payment details when the baker sets the price', async () => {
    const { ok } = await shop();
    expect(ok({ lines: [{ goodId: 'g3', qty: 1, note: '' }] }).invoice).toBeUndefined();
  });

  it('blocks late checkout without calling available goods sold out', async () => {
    const { env, submit, orders } = await shop();
    setSetting(env, 'lead_time_days', '0');
    expect(submit({ dueDate: '2026-12-01' })).toMatchObject({
      ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('Ordering is closed') },
    });
    expect(orders()).toHaveLength(0);
  });

  it('emails the customer that their request arrived, and still alerts the owner (REQ-EMAIL-01)', async () => {
    const { env, ok } = await shop();
    setSetting(env, 'site_url', 'https://shop.example.com/');
    const reply = ok();
    const toCustomer = env.mailbox.filter((mail) => mail.to === 'ada@example.com');
    expect(toCustomer).toHaveLength(1);
    expect(toCustomer[0]?.subject).toContain('Order received 2026-0001');
    expect(toCustomer[0]?.subject).not.toContain('Test order');
    expect(toCustomer[0]?.body).toContain(`https://shop.example.com/#/i/${reply.orderToken}`);
    expect(env.mailbox.some((mail) => mail.to !== 'ada@example.com')).toBe(true);
  });

  it('sends the request-received email at most 4 times a day to one address, but still saves the order (REQ-EMAIL-02)', async () => {
    const { env, ok, orders } = await shop();
    const earlier = (count: number, createdAt: string, email = 'ADA@example.com') =>
      env.tabs.appendRows('Orders', Array.from({ length: count }, (_, index) => ({ order_id: `old${createdAt}${index}`, source: 'storefront', status: 'Request', customer_email: email, created_at: createdAt })));
    earlier(3, '2026-11-30T08:00:00.000Z');
    earlier(5, '2026-11-29T08:00:00.000Z');
    earlier(2, '2026-11-30T09:00:00.000Z', 'bo@example.com');
    const received = () => env.mailbox.filter((mail) => mail.to === 'ada@example.com' && mail.subject.includes('Order received'));
    ok();
    expect(received()).toHaveLength(1);
    env.store.clear();
    const fifth = ok();
    expect(received()).toHaveLength(1);
    expect(orders().some((row) => row.order_number === fifth.orderNumber)).toBe(true);
    expect(env.mailbox.filter((mail) => mail.to === OWNER)).toHaveLength(2);
  });

  it('sends no customer email when the request has only a phone number', async () => {
    const { env, ok } = await shop();
    ok({ customer: { name: 'Ada', email: '', phone: '555 010 0100' } });
    expect(env.mailbox.filter((mail) => mail.subject.includes('Order received'))).toHaveLength(0);
    expect(env.tabs.readRows('Orders')).toHaveLength(1);
  });

  it('saves a Request from the storefront, priced by the shop script, without signing in', async () => {
    const { env, ok, orders } = await shop();
    env.store.set(STOREFRONT_CACHE_KEY, 'old');
    const reply = ok();
    expect(reply).toMatchObject({ orderNumber: '2026-0001', total: 600, orderToken: expect.stringMatching(/^[A-Za-z0-9]{32}$/) });
    expect(env.tabs.readRows('Orders')[0]?.invoice_token).toBe(reply.orderToken);
    expect(orders()[0]).toMatchObject({
      status: 'Request',
      source: 'storefront',
      customer_name: 'Ada',
      customer_email: 'ada@example.com',
      due_date: '2026-12-05',
      fulfillment: 'pickup',
      customer_notes: 'Thank you',
      subtotal: '6.00',
      total: '6.00',
      deposit_required: '6.00',
      amount_paid: '0.00',
    });
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ good_name: 'Cookies', variant: '', unit_price: '3.00', item_note: 'Extra crispy' });
    expect(env.tabs.readRows('Customers')[0]).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('accepts a cart from an older page that still sends choices, saving no choice (D-093)', async () => {
    const { env, ok } = await shop();
    const oldLine = { goodId: 'g1', choices: { Flavor: 'Fancy' }, qty: 1, note: '' };
    expect(ok({ lines: [oldLine] as OrderSubmitInput['lines'] }).total).toBe(300);
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ variant: '', unit_price: '3.00' });
  });

  it('leaves the total blank when the baker sets a price', async () => {
    const { ok, orders } = await shop();
    expect(ok({ lines: [{ goodId: 'g3', qty: 1, note: '' }] }).total).toBeNull();
    expect(orders()[0]).toMatchObject({ status: 'Request', total: '' });
  });

  it('quietly drops bots: a filled honeypot or a form sent too fast', async () => {
    const { ok, orders } = await shop();
    expect(ok({ website: 'http://spam.example' })).toEqual({ orderNumber: '', total: null, orderToken: '' });
    expect(ok({ elapsedMs: 1200 })).toEqual({ orderNumber: '', total: null, orderToken: '' });
    expect(orders()).toHaveLength(0);
  });

  it('allows one request a minute per email or phone', async () => {
    const { env, submit, ok } = await shop();
    ok();
    const again = submit({ customer: { name: 'Ada', email: 'ADA@example.com ', phone: '' }, dueDate: '2026-12-06' });
    expect(again).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } });
    ok({ customer: { name: 'Bo', email: '', phone: '555-123-4567' } });
    expect(submit({ customer: { name: 'Bo', email: '', phone: '(555) 1234567' } })).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } });
    env.store.clear();
    ok({ dueDate: '2026-12-06' });
  });

  it('stops at 60 storefront requests a day', async () => {
    const { env, submit } = await shop();
    env.tabs.appendRows(
      'Orders',
      Array.from({ length: 60 }, (_, index) => ({ order_id: `o${index}`, source: 'storefront', status: 'Canceled', created_at: '2026-11-30T08:00:00.000Z' })),
    );
    expect(submit()).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } });
  });

  it('needs a name and an email or phone, and caps the lengths', async () => {
    const { submit } = await shop();
    expect(submit({ customer: { name: 'Ada', email: '', phone: '12' } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('email or a phone') } });
    expect(submit({ customer: { name: '', email: 'a@b.co', phone: '' } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ customer: { name: 'x'.repeat(81), email: 'a@b.co', phone: '' } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ notes: 'x'.repeat(1001) })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ lines: [{ goodId: 'g1', qty: 1, note: 'x'.repeat(501) }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ address: 'x'.repeat(201) })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ lines: [] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('refuses days that can’t be ordered and a paused shop', async () => {
    const { env, submit } = await shop();
    expect(submit({ dueDate: '2026-12-01' })).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('another day') } });
    env.tabs.appendRows('BlockedDates', [{ date: '2026-12-05', reason: 'Vacation' }]);
    expect(submit()).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE' } });
    setSetting(env, 'paused', 'TRUE');
    expect(submit({ dueDate: '2026-12-06' })).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('not taking') } });
  });

  it('refuses a full day', async () => {
    const { env, submit } = await shop();
    setSetting(env, 'max_orders_per_day', '1');
    env.tabs.appendRows('Orders', [{ order_id: 'o1', status: 'Confirmed', due_date: '2026-12-05' }]);
    expect(submit()).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('filled up') } });
  });

  it('holds stock: lowers “total” stock and counts each day’s stock, across lines of the same good', async () => {
    const { env, ok, submit } = await shop();
    const fudge = (qty: number) => ({ goodId: 'g2', qty, note: '' });
    expect(submit({ lines: [fudge(2), fudge(2)] })).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringContaining('Fudge') } });
    ok({ lines: [fudge(2)] });
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'g2')?.stock).toBe('1');

    const bread = { goodId: 'g4', qty: 2, note: '' };
    ok({ customer: { name: 'Bo', email: 'bo@example.com', phone: '' }, lines: [bread] });
    expect(submit({ customer: { name: 'Cy', email: 'cy@example.com', phone: '' }, lines: [bread] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    ok({ customer: { name: 'Cy', email: 'cy@example.com', phone: '' }, dueDate: '2026-12-06', lines: [bread] });
  });

  it('refuses goods that are gone', async () => {
    const { submit } = await shop();
    expect(submit({ lines: [{ goodId: 'nope', qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
  });

  it('checks delivery, terms and the order-form questions', async () => {
    const { env, submit, ok, orders } = await shop();
    expect(submit({ fulfillment: 'delivery', address: '1 Main St' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('pickup') } });
    setSetting(env, 'delivery_on', 'TRUE');
    expect(submit({ fulfillment: 'delivery' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('address') } });

    setSetting(env, 'terms_required', 'TRUE');
    expect(submit()).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('terms') } });

    env.tabs.appendRows('FormQuestions', [
      { question_id: 'q1', label: 'Pickup time', type: 'choice', options: 'Morning|Afternoon', required: 'TRUE', sort: '1', active: 'TRUE' },
      { question_id: 'q2', label: 'Occasion', type: 'text', required: 'FALSE', sort: '2', active: 'TRUE' },
    ]);
    expect(submit({ termsAccepted: true })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('Pickup time') } });
    expect(submit({ termsAccepted: true, answers: [{ questionId: 'q1', value: 'Midnight' }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });

    ok({
      termsAccepted: true,
      fulfillment: 'delivery',
      address: '1 Main St',
      answers: [{ questionId: 'q1', value: 'Morning' }, { questionId: 'q2', value: '' }, { questionId: 'zz', value: 'ignored' }],
    });
    expect(orders()[0]).toMatchObject({ fulfillment: 'delivery', address: '1 Main St' });
    expect(JSON.parse(orders()[0]?.answers_json ?? '')).toEqual([{ label: 'Pickup time', value: 'Morning' }]);
  });

  it('asks questions for certain goods or categories only when one of them is in the request (P5-T02)', async () => {
    const { env, submit, ok, orders } = await shop();
    env.tabs.appendRows('Categories', [{ category_id: 'cat-cakes', name: 'Cakes', sort: '1', active: 'TRUE' }]);
    env.tabs.updateCells('Goods', 2, { category_id: 'cat-cakes' });
    env.tabs.appendRows('FormQuestions', [
      { question_id: 'q1', label: 'Cookie tin?', type: 'text', required: 'TRUE', scope: 'good', scope_ids: 'Cookies', sort: '1', active: 'TRUE' },
      { question_id: 'q2', label: 'Cake message', type: 'text', required: 'TRUE', scope: 'category', scope_ids: 'cat-cakes', sort: '2', active: 'TRUE' },
    ]);
    const cake = { goodId: 'g3', qty: 1, note: '' };
    expect(submit()).toMatchObject({ ok: false, error: { message: expect.stringContaining('Cookie tin?') } });
    expect(submit({ lines: [cake] })).toMatchObject({ ok: false, error: { message: expect.stringContaining('Cake message') } });

    ok({ lines: [cake], answers: [{ questionId: 'q2', value: 'Happy birthday' }, { questionId: 'q1', value: 'not asked' }] });
    expect(JSON.parse(orders()[0]?.answers_json ?? '')).toEqual([{ label: 'Cake message', value: 'Happy birthday' }]);
  });

  it('puts formula-looking text in safely', async () => {
    const { env, ok, orders } = await shop();
    ok({ customer: { name: '=HYPERLINK("x")', email: 'ada@example.com', phone: '' }, lines: [{ goodId: 'g1', qty: 1, note: '=SUM(A1)' }] });
    expect(orders()[0]?.customer_name).toBe('\'=HYPERLINK("x")');
    expect(env.tabs.readRows('OrderItems')[0]?.item_note).toBe("'=SUM(A1)");
  });
});

describe('storefront.get ordering details (P5-T01 part 3)', () => {
  it('sends the rules, booked days, questions and pickup details the form needs', async () => {
    const { env, ok } = await shop();
    setSetting(env, 'default_pickup_address', '12 Oak Lane');
    setSetting(env, 'terms_text', 'No refunds.');
    env.tabs.appendRows('FormQuestions', [{ question_id: 'q1', label: 'Pickup time', type: 'choice', options: 'Morning|Noon +5', required: 'TRUE', sort: '1', active: 'TRUE' }]);
    env.tabs.appendRows('Orders', [{ order_id: 'old', status: 'Confirmed', due_date: '2026-11-01' }]);
    ok({ lines: [{ goodId: 'g4', qty: 1, note: '' }], answers: [{ questionId: 'q1', value: 'Noon' }] });

    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    const { ordering, goods } = storefrontDataSchema.parse(reply.data);
    expect(ordering).toMatchObject({
      today: '2026-11-30',
      rules: { paused: false, leadTimeDays: 3, maxOrdersPerDay: 5, bookingHorizonMonths: 3, blockedDates: [] },
      booked: [{ date: '2026-12-05', orders: 1, goods: { g4: 1 } }],
      questions: [{ questionId: 'q1', label: 'Pickup time', type: 'choice', options: ['Morning', 'Noon'], required: true, scope: 'all', scopeIds: [] }],
      pickupAddress: '12 Oak Lane',
      deliveryOn: false,
      requestsOn: true,
      termsText: 'No refunds.',
      termsRequired: false,
    });
    expect(goods.find((good) => good.goodId === 'g4')).toMatchObject({ dailyStock: 2, stockLeft: null });
    expect(JSON.stringify(ordering)).not.toContain('Ada');
  });
});

describe('order.submit inspiration photos (P5-T01 part 4)', () => {
  const PHOTO = '/9j/AAAA';
  const cake = [{ goodId: 'g5', qty: 1, note: '' }];
  const savedPhotos = (env: TestEnv) => [...env.files.entries()].filter(([, item]) => !item.folder);

  it('saves up to 3 photos in Drive under Customer inspiration/{order number}, link-shared, and lists them on the order', async () => {
    const { env, ok, orders } = await shop();
    ok({ lines: cake, photos: [PHOTO, PHOTO, PHOTO] });
    const photos = savedPhotos(env);
    expect(photos.map(([, item]) => item.name)).toEqual(['2026-0001-photo-1.jpg', '2026-0001-photo-2.jpg', '2026-0001-photo-3.jpg']);
    expect(photos.every(([, item]) => item.linkShared && !item.trashed)).toBe(true);
    const folder = env.files.get(photos[0]![1].parentId ?? '');
    expect(folder?.name).toBe('2026-0001');
    expect(env.files.get(folder?.parentId ?? '')?.name).toBe('Customer inspiration');
    expect(orders()[0]?.photo_file_ids).toBe(photos.map(([id]) => id).join(','));
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'drive_customer_photos_id')?.value).toBe(folder?.parentId);
  });

  it('drops notes and answers, and skips questions, when no chosen good allows customization (SF-CHECKOUT-01)', async () => {
    const { env, ok, orders } = await shop();
    env.tabs.appendRows('FormQuestions', [
      { question_id: 'q1', label: 'Pickup time', type: 'choice', options: 'Morning|Afternoon', required: 'TRUE', sort: '1', active: 'TRUE' },
    ]);
    ok({ lines: [{ goodId: 'g2', qty: 1, note: '' }], notes: 'Please write a rude word on it', answers: [{ questionId: 'q1', value: 'Morning' }], photos: [PHOTO] });
    expect(orders()[0]).toMatchObject({ customer_notes: '', answers_json: '[]', photo_file_ids: '' });
    expect(savedPhotos(env)).toEqual([]);
  });

  it('ignores photos when no chosen good allows them', async () => {
    const { env, ok, orders } = await shop();
    ok({ lines: [{ goodId: 'g2', qty: 1, note: '' }], photos: [PHOTO] });
    expect(savedPhotos(env)).toEqual([]);
    expect(orders()[0]?.photo_file_ids).toBe('');
  });

  it('refuses more than 3 photos, a non-JPEG and a photo over 800 KB', async () => {
    const { env, submit } = await shop();
    const tooBig = `/9j/${'A'.repeat(Math.ceil((800 * 1024) / 3) * 4)}`;
    for (const photos of [[PHOTO, PHOTO, PHOTO, PHOTO], ['iVBORw0KGgo='], [tooBig]]) {
      const reply = submit({ lines: cake, photos });
      expect(reply.ok ? '' : reply.error.code).toBe('BAD_REQUEST');
    }
    expect(savedPhotos(env)).toEqual([]);
  });

  it('saves no photos for a request it turns away', async () => {
    const { env, submit } = await shop();
    const reply = submit({ lines: cake, photos: [PHOTO], dueDate: '2020-01-01' });
    expect(reply.ok).toBe(false);
    expect(savedPhotos(env)).toEqual([]);
  });

  it('keeps the request when a photo fails to save, and notes it in the Log', async () => {
    const { env, ok, orders } = await shop();
    const save = env.drive.saveImage;
    let calls = 0;
    env.drive.saveImage = (folderId, name, base64) => {
      calls += 1;
      if (calls === 2) throw new Error('Drive is busy');
      return save(folderId, name, base64);
    };
    expect(ok({ lines: cake, photos: [PHOTO, PHOTO] }).orderNumber).toBe('2026-0001');
    expect(orders()[0]?.photo_file_ids.split(',')).toHaveLength(1);
    expect(env.tabs.readRows('Log').some((row) => (row.message ?? '').includes('photo 2'))).toBe(true);
  });
});


describe('order.submit with add-ons (ADDON-01)', () => {
  async function withAddOns() {
    const tools = await shop();
    tools.env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2', stock_mode: 'total', stock: '5' },
      { good_id: 'card', name: 'Card', kind: 'addon', price: '0' },
      { good_id: 'hid', name: 'Ribbon', kind: 'addon', price: '1', status: 'Hidden' },
    ]);
    const index = tools.env.tabs.readRows('Goods').findIndex((row) => row.good_id === 'g1');
    tools.env.tabs.updateCells('Goods', index, { addon_ids: 'gift | card | hid' });
    return tools;
  }

  it('prices each add-on from the Sheet at the good’s number, right after its good', async () => {
    const { env, ok } = await withAddOns();
    expect(ok({ lines: [{ goodId: 'g1', qty: 2, note: '', addOnIds: ['gift', 'card'] }] }).total).toBe(1000);
    expect(env.tabs.readRows('OrderItems').map((row) => [row.line_no, row.good_name, row.qty, row.line_total, row.addon_for])).toEqual([
      ['1', 'Cookies', '2', '6.00', ''],
      ['2', 'Gift box', '2', '4.00', '1'],
      ['3', 'Card', '2', '0.00', '1'],
    ]);
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'gift')?.stock).toBe('3');
  });

  it('lists the add-on under its good in the customer’s email', async () => {
    const { env, ok } = await withAddOns();
    ok({ lines: [{ goodId: 'g1', qty: 2, note: '', addOnIds: ['gift'] }] });
    const body = env.mailbox.find((mail) => mail.to === 'ada@example.com')?.body ?? '';
    expect(body).toContain('2 × Cookies');
    expect(body).toContain('+ 2 × Gift box');
    expect(body).not.toContain('2 × 2 ×');
  });

  it('refuses add-ons that are hidden, not offered on the good, an ordinary good, or sold out', async () => {
    const { submit, orders } = await withAddOns();
    const refused = (goodId: string, addOnIds: string[], qty = 1) => submit({ lines: [{ goodId, qty, note: '', addOnIds }] });
    expect(refused('g1', ['hid'])).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/isn’t offered anymore/) } });
    expect(refused('g2', ['gift'])).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(refused('g1', ['g2'])).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(refused('g1', ['gift'], 6)).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/Gift box/) } });
    expect(orders()).toHaveLength(0);
  });

  it('always adds a free gift at $0, whether or not it was sent, and leaves it off quietly once it runs out (ADDON-02)', async () => {
    const { env, ok } = await withAddOns();
    env.tabs.appendRows('Goods', [{ good_id: 'orn', name: 'Ornament', kind: 'addon', price: '3', addon_included: 'TRUE', stock_mode: 'total', stock: '3' }]);
    const index = env.tabs.readRows('Goods').findIndex((row) => row.good_id === 'g1');
    env.tabs.updateCells('Goods', index, { addon_ids: 'orn | gift | card' });
    expect(ok({ lines: [{ goodId: 'g1', qty: 2, note: '', addOnIds: ['gift'] }] }).total).toBe(1000);
    expect(env.tabs.readRows('OrderItems').map((row) => [row.line_no, row.good_name, row.line_total, row.addon_for])).toEqual([
      ['1', 'Cookies', '6.00', ''],
      ['2', 'Ornament', '0.00', '1'],
      ['3', 'Gift box', '4.00', '1'],
    ]);
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'orn')?.stock).toBe('1');
    ok({ customer: { name: 'Bo', email: 'bo@example.com', phone: '' }, lines: [{ goodId: 'g1', qty: 2, note: '', addOnIds: ['orn'] }] });
    expect(env.tabs.readRows('OrderItems').filter((row) => row.good_name === 'Ornament')).toHaveLength(1);
  });

  it('refuses ordering an add-on on its own', async () => {
    const { submit } = await withAddOns();
    expect(submit({ lines: [{ goodId: 'gift', qty: 1, note: '' }] })).toMatchObject({ ok: false });
  });
});

describe('storefront.get add-ons (ADDON-01)', () => {
  it('shows a good’s Active add-ons with their prices, and never shows an add-on on its own', async () => {
    const { env } = await shop();
    env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2', stock_mode: 'total', stock: '4', featured: 'TRUE' },
      { good_id: 'orn', name: 'Ornament', kind: 'addon', price: '3', addon_included: 'TRUE' },
      { good_id: 'hid', name: 'Ribbon', kind: 'addon', price: '1', status: 'Hidden' },
    ]);
    const index = env.tabs.readRows('Goods').findIndex((row) => row.good_id === 'g1');
    env.tabs.updateCells('Goods', index, { addon_ids: 'hid | gift | orn' });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get', payload: {} }), env);
    const data = storefrontDataSchema.parse((reply as { data: unknown }).data);
    expect(data.goods.map((good) => good.goodId)).not.toContain('gift');
    expect(data.goods.find((good) => good.goodId === 'g1')?.addOns).toEqual([
      { addOnId: 'gift', name: 'Gift box', description: '', price: 200, imageUrl: '', imageUrls: [], tagIds: [], stockLeft: 4, dailyStock: null, included: false },
      { addOnId: 'orn', name: 'Ornament', description: '', price: 0, imageUrl: '', imageUrls: [], tagIds: [], stockLeft: null, dailyStock: null, included: true },
    ]);
    expect(data.goods.find((good) => good.goodId === 'g2')?.addOns).toEqual([]);
  });
});
