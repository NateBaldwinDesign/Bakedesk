import { describe, expect, it } from 'vitest';
import { dropsListDataSchema, type DropsSaveInput } from '../../src/logic/dropContracts';
import { invoiceDataSchema } from '../../src/logic/invoiceContracts';
import { ordersListDataSchema, orderStatusDataSchema } from '../../src/logic/orderContracts';
import { buildShopTheme } from '../../src/logic/theme';
import { orderSubmitDataSchema, storefrontDataSchema, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { OWNER, signedInShop, type TestEnv } from './testEnv';

const setSetting = (env: TestEnv, key: string, value: string) => {
  const index = env.tabs.readRows('Settings').findIndex((row) => row.key === key);
  env.tabs.updateCells('Settings', index, { value });
};

// The test clock reads 2026-11-30; lead time is 3 days, so a regular request can't be for December 1.
const holiday = (changes: Partial<DropsSaveInput> = {}): DropsSaveInput => ({
  dropId: '',
  name: 'Holiday drop',
  message: 'Pick up Tuesday at the farm stand.',
  pickupDate: '2026-12-01',
  opensOn: '2026-11-28',
  closesOn: '2026-11-30',
  goods: [
    { goodId: 'g1', minQty: 2, maxQty: 6, qty: null },
    { goodId: 'g2', minQty: null, maxQty: null, qty: 5 },
  ],
  ended: false,
  ...changes,
});

async function shop() {
  const { env, call } = await signedInShop();
  env.tabs.appendRows('Goods', [
    { good_id: 'g1', name: 'Cookies', price: '3', min_qty: '12', available_weekdays: '6', sort: '1' },
    { good_id: 'g2', name: 'Pie', price: '20', sort: '2' },
    { good_id: 'g3', name: 'Wedding Cake', price_type: 'variable', sort: '3' },
    { good_id: 'g4', name: 'Bread', price: '5', sort: '4' },
  ]);
  setSetting(env, 'storefront_requests', 'TRUE');
  setSetting(env, 'payment_policy_days', '1');
  const save = (changes: Partial<DropsSaveInput> = {}) => call('drops.save', holiday(changes));
  const saved = (changes: Partial<DropsSaveInput> = {}) => {
    const reply = save(changes);
    if (!reply.ok) throw new Error(reply.error.message);
    return dropsListDataSchema.parse(reply.data);
  };
  const order = (changes: Partial<OrderSubmitInput> = {}) =>
    handleRequest(
      JSON.stringify({
        action: 'order.submit',
        payload: {
          customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
          dueDate: '2026-12-01',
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
  return { env, call, save, saved, order };
}

describe('drop pickup times (DROP-PICKUP-01)', () => {
  const times = { pickupFrom: '14:00', pickupUntil: '16:00' };

  it('saves the times, shows them to customers, and keeps them when an older app saves', async () => {
    const { env, saved } = await shop();
    const drop = saved(times).drops[0]!;
    expect(drop).toMatchObject(times);
    const store = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    expect(store.ok && storefrontDataSchema.parse(store.data).drops?.[0]).toMatchObject(times);
    expect(saved({ dropId: drop.dropId }).drops[0]).toMatchObject(times);
    expect(saved({ dropId: drop.dropId, pickupFrom: '', pickupUntil: '' }).drops[0]).toMatchObject({ pickupFrom: '', pickupUntil: '' });
  });

  it('refuses times that don’t work', async () => {
    const { save } = await shop();
    expect(save({ pickupFrom: '16:00', pickupUntil: '14:00' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(save({ pickupUntil: '14:00' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(save({ pickupFrom: '=1+1' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('adds its columns to an older Sheet on the first save', async () => {
    const { env, saved } = await shop();
    const old = env.sheet.get('Drops')!;
    env.sheet.set('Drops', { headers: old.headers.filter((name) => !name.startsWith('pickup_from') && !name.startsWith('pickup_until')), rows: [] });
    expect(saved(times).drops[0]).toMatchObject(times);
    expect(env.sheet.get('Drops')!.headers).toEqual(expect.arrayContaining(['pickup_from', 'pickup_until']));
  });
});

describe('drops.save and drops.list (BK-02)', () => {
  it('publishes good options in a drop and shares its quantity limit between choices', async () => {
    const { env, call, saved, order } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}' });
    const dropId = saved().drops[0]!.dropId;
    const storefront = call('storefront.get');
    if (!storefront.ok) throw new Error(storefront.error.message);
    expect(storefrontDataSchema.parse(storefront.data).drops?.[0]?.goods.find((good) => good.goodId === 'g1')?.options).toEqual(['Round', 'Square']);
    expect(order({ dropId, lines: [{ goodId: 'g1', qty: 4, note: '', option: 'Round' }, { goodId: 'g1', qty: 4, note: '', option: 'Square' }] })).toMatchObject({
      ok: false, error: { code: 'BAD_REQUEST' },
    });
    const reply = order({ dropId, lines: [{ goodId: 'g1', qty: 2, note: '', option: 'Round' }, { goodId: 'g1', qty: 2, note: '', option: 'Square' }] });
    expect(reply).toMatchObject({ ok: true, data: { total: 1200 } });
    expect(env.tabs.readRows('OrderItems').map((line) => line.variant)).toEqual(['Option: Round', 'Option: Square']);
  });

  it('saves a drop and lists it with how much is ordered', async () => {
    const { saved, call } = await shop();
    const list = saved();
    expect(list.today).toBe('2026-11-30');
    expect(list.drops).toEqual([expect.objectContaining({ name: 'Holiday drop', dropId: expect.stringMatching(/^drop_/), ordered: {} })]);
    const dropId = list.drops[0]?.dropId ?? '';
    const again = saved({ dropId, name: 'Holiday pies' });
    expect(again.drops.map((drop) => drop.name)).toEqual(['Holiday pies']);
    const reply = call('drops.list');
    expect(reply.ok && dropsListDataSchema.parse(reply.data).drops).toHaveLength(1);
  });

  it('adds a drop under the ID the admin made; a resend changes it, and a badly shaped ID is refused (D-215)', async () => {
    const { env, saved, save } = await shop();
    expect(saved({ dropId: 'drop_abc123defg', isNew: true }).drops.map((drop) => drop.dropId)).toEqual(['drop_abc123defg']);
    expect(saved({ dropId: 'drop_abc123defg', isNew: true, name: 'Holiday pies' }).drops.map((drop) => drop.name)).toEqual(['Holiday pies']);
    expect(save({ dropId: 'good_abc123defg', isNew: true, pickupDate: '2027-02-10', opensOn: '2027-02-01', closesOn: '2027-02-08' })).toMatchObject({
      ok: false, error: { code: 'BAD_REQUEST' },
    });
    expect(env.tabs.readRows('Drops')).toHaveLength(1);
  });

  it('lists each drop’s total sales from its recorded payments, refunds included (DROP-SALES-01)', async () => {
    const { env, call, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    for (const name of ['Ada', 'Bo', 'Cy', 'Di']) {
      const reply = order({ dropId, customer: { name, email: `${name.toLowerCase()}@example.com`, phone: '' } });
      if (!reply.ok) throw new Error(reply.error.message);
    }
    const [paid, refunded, canceled, test] = env.tabs.readRows('Orders').map((row) => row.order_id ?? '');
    env.tabs.updateCells('Orders', 2, { status: 'Canceled' });
    env.tabs.updateCells('Orders', 3, { is_test: 'TRUE' });
    env.tabs.appendRows('Orders', [{ order_id: 'loose', status: 'Open', due_date: '2026-12-01' }]);
    env.tabs.appendRows('Payments', [
      { payment_id: 'p1', order_id: paid, amount: '20' },
      { payment_id: 'p2', order_id: refunded, amount: '20' },
      { payment_id: 'p3', order_id: refunded, amount: '-5' },
      { payment_id: 'p4', order_id: canceled, amount: '7.50' },
      { payment_id: 'p5', order_id: test, amount: '20' },
      { payment_id: 'p6', order_id: 'loose', amount: '99' },
    ]);
    const sales = () => {
      const reply = call('drops.list');
      if (!reply.ok) throw new Error(reply.error.message);
      return dropsListDataSchema.parse(reply.data).drops[0]?.sales;
    };
    expect(sales()).toBe(4250);
    saved({ dropId, test: true });
    expect(sales()).toBe(6250);
  });

  it('is for the signed-in baker only', async () => {
    const { env } = await shop();
    const reply = handleRequest(JSON.stringify({ action: 'drops.list' }), env);
    expect(reply.ok ? '' : reply.error.code).toBe('UNAUTHORIZED');
  });

  it('refuses dates out of order, goods without a set price, and a good already in another drop', async () => {
    const { save, saved } = await shop();
    expect(save({ closesOn: '2026-12-02' })).toMatchObject({ ok: false, error: { message: expect.stringMatching(/close by its pickup day/) } });
    expect(save({ goods: [{ goodId: 'g3', minQty: null, maxQty: null, qty: null }] })).toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/Wedding Cake needs a set price/) },
    });
    expect(save({ goods: [{ goodId: 'g1', minQty: 6, maxQty: 2, qty: null }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    saved();
    expect(save({ name: 'Second' })).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/Cookies is already in the drop/) } });
  });

  it('refuses an add-on in a drop (ADDON-01)', async () => {
    const { env, save } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'gift', name: 'Gift box', price: '2', kind: 'addon' }]);
    expect(save({ goods: [{ goodId: 'gift', minQty: null, maxQty: null, qty: null }] })).toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/Gift box is an add-on/) },
    });
  });

  it('allows one drop at a time: refuses one that overlaps another drop that isn’t closed (DR-01)', async () => {
    const { save, saved } = await shop();
    const first = saved().drops[0]?.dropId ?? '';
    const bread = [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }];
    expect(save({ name: 'Bread drop', goods: bread, opensOn: '2026-12-01', closesOn: '2026-12-02', pickupDate: '2026-12-03' })).toMatchObject({
      ok: false,
      error: { code: 'CONFLICT', message: expect.stringMatching(/overlap “Holiday drop”/) },
    });
    expect(saved({ name: 'Bread drop', goods: bread, opensOn: '2026-12-02', closesOn: '2026-12-03', pickupDate: '2026-12-04' }).drops).toHaveLength(2);
    // Saving the first drop again doesn't clash with itself, and an ended drop never clashes.
    expect(saved({ dropId: first }).drops).toHaveLength(2);
    expect(saved({ name: 'Old', goods: bread, ended: true, opensOn: '2026-12-02', closesOn: '2026-12-03', pickupDate: '2026-12-04' }).drops).toHaveLength(3);
  });

  it('saves which goods the drop features', async () => {
    const { saved } = await shop();
    const list = saved({ goods: [{ goodId: 'g1', minQty: null, maxQty: null, qty: null, featured: true }, { goodId: 'g2', minQty: null, maxQty: null, qty: null }] });
    expect(list.drops[0]?.goods.map((item) => item.featured)).toEqual([true, false]);
  });
});

describe('drop page short names (SITE-02)', () => {
  it('saves a short name once, keeps it after a rename, and makes one for older drops without one', async () => {
    const { env, saved } = await shop();
    const first = saved().drops[0]!;
    expect(first.slug).toBe('holiday-drop-2026');
    expect(env.tabs.readRows('Drops')[0]?.slug).toBe('holiday-drop-2026');
    const renamed = saved({ dropId: first.dropId, name: 'Winter pies' }).drops[0]!;
    expect(renamed.slug).toBe('holiday-drop-2026');
    env.tabs.appendRows('Drops', [
      { drop_id: 'drop_old', name: 'Holiday drop', pickup_date: '2026-10-01', opens_on: '2026-09-01', closes_on: '2026-09-30', goods_json: '[]', ended: 'TRUE', slug: '' },
    ]);
    const next = saved({ name: 'Holiday drop', pickupDate: '2026-12-20', opensOn: '2026-12-10', closesOn: '2026-12-12', goods: [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }] });
    expect(next.drops.map((drop) => drop.slug)).toEqual(['holiday-drop-2026-3', 'holiday-drop-2026', 'holiday-drop-2026-2']);
  });

  it('ignores a short name typed badly into the Sheet and makes a new one', async () => {
    const { env, saved } = await shop();
    saved();
    env.tabs.updateCells('Drops', 0, { slug: '../Admin' });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    expect(reply.ok && storefrontDataSchema.parse(reply.data).drops?.[0]?.slug).toBe('holiday-drop-2026');
  });

  it('lists ended real drops for their pages, never test drops or customer details', async () => {
    const { env, saved } = await shop();
    saved();
    saved({ name: 'Fall pies', pickupDate: '2026-10-01', opensOn: '2026-09-01', closesOn: '2026-09-30', goods: [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }] });
    saved({ name: 'Trial', pickupDate: '2026-09-01', opensOn: '2026-08-01', closesOn: '2026-08-30', test: true, goods: [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }] });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops?.[0]?.slug).toBe('holiday-drop-2026');
    expect(data?.pastDrops?.map(({ slug, name, state, pickupDate }) => ({ slug, name, state, pickupDate }))).toEqual([
      { slug: 'fall-pies-2026', name: 'Fall pies', state: 'closed', pickupDate: '2026-10-01' },
    ]);
    expect(data?.pastDrops?.[0]?.goods.map((good) => good.goodId)).toEqual(['g4']);
    setSetting(env, 'ended_drop_pages_on', 'FALSE');
    env.cache.remove(STOREFRONT_CACHE_KEY);
    const off = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    expect(off.ok && storefrontDataSchema.parse(off.data).pastDrops).toEqual([]);
  });

  it('saves a page address the baker types, and refuses a badly formed one or one another drop uses', async () => {
    const { save, saved } = await shop();
    const first = saved({ slug: 'Holiday-2026' }).drops[0]!;
    expect(first.slug).toBe('holiday-2026');
    expect(saved({ dropId: first.dropId, slug: 'holiday-pies' }).drops[0]?.slug).toBe('holiday-pies');
    expect(saved({ dropId: first.dropId, slug: '' }).drops[0]?.slug).toBe('holiday-pies');
    const bad = save({ dropId: first.dropId, slug: 'holiday pies!' });
    expect(!bad.ok && bad.error.code).toBe('BAD_REQUEST');
    const taken = save({ name: 'Fall pies', pickupDate: '2026-10-01', opensOn: '2026-09-01', closesOn: '2026-09-30', slug: 'holiday-pies', goods: [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }] });
    expect(!taken.ok && taken.error).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('already uses that page address') });
  });
});

