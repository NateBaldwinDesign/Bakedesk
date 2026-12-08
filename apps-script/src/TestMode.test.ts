import { describe, expect, it } from 'vitest';
import { dropsListDataSchema, type DropsSaveInput } from '../../src/logic/dropContracts';
import { TEST_ORDER_NOTE } from '../../src/logic/email';
import { ordersDeleteTestsDataSchema, ordersListDataSchema } from '../../src/logic/orderContracts';
import { reportsOrdersDataSchema } from '../../src/logic/reportContracts';
import { scheduleDataSchema } from '../../src/logic/scheduleContracts';
import { settingsDataSchema } from '../../src/logic/contracts';
import { orderSubmitDataSchema, storefrontDataSchema, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop, type TestEnv } from './testEnv';

const setSetting = (env: TestEnv, key: string, value: string) => {
  const index = env.tabs.readRows('Settings').findIndex((row) => row.key === key);
  env.tabs.updateCells('Settings', index, { value });
};

// The test clock reads 2026-11-30. The test drop opens later, so only test mode can order from it.
const testDrop = (changes: Partial<DropsSaveInput> = {}): DropsSaveInput => ({
  dropId: '',
  name: 'Spring drop',
  message: '',
  pickupDate: '2026-12-20',
  opensOn: '2026-12-10',
  closesOn: '2026-12-18',
  goods: [{ goodId: 'g2', minQty: null, maxQty: null, qty: 5 }],
  ended: false,
  test: true,
  ...changes,
});

async function shop() {
  const { env, call } = await signedInShop();
  env.tabs.appendRows('Goods', [
    { good_id: 'g1', name: 'Cookies', price: '3', sort: '1' },
    { good_id: 'g2', name: 'Pie', price: '20', stock_mode: 'total', stock: '4', sort: '2' },
  ]);
  const data = <T>(reply: ReturnType<typeof call>, schema: { parse: (value: unknown) => T }): T => {
    if (!reply.ok) throw new Error(reply.error.message);
    return schema.parse(reply.data);
  };
  const code = data(call('settings.newTestLink'), settingsDataSchema).settings.test_link_code ?? '';
  const dropId = data(call('drops.save', testDrop()), dropsListDataSchema).drops[0]?.dropId ?? '';
  const submit = (changes: Partial<OrderSubmitInput> = {}) =>
    handleRequest(
      JSON.stringify({
        action: 'order.submit',
        payload: {
          customer: { name: 'Nate', email: 'nate@example.com', phone: '' },
          dueDate: '2026-12-20',
          fulfillment: 'pickup',
          address: '',
          lines: [{ goodId: 'g2', qty: 1, note: '' }],
          answers: [],
          notes: '',
          termsAccepted: false,
          photos: [],
          website: '',
          elapsedMs: 20_000,
          ...changes,
        },
      }),
      env,
    );
  const storefront = (testCode?: string) => {
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get', payload: testCode === undefined ? undefined : { testCode } }), env);
    return data(reply, storefrontDataSchema);
  };
  const goodStock = (goodId: string) => env.tabs.readRows('Goods').find((row) => row.good_id === goodId)?.stock;
  return { env, call, data, code, dropId, submit, storefront, goodStock };
}

describe('settings.newTestLink (TEST-01)', () => {
  it('saves a long random code, and a new one makes the old link stop working', async () => {
    const { call, data, code, storefront } = await shop();
    expect(code).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(storefront(code).testMode).toBe(true);
    const next = data(call('settings.newTestLink'), settingsDataSchema).settings.test_link_code ?? '';
    expect(next).not.toBe(code);
    expect(storefront(code).testMode).toBe(false);
    expect(storefront(next).testMode).toBe(true);
  });

  it('is for the baker only', async () => {
    const { env } = await shop();
    expect(handleRequest(JSON.stringify({ action: 'settings.newTestLink' }), env)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });
});

describe('storefront.get in test mode (TEST-01)', () => {
  it('hides a test drop from customers and shows it open with the test link', async () => {
    const { env, code, dropId, storefront } = await shop();
    const normal = storefront();
    expect(normal.testMode).toBe(false);
    expect(normal.drops).toEqual([]);
    expect(storefront('x'.repeat(32)).drops).toEqual([]);
    env.store.delete(STOREFRONT_CACHE_KEY);
    const test = storefront(code);
    expect(test.testMode).toBe(true);
    expect(test.drops).toEqual([expect.objectContaining({ dropId, state: 'open' })]);
    expect(test.ordering.requestsOn).toBe(true);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('never opens with a blank or short saved code', async () => {
    const { env, storefront } = await shop();
    setSetting(env, 'test_link_code', 'short');
    expect(storefront('short').testMode).toBe(false);
    setSetting(env, 'test_link_code', '');
    expect(storefront('').testMode).toBe(false);
  });
});

describe('order.submit in test mode (TEST-01)', () => {
  it('refuses a test drop order without the test link', async () => {
    const { dropId, submit, env } = await shop();
    expect(submit({ dropId })).toMatchObject({ ok: false });
    expect(env.tabs.readRows('Orders')).toHaveLength(0);
  });

  it('saves a real order marked Test, with no change to stock', async () => {
    const { dropId, submit, code, env, goodStock } = await shop();
    const reply = submit({ dropId, testCode: code });
    if (!reply.ok) throw new Error(reply.error.message);
    expect(orderSubmitDataSchema.parse(reply.data).orderToken).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({
      drop_id: dropId, is_test: 'TRUE', customer_name: 'Nate', status: 'Request',
      invoice_sent_at: '2026-11-30T12:00:00.000Z', invoice_first_viewed_at: '', deposit_required: '20.00',
    });
    expect(env.tabs.readRows('OrderItems')[0]?.order_status).toBe('Request');
    expect(goodStock('g2')).toBe('4');
    expect(env.mailbox.some((mail) => mail.subject.includes('test'))).toBe(true);
  });

  it('emails the test customer that their request arrived, marked as a test (REQ-EMAIL-01)', async () => {
    const { dropId, submit, code, env } = await shop();
    expect(submit({ dropId, testCode: code }).ok).toBe(true);
    const toCustomer = env.mailbox.filter((mail) => mail.to === 'nate@example.com');
    expect(toCustomer).toHaveLength(1);
    expect(toCustomer[0]?.subject).toContain('Test order: Order received');
  });

  it('doesn’t count test orders against the request-received email cap (REQ-EMAIL-02)', async () => {
    const { submit, code, env } = await shop();
    const request = { dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 1, note: '' }], testCode: code };
    for (let count = 0; count < 6; count += 1) expect(submit(request).ok).toBe(true);
    expect(env.mailbox.filter((mail) => mail.to === 'nate@example.com')).toHaveLength(6);
  });

  it('takes regular requests while they’re off, without the daily limit', async () => {
    const { submit, code, env } = await shop();
    setSetting(env, 'storefront_requests', 'FALSE');
    setSetting(env, 'paused', 'TRUE');
    const request = { dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 1, note: '' }] };
    expect(submit(request)).toMatchObject({ ok: false });
    for (let count = 0; count < 6; count += 1) expect(submit({ ...request, testCode: code }).ok).toBe(true);
    expect(env.tabs.readRows('Orders').every((row) => row.is_test === 'TRUE')).toBe(true);
  });
});

