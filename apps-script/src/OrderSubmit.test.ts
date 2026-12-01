import { describe, expect, it } from 'vitest';
import { orderSubmitDataSchema, storefrontDataSchema, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop, type TestEnv } from './testEnv';

const setSetting = (env: TestEnv, key: string, value: string) => {
  const index = env.tabs.readRows('Settings').findIndex((row) => row.key === key);
  env.tabs.updateCells('Settings', index, { value });
};

async function shop() {
  const { env } = await signedInShop();
  env.tabs.appendRows('Goods', [
    {
      good_id: 'g1',
      name: 'Cookies',
      price: '3',
      sort: '1',
      options_json: JSON.stringify([{ name: 'Flavor', required: true, choices: [{ label: 'Plain', priceChange: 0 }, { label: 'Fancy', priceChange: 100 }] }]),
    },
    { good_id: 'g2', name: 'Fudge', price: '10', stock_mode: 'total', stock: '3', sort: '2' },
    { good_id: 'g3', name: 'Wedding Cake', price_type: 'variable', sort: '3' },
    { good_id: 'g4', name: 'Bread', price: '5', stock_mode: 'per_date', stock: '2', sort: '4' },
  ]);
  const submit = (changes: Partial<OrderSubmitInput> = {}) =>
    handleRequest(JSON.stringify({ action: 'order.submit', payload: { ...base(), ...changes } }), env);
  const ok = (changes: Partial<OrderSubmitInput> = {}) => {
    const reply = submit(changes);
    if (!reply.ok) throw new Error(reply.error.message);
    return orderSubmitDataSchema.parse(reply.data);
  };
  const orders = () => env.tabs.readRows('Orders');
  return { env, submit, ok, orders };
}

function base(): OrderSubmitInput {
  return {
    customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
    dueDate: '2026-12-05',
    fulfillment: 'pickup',
    address: '',
    lines: [{ goodId: 'g1', choices: { Flavor: 'Fancy' }, qty: 2, note: 'Extra crispy' }],
    answers: [],
    notes: 'Thank you',
    termsAccepted: false,
    website: '',
    elapsedMs: 20_000,
  };
}

describe('order.submit (P5-T01 part 3)', () => {
  it('saves a Request from the storefront, priced by the shop script, without signing in', async () => {
    const { env, ok, orders } = await shop();
    env.store.set(STOREFRONT_CACHE_KEY, 'old');
    const reply = ok();
    expect(reply).toEqual({ orderNumber: '2026-0001', total: 800 });
    expect(orders()[0]).toMatchObject({
      status: 'Request',
      source: 'storefront',
      customer_name: 'Ada',
      customer_email: 'ada@example.com',
      due_date: '2026-12-05',
      fulfillment: 'pickup',
      customer_notes: 'Thank you',
      subtotal: '8.00',
      total: '8.00',
      deposit_required: '4.00',
      amount_paid: '0.00',
    });
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ good_name: 'Cookies', variant: 'Flavor: Fancy', unit_price: '4.00', item_note: 'Extra crispy' });
    expect(env.tabs.readRows('Customers')[0]).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('leaves the total blank when the baker sets a price', async () => {
    const { ok, orders } = await shop();
    expect(ok({ lines: [{ goodId: 'g3', choices: {}, qty: 1, note: '' }] }).total).toBeNull();
    expect(orders()[0]).toMatchObject({ status: 'Request', total: '' });
  });

  it('quietly drops bots: a filled honeypot or a form sent too fast', async () => {
    const { ok, orders } = await shop();
    expect(ok({ website: 'http://spam.example' })).toEqual({ orderNumber: '', total: null });
    expect(ok({ elapsedMs: 1200 })).toEqual({ orderNumber: '', total: null });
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
    const fudge = (qty: number) => ({ goodId: 'g2', choices: {}, qty, note: '' });
    expect(submit({ lines: [fudge(2), fudge(2)] })).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringContaining('Fudge') } });
    ok({ lines: [fudge(2)] });
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'g2')?.stock).toBe('1');

    const bread = { goodId: 'g4', choices: {}, qty: 2, note: '' };
    ok({ customer: { name: 'Bo', email: 'bo@example.com', phone: '' }, lines: [bread] });
    expect(submit({ customer: { name: 'Cy', email: 'cy@example.com', phone: '' }, lines: [bread] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    ok({ customer: { name: 'Cy', email: 'cy@example.com', phone: '' }, dueDate: '2026-12-06', lines: [bread] });
  });

  it('refuses goods that are gone and bad choices', async () => {
    const { submit } = await shop();
    expect(submit({ lines: [{ goodId: 'nope', choices: {}, qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(submit({ lines: [{ goodId: 'g1', choices: {}, qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(submit({ lines: [{ goodId: 'g1', choices: { Flavor: 'Gold' }, qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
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

  it('puts formula-looking text in safely', async () => {
    const { ok, orders } = await shop();
    ok({ customer: { name: '=HYPERLINK("x")', email: 'ada@example.com', phone: '' } });
    expect(orders()[0]?.customer_name).toBe('\'=HYPERLINK("x")');
  });
});

describe('storefront.get ordering details (P5-T01 part 3)', () => {
  it('sends the rules, booked days, questions and pickup details the form needs', async () => {
    const { env, ok } = await shop();
    setSetting(env, 'default_pickup_address', '12 Oak Lane');
    setSetting(env, 'terms_text', 'No refunds.');
    env.tabs.appendRows('FormQuestions', [{ question_id: 'q1', label: 'Pickup time', type: 'choice', options: 'Morning|Noon +5', required: 'TRUE', sort: '1', active: 'TRUE' }]);
    env.tabs.appendRows('Orders', [{ order_id: 'old', status: 'Confirmed', due_date: '2026-11-01' }]);
    ok({ lines: [{ goodId: 'g4', choices: {}, qty: 1, note: '' }], answers: [{ questionId: 'q1', value: 'Noon' }] });

    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    const { ordering, goods } = storefrontDataSchema.parse(reply.data);
    expect(ordering).toMatchObject({
      today: '2026-11-30',
      rules: { paused: false, leadTimeDays: 3, maxOrdersPerDay: 5, bookingHorizonMonths: 3, blockedDates: [] },
      booked: [{ date: '2026-12-05', orders: 1, goods: { g4: 1 } }],
      questions: [{ questionId: 'q1', label: 'Pickup time', type: 'choice', options: ['Morning', 'Noon'], required: true }],
      pickupAddress: '12 Oak Lane',
      deliveryOn: false,
      termsText: 'No refunds.',
      termsRequired: false,
    });
    expect(goods.find((good) => good.goodId === 'g4')).toMatchObject({ dailyStock: 2, stockLeft: null });
    expect(JSON.stringify(ordering)).not.toContain('Ada');
  });
});