describe('drops.uploadPhoto and drops.removePhoto (DR-01)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';

  it('saves the photo in Drive, lists its link, replaces and removes it, and clears the storefront cache', async () => {
    const { env, call, saved } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    const reply = call('drops.uploadPhoto', { dropId, image: JPEG });
    if (!reply.ok) throw new Error(reply.error.message);
    const fileId = env.tabs.readRows('Drops')[0]?.photo_file_id ?? '';
    expect(env.files.get(fileId)).toMatchObject({ name: `holiday-drop-${dropId}.jpg`, linkShared: true });
    expect(dropsListDataSchema.parse(reply.data).drops[0]?.photoUrl).toContain(fileId);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();

    call('drops.uploadPhoto', { dropId, image: JPEG });
    expect(env.files.get(fileId)?.trashed).toBe(true);
    const second = env.tabs.readRows('Drops')[0]?.photo_file_id ?? '';

    const removed = call('drops.removePhoto', { dropId });
    expect(removed.ok && dropsListDataSchema.parse(removed.data).drops[0]?.photoUrl).toBe('');
    expect(env.files.get(second)?.trashed).toBe(true);
  });

  it('refuses a missing drop, a non-JPEG and anyone signed out', async () => {
    const { env, call } = await shop();
    expect(call('drops.uploadPhoto', { dropId: 'nope', image: JPEG })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(call('drops.uploadPhoto', { dropId: 'nope', image: 'iVBORw0KGgo' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    const reply = handleRequest(JSON.stringify({ action: 'drops.removePhoto', payload: { dropId: 'x' } }), env);
    expect(reply.ok ? '' : reply.error.code).toBe('UNAUTHORIZED');
  });
});

describe('drops.delete (DROP-DELETE-01)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';

  it('removes the drop, its test orders and photo, and moves its canceled orders to Orders without a drop', async () => {
    const { env, call, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    call('drops.uploadPhoto', { dropId, image: JPEG });
    const photo = env.tabs.readRows('Drops')[0]?.photo_file_id ?? '';
    expect(order({ dropId }).ok).toBe(true);
    const second = order({ dropId, customer: { name: 'Bo', email: 'bo@example.com', phone: '' } });
    expect(second.ok ? '' : second.error.message).toBe('');
    const [canceled, test] = env.tabs.readRows('Orders');
    env.tabs.updateCells('Orders', 0, { status: 'Canceled' });
    env.tabs.updateCells('Orders', 1, { is_test: 'TRUE' });
    env.tabs.appendRows('Payments', [{ payment_id: 'p1', order_id: test?.order_id ?? '' }]);
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    const reply = call('drops.delete', { dropId });
    if (!reply.ok) throw new Error(reply.error.message);
    expect(dropsListDataSchema.parse(reply.data).drops).toEqual([]);
    expect(env.tabs.readRows('Drops')).toEqual([]);
    expect(env.files.get(photo)?.trashed).toBe(true);
    expect(env.tabs.readRows('Orders')).toEqual([expect.objectContaining({ order_id: canceled?.order_id, drop_id: '' })]);
    expect(env.tabs.readRows('OrderItems').every((item) => item.order_id === canceled?.order_id)).toBe(true);
    expect(env.tabs.readRows('Payments')).toEqual([]);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
  });

  it('refuses a drop with real orders that aren’t canceled, a missing drop and anyone signed out', async () => {
    const { env, call, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    expect(order({ dropId }).ok).toBe(true);
    const reply = call('drops.delete', { dropId });
    expect(reply).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(reply.ok ? '' : reply.error.message).toMatch(/1 order/);
    expect(env.tabs.readRows('Drops')).toHaveLength(1);
    expect(call('drops.delete', { dropId: 'nope' })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    const signedOut = handleRequest(JSON.stringify({ action: 'drops.delete', payload: { dropId } }), env);
    expect(signedOut.ok ? '' : signedOut.error.code).toBe('UNAUTHORIZED');
  });
});

describe('order.submit for a drop (BK-02)', () => {
  it('issues a full-amount invoice immediately, and opens the Request only after full payment', async () => {
    const { env, call, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    const reply = order({ dropId, lines: [{ goodId: 'g1', qty: 2, note: '' }, { goodId: 'g2', qty: 1, note: '' }] });
    if (!reply.ok) throw new Error(reply.error.message);
    const data = orderSubmitDataSchema.parse(reply.data);
    expect(data.total).toBe(2600);
    const row = env.tabs.readRows('Orders')[0];
    expect(row).toMatchObject({
      status: 'Request', drop_id: dropId, due_date: '2026-12-01', deposit_required: '26.00', total: '26.00',
      invoice_sent_at: '2026-11-30T12:00:00.000Z', invoice_first_viewed_at: '', payment_due_date: '2026-11-30',
    });
    expect(env.tabs.readRows('OrderItems').map((item) => item.order_status)).toEqual(['Request', 'Request']);
    expect(env.mailbox.find((mail) => mail.to === OWNER)?.subject).toMatch(/New drop order 2026-0001/);
    const toCustomer = env.mailbox.find((mail) => mail.to !== OWNER);
    expect(toCustomer?.subject).toMatch(/Order received 2026-0001/);
    expect(toCustomer?.body).toContain('For: Tuesday, December 1');

    const listed = (view: 'requests' | 'open') => {
      const reply = call('orders.list', { view });
      if (!reply.ok) throw new Error(reply.error.message);
      return ordersListDataSchema.parse(reply.data).orders;
    };
    expect(listed('requests').map((item) => item.orderId)).toEqual([row?.order_id]);
    expect(listed('open')).toEqual([]);
    const approved = call('orders.sendInvoice', { orderId: row?.order_id });
    if (!approved.ok) throw new Error(approved.error.message);
    expect(orderStatusDataSchema.parse(approved.data).status).toBe('Request');
    expect(listed('open')).toEqual([]);
    expect(call('orders.addPayment', { orderId: row?.order_id, amount: 2600, method: 'venmo' }).ok).toBe(true);
    expect(listed('requests')).toEqual([]);
    expect(listed('open').map((item) => item.orderId)).toEqual([row?.order_id]);
    expect(env.tabs.readRows('OrderItems').map((item) => item.order_status)).toEqual(['Paid', 'Paid']);

    const invoice = handleRequest(JSON.stringify({ action: 'invoice.get', payload: { token: data.orderToken } }), env);
    expect(invoice.ok && invoiceDataSchema.parse(invoice.data)).toMatchObject({
      order: { invoiceSent: true, status: 'Paid' }, amountDue: 0, canCancel: false,
    });
    const cancel = handleRequest(JSON.stringify({ action: 'invoice.cancel', payload: { token: data.orderToken } }), env);
    expect(cancel.ok ? '' : cancel.error.code).toBe('BAD_REQUEST');
  });

  it('offers payment immediately, while reporting payment only records a claim', async () => {
    const { env, saved, order } = await shop();
    setSetting(env, 'venmo_handle', '@baker');
    setSetting(env, 'payment_notes', 'Include your order number.');
    const dropId = saved().drops[0]?.dropId ?? '';
    const reply = order({ dropId });
    if (!reply.ok) throw new Error(reply.error.message);
    const { orderToken } = orderSubmitDataSchema.parse(reply.data);
    const visit = (action: string, extra = {}) => handleRequest(JSON.stringify({ action, payload: { token: orderToken, ...extra } }), env);
    const alerts = env.mailbox.length;
    const invoice = visit('invoice.get');
    expect(invoice.ok && invoiceDataSchema.parse(invoice.data)).toMatchObject({
      order: { status: 'Request', invoiceSent: true }, amountDue: 2000, paymentMethods: [{ method: 'venmo', handle: '@baker' }], paymentNotes: 'Include your order number.', canCancel: false,
    });
    expect(visit('invoice.markSent', { method: 'venmo' })).toMatchObject({ ok: true });
    expect(visit('orders.sendInvoice', { orderId: env.tabs.readRows('Orders')[0]?.order_id })).toMatchObject({
      ok: false, error: { code: 'UNAUTHORIZED' },
    });
    expect(env.mailbox).toHaveLength(alerts + 2);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({
      status: 'Request', amount_paid: '0.00',
      invoice_first_viewed_at: '2026-11-30T12:00:00.000Z', customer_marked_paid_at: '2026-11-30T12:00:00.000Z',
    });
    expect(env.tabs.readRows('Payments')).toEqual([]);
  });

  it('enforces the saved payment policy even though a drop bypasses ordinary lead time', async () => {
    const { env, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    setSetting(env, 'payment_policy_days', '3');
    expect(order({ dropId })).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE', message: expect.stringContaining('Ordering is closed') } });
    expect(env.tabs.readRows('Orders')).toEqual([]);
  });

  it('holds to the drop’s limits and its count', async () => {
    const { saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    expect(order({ dropId, lines: [{ goodId: 'g1', qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(order({ dropId, lines: [{ goodId: 'g1', qty: 7, note: '' }] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(order({ dropId, lines: [{ goodId: 'g2', qty: 4, note: '' }] }).ok).toBe(true);
    const tooMany = order({ dropId, customer: { name: 'Bo', email: 'bo@example.com', phone: '' }, lines: [{ goodId: 'g2', qty: 2, note: '' }] });
    expect(tooMany).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/Only 1 Pie left/) } });
  });

  it('refuses a closed drop, another day, a good not in it, delivery and a paused shop', async () => {
    const { env, saved, order } = await shop();
    const dropId = saved({ opensOn: '2026-12-01', closesOn: '2026-12-01' }).drops[0]?.dropId ?? '';
    expect(order({ dropId })).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/isn’t open/) } });
    saved({ dropId });
    expect(order({ dropId, dueDate: '2026-12-02' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(order({ dropId, lines: [{ goodId: 'g4', qty: 1, note: '' }] })).toMatchObject({ ok: false, error: { message: expect.stringMatching(/Bread isn’t part of this drop/) } });
    expect(order({ dropId, fulfillment: 'delivery', address: '1 Main St' })).toMatchObject({ ok: false, error: { message: expect.stringMatching(/pickup/) } });
    setSetting(env, 'paused', 'TRUE');
    expect(order({ dropId })).toMatchObject({ ok: false, error: { code: 'UNAVAILABLE_DATE' } });
  });

  it('keeps a drop’s goods out of regular requests until the drop closes', async () => {
    const { saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    const regular = order({ dueDate: '2026-12-05', lines: [{ goodId: 'g2', qty: 1, note: '' }] });
    expect(regular).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringMatching(/Pie is only sold in the drop/) } });
    saved({ dropId, ended: true });
    expect(order({ dueDate: '2026-12-05', lines: [{ goodId: 'g2', qty: 1, note: '' }] }).ok).toBe(true);
  });

  it('takes only drop orders while storefront requests are off (DR-01)', async () => {
    const { env, saved, order } = await shop();
    setSetting(env, 'storefront_requests', 'FALSE');
    const regular = order({ dueDate: '2026-12-05', lines: [{ goodId: 'g4', qty: 1, note: '' }] });
    expect(regular).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringMatching(/Message to order/) } });
    const dropId = saved().drops[0]?.dropId ?? '';
    expect(order({ dropId }).ok).toBe(true);
  });
});

describe('storefront.get with drops (BK-02)', () => {
  it('shows an open drop with its limits and what’s left, and leaves its goods off the menu', async () => {
    const { env, saved, order } = await shop();
    const dropId = saved().drops[0]?.dropId ?? '';
    order({ dropId, lines: [{ goodId: 'g2', qty: 2, note: '' }] });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.goods.map((good) => good.goodId)).toEqual(['g3', 'g4']);
    expect(data?.drops).toEqual([
      expect.objectContaining({
        dropId,
        name: 'Holiday drop',
        state: 'open',
        pickupDate: '2026-12-01',
        goods: [
          expect.objectContaining({ goodId: 'g1', minQty: 2, maxQty: 6, stockLeft: null, availableWeekdays: [] }),
          expect.objectContaining({ goodId: 'g2', stockLeft: 3 }),
        ],
      }),
    ]);
  });

  it('shows a drop’s box with its goods inside it, and refuses orders for those goods alone (BOX-02, BOX-03)', async () => {
    const { env, saved, order } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'b1', name: 'Cookie box', price: '20', kind: 'box', sort: '5' }]);
    env.tabs.appendRows('BoxContents', [
      { box_id: 'b1', line_no: '1', good_id: 'g1', qty: '4' },
      { box_id: 'b1', line_no: '2', good_id: 'g4', qty: '2' },
    ]);
    const dropId = saved({ goods: [{ goodId: 'b1', minQty: null, maxQty: null, qty: null }] }).drops[0]?.dropId ?? '';
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const drop = reply.ok ? storefrontDataSchema.parse(reply.data).drops?.[0] : undefined;
    expect(drop?.goods).toEqual([expect.objectContaining({ goodId: 'b1', comingSoon: false })]);
    expect(drop?.goods[0]?.boxContents.map((item) => item.goodId)).toEqual(['g1', 'g4']);
    expect(order({ dropId, lines: [{ goodId: 'g1', qty: 12, note: '' }] }).ok).toBe(false);
    expect(order({ dropId, lines: [{ goodId: 'b1', qty: 1, note: '' }] }).ok).toBe(true);
  });

  it('lets the drop decide: Hidden and not-for-sale goods in it show and sell, Archived ones never (BOX-03)', async () => {
    const { env, saved, order } = await shop();
    env.tabs.appendRows('Goods', [
      { good_id: 'b1', name: 'Cookie box', price: '20', kind: 'box', sort: '5', status: 'Hidden' },
      { good_id: 'g5', name: 'Fudge', price: '4', sort: '6', sellable: 'FALSE' },
    ]);
    env.tabs.appendRows('BoxContents', [{ box_id: 'b1', line_no: '1', good_id: 'g4', qty: '2' }]);
    const dropId =
      saved({ goods: [{ goodId: 'b1', minQty: null, maxQty: null, qty: null }, { goodId: 'g5', minQty: null, maxQty: null, qty: null }] }).drops[0]?.dropId ?? '';
    const visit = () => {
      env.cache.remove(STOREFRONT_CACHE_KEY);
      const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
      return reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    };
    expect(visit()?.drops?.[0]?.goods.map((good) => good.goodId)).toEqual(['b1', 'g5']);
    expect(order({ dropId, lines: [{ goodId: 'b1', qty: 1, note: '' }, { goodId: 'g5', qty: 1, note: '' }] }).ok).toBe(true);
    // Outside the drop the Hidden box stays off the menu.
    expect(visit()?.goods.map((good) => good.goodId)).not.toContain('b1');
    const index = env.tabs.readRows('Goods').findIndex((row) => row.good_id === 'g5');
    env.tabs.updateCells('Goods', index, { status: 'Archived' });
    expect(visit()?.drops?.[0]?.goods.map((good) => good.goodId)).toEqual(['b1']);
    expect(order({ dropId, lines: [{ goodId: 'g5', qty: 1, note: '' }] }).ok).toBe(false);
  });

  it('shows an upcoming drop as Coming soon, box included, without letting anyone order yet', async () => {
    const { env, saved } = await shop();
    env.tabs.appendRows('Goods', [{ good_id: 'b1', name: 'Cookie box', price: '20', kind: 'box', sort: '5' }]);
    env.tabs.appendRows('BoxContents', [{ box_id: 'b1', line_no: '1', good_id: 'g4', qty: '2' }]);
    saved({ opensOn: '2026-12-01', closesOn: '2026-12-01', pickupDate: '2026-12-03', goods: [{ goodId: 'b1', minQty: null, maxQty: null, qty: null }] });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops?.[0]?.goods).toEqual([expect.objectContaining({ goodId: 'b1', comingSoon: true })]);
  });

  it('shows an upcoming drop without letting anyone order yet', async () => {
    const { env, saved } = await shop();
    saved({ opensOn: '2026-12-01', closesOn: '2026-12-01', pickupDate: '2026-12-03' });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops?.[0]).toMatchObject({ state: 'upcoming', opensOn: '2026-12-01' });
  });

  it('shows only one drop, the open one first, with its photo and featured goods (DR-01)', async () => {
    const { env, call, saved } = await shop();
    saved({ name: 'Bread drop', goods: [{ goodId: 'g4', minQty: null, maxQty: null, qty: null }], opensOn: '2026-12-02', closesOn: '2026-12-03', pickupDate: '2026-12-04' });
    const list = saved({ goods: [{ goodId: 'g1', minQty: null, maxQty: null, qty: null, featured: true }, { goodId: 'g2', minQty: null, maxQty: null, qty: null }] });
    const dropId = list.drops.find((drop) => drop.name === 'Holiday drop')?.dropId ?? '';
    call('drops.uploadPhoto', { dropId, image: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==' });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops).toHaveLength(1);
    expect(data?.drops?.[0]).toMatchObject({ dropId, state: 'open', featured: ['g1'], photoUrl: expect.stringContaining('http') });
    expect(data?.ordering.requestsOn).toBe(true);
  });
});

describe('drop colors (DR-02)', () => {
  const colors = { accent: '#2f5d8a', tint: 'none', exactLight: true, exactDark: false };

  it('saves and lists the drop’s own colors, and clears them back to the shop’s', async () => {
    const { env, saved } = await shop();
    const list = saved({ colors });
    expect(list.drops[0]?.colors).toEqual({ accent: '#2F5D8A', tint: 'none', exactLight: true, exactDark: false, secondary: 'none' });
    expect(env.tabs.readRows('Drops')[0]).toMatchObject({ accent_color: '#2F5D8A', tint_color: 'none', exact_buttons_light: 'TRUE', exact_buttons_dark: 'FALSE' });
    const cleared = saved({ dropId: list.drops[0]?.dropId ?? '', colors: null });
    expect(cleared.drops[0]?.colors).toBeNull();
    expect(env.tabs.readRows('Drops')[0]?.accent_color).toBe('');
  });

  it('saves and reads the drop’s own secondary color, blank meaning none', async () => {
    const { env, saved } = await shop();
    const list = saved({ colors: { ...colors, secondary: '#6e3b5c' } });
    expect(list.drops[0]?.colors?.secondary).toBe('#6E3B5C');
    expect(env.tabs.readRows('Drops')[0]?.secondary_color).toBe('#6E3B5C');
    const plain = saved({ dropId: list.drops[0]?.dropId ?? '', colors });
    expect(plain.drops[0]?.colors?.secondary).toBe('none');
    expect(env.tabs.readRows('Drops')[0]?.secondary_color).toBe('');
  });

  it('saves the drop’s own hero icons, shows them on the storefront, and clears them back to the shop’s (SF-HEROICONS-01)', async () => {
    const { env, saved, save } = await shop();
    const list = saved({ heroIcons: ['pumpkin-scary', 'star', 'pumpkin-scary'] });
    expect(list.drops[0]?.heroIcons).toEqual(['pumpkin-scary', 'star', 'pumpkin-scary']);
    expect(env.tabs.readRows('Drops')[0]?.hero_icons).toBe('pumpkin-scary,star,pumpkin-scary');
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops?.[0]?.heroIcons).toEqual(['pumpkin-scary', 'star', 'pumpkin-scary']);
    const cleared = saved({ dropId: list.drops[0]?.dropId ?? '', heroIcons: null });
    expect(cleared.drops[0]?.heroIcons).toBeNull();
    expect(env.tabs.readRows('Drops')[0]?.hero_icons).toBe('');
    expect(save({ heroIcons: ['cake', 'rocket', 'cake'] as unknown as ['cake', 'cake', 'cake'] })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('saves “Hide farmstand while this drop is open” and sends it to the storefront (SF-DROP-FARMSTAND-01)', async () => {
    const { env, saved } = await shop();
    expect(saved().drops[0]?.hideFarmstand).toBe(false);
    const list = saved({ dropId: env.tabs.readRows('Drops')[0]?.drop_id ?? '', hideFarmstand: true });
    expect(list.drops[0]?.hideFarmstand).toBe(true);
    expect(env.tabs.readRows('Drops')[0]?.hide_farmstand).toBe('TRUE');
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : null;
    expect(data?.drops?.[0]?.hideFarmstand).toBe(true);
  });

  it('refuses a color that isn’t #RRGGBB', async () => {
    const { save } = await shop();
    expect(save({ colors: { ...colors, accent: 'blue' } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('gives the storefront the drop’s colors before and while it is open, and none without colors', async () => {
    const { env, saved } = await shop();
    const storefrontDrop = () => {
      const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
      return reply.ok ? storefrontDataSchema.parse(reply.data).drops?.[0] : undefined;
    };
    const dropId = saved({ opensOn: '2026-12-01', closesOn: '2026-12-01', pickupDate: '2026-12-03', colors }).drops[0]?.dropId ?? '';
    const upcoming = storefrontDrop();
    expect(upcoming?.state).toBe('upcoming');
    expect(upcoming?.theme?.accent).toBe('#2F5D8A');
    saved({ dropId, colors });
    expect(storefrontDrop()).toMatchObject({ state: 'open', theme: expect.objectContaining({ accent: '#2F5D8A' }) });
    saved({ dropId, colors: null });
    expect(storefrontDrop()?.theme).toBeNull();
  });

  it('keeps the shop’s background lightness and card contrast in a drop’s own colors', async () => {
    const { env, saved } = await shop();
    setSetting(env, 'background_light', '93');
    setSetting(env, 'card_contrast', '12');
    saved({ colors });
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    const data = reply.ok ? storefrontDataSchema.parse(reply.data) : undefined;
    const theme = data?.drops?.[0]?.theme;
    expect(theme?.accent).toBe('#2F5D8A');
    const expected = buildShopTheme('#2F5D8A', 'none', { light: true, dark: false }, 'none', { light: 93, dark: 15, contrast: 12 });
    expect(theme?.roles).toEqual(expected.roles);
  });

  it('gives the order page the open drop’s colors until the drop ends', async () => {
    const { env, saved, order } = await shop();
    const dropId = saved({ colors }).drops[0]?.dropId ?? '';
    const reply = order({ dropId });
    const token = reply.ok ? orderSubmitDataSchema.parse(reply.data).orderToken : '';
    const shown = () => {
      const invoice = handleRequest(JSON.stringify({ action: 'invoice.get', payload: { token } }), env);
      return invoice.ok ? invoiceDataSchema.parse(invoice.data) : null;
    };
    expect(shown()?.dropTheme).toMatchObject({ closesOn: '2026-11-30', theme: expect.objectContaining({ accent: '#2F5D8A' }) });
    expect(shown()?.theme.accent).not.toBe('#2F5D8A');
    saved({ dropId, colors, ended: true });
    expect(shown()?.dropTheme).toBeNull();
  });
});