describe('test orders stay out of the real numbers (TEST-01)', () => {
  it('leaves them out of reports and the schedule, but lists them with a Test mark', async () => {
    const { call, data, submit, code } = await shop();
    expect(submit({ dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 1, note: '' }], testCode: code }).ok).toBe(true);
    const report = data(call('reports.orders', { from: '2026-12-01', to: '2026-12-31' }), reportsOrdersDataSchema);
    expect(report.orders).toEqual([]);
    expect(data(call('schedule.get', { month: '2026-12' }), scheduleDataSchema).orderCounts).toEqual({});
    expect(data(call('orders.list', { view: 'all' }), ordersListDataSchema).orders).toEqual([expect.objectContaining({ isTest: true })]);
  });

  it('marks the customer’s invoice email as a test', async () => {
    const { call, data, submit, code, env } = await shop();
    expect(submit({ dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 1, note: '' }], testCode: code }).ok).toBe(true);
    const orderId = data(call('orders.list', { view: 'all' }), ordersListDataSchema).orders[0]?.orderId ?? '';
    const reply = call('orders.sendInvoice', { orderId, email: true, siteUrl: 'https://baker.github.io/Bakedesk/' });
    expect(reply.ok).toBe(true);
    const mail = env.mailbox.find((sent) => sent.to === 'nate@example.com');
    expect(mail?.subject).toContain('Test order: ');
    expect(mail?.body).toContain(TEST_ORDER_NOTE);
  });
});

describe('orders.deleteTests (TEST-01)', () => {
  it('deletes only test orders, with their items and payments', async () => {
    const { call, data, submit, code, env } = await shop();
    setSetting(env, 'storefront_requests', 'TRUE');
    expect(submit({ dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 1, note: '' }] }).ok).toBe(true);
    expect(submit({ dueDate: '2026-12-08', lines: [{ goodId: 'g1', qty: 2, note: '' }], testCode: code }).ok).toBe(true);
    const testId = env.tabs.readRows('Orders').find((row) => row.is_test === 'TRUE')?.order_id ?? '';
    env.tabs.appendRows('Payments', [{ payment_id: 'p1', order_id: testId, amount: '6.00' }]);
    expect(data(call('orders.deleteTests'), ordersDeleteTestsDataSchema)).toEqual({ deleted: 1 });
    expect(env.tabs.readRows('Orders').map((row) => row.is_test)).toEqual(['FALSE']);
    expect(env.tabs.readRows('OrderItems').every((row) => row.order_id !== testId)).toBe(true);
    expect(env.tabs.readRows('Payments')).toEqual([]);
    expect(data(call('orders.deleteTests'), ordersDeleteTestsDataSchema)).toEqual({ deleted: 0 });
  });

  it('is for the baker only', async () => {
    const { env } = await shop();
    expect(handleRequest(JSON.stringify({ action: 'orders.deleteTests' }), env)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });
});

describe('drops.save with a test drop (TEST-01)', () => {
  it('lets a test drop share goods and dates with a real drop', async () => {
    const { call, data } = await shop();
    const real = { ...testDrop({ test: false, name: 'Real drop' }) };
    const reply = call('drops.save', real);
    expect(reply.ok).toBe(true);
    const drops = data(call('drops.list'), dropsListDataSchema).drops;
    expect(drops.map((drop) => drop.test ?? false).sort()).toEqual([false, true]);
  });
});
