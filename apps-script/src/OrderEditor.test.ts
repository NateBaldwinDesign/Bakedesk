import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { editorDataSchema, ordersSaveDataSchema, orderDetailSchema, type OrdersSavePayload } from '../../src/logic/orderContracts';
import { signedInShop, TEST_DROP_ROW } from './testEnv';

const data = <T>(reply: ApiResponse, schema: { parse: (value: unknown) => T }) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return schema.parse(reply.data);
};
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

const GOODS: Record<string, string>[] = [
  { good_id: 'choc', name: 'Chocolate Chip', price: '18.00', unit_label: 'dozen', status: 'Active', sellable: 'TRUE' },
  {
    good_id: 'cake',
    name: 'Layer Cake',
    price: '40',
    min_qty: '1',
    max_qty: '2',
  },
  { good_id: 'custom', name: 'Wedding Cake', price_type: 'variable' },
  { good_id: 'old', name: 'Fruitcake', price: '10', status: 'archived' },
  { good_id: 'frost', name: 'Buttercream', sellable: 'FALSE' },
  { good_id: 'broken', name: 'Broken', price: 'lots' },
];

async function shop() {
  const signedIn = await signedInShop();
  signedIn.env.tabs.appendRows('Goods', GOODS);
  signedIn.env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
  return signedIn;
}

const order = (overrides: Partial<OrdersSavePayload> = {}): OrdersSavePayload => ({
  dropId: TEST_DROP_ROW.drop_id,
  customer: { name: 'Ada Lovelace', email: 'ada@example.com', phone: '(555) 010-0100' },
  dueDate: '2026-12-10',
  dueTime: '10:00',
  lines: [{ goodId: 'choc', qty: 2 }],
  ...overrides,
});

describe('orders.editorData (P3-T02)', () => {
  it('carries saved catalog options and cover photos through response validation', async () => {
    const { env, call } = await shop();
    expect(call('goods.save', { good: { goodId: 'choc', name: 'Chocolate Chip', price: 1800, options: ['Round', 'Square'] } }).ok).toBe(true);
    env.tabs.updateCells('Goods', 0, {
      images_json: JSON.stringify([
        { fileId: 'a'.repeat(30), url: `https://drive.google.com/thumbnail?id=${'a'.repeat(30)}&sz=w1000` },
        { fileId: 'b'.repeat(30), url: `https://drive.google.com/thumbnail?id=${'b'.repeat(30)}&sz=w1000` },
      ]),
    });
    env.tabs.updateCells('Goods', 1, { kind: 'box' });
    const editor = data(call('orders.editorData', {}), editorDataSchema);
    expect(editor.goods.find((good) => good.goodId === 'choc')).toMatchObject({
      options: ['Round', 'Square'], kind: 'good',
      imageUrl: `https://drive.google.com/thumbnail?id=${'a'.repeat(30)}&sz=w1000`,
    });
    expect(editor.goods.find((good) => good.goodId === 'cake')).toMatchObject({ imageUrl: '', kind: 'box' });
  });

  it('returns goods that aren’t Archived, active adjustments, questions, customers, the rules and busy days', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Adjustments', [
      { adj_id: 'tax', name: 'Sales tax', kind: 'tax', mode: 'percent', amount: '8', active: 'TRUE', auto_apply: 'TRUE' },
      { adj_id: 'off', name: 'Old promo', kind: 'discount', mode: 'flat', amount: '5', active: 'FALSE' },
    ]);
    env.tabs.appendRows('FormQuestions', [
      { question_id: 'q2', label: 'Allergies?', type: 'text', sort: '2', active: 'TRUE' },
      { question_id: 'q1', label: 'Box', type: 'Choice', options: 'Plain|Gift box +5', required: 'TRUE', sort: '1', active: 'TRUE' },
      { question_id: 'q3', label: 'Per good', type: 'text', scope: 'good', active: 'TRUE' },
    ]);
    env.tabs.appendRows('Customers', [{ customer_id: 'cus_1', name: 'Zoe', email: 'z@example.com' }, { customer_id: 'cus_2', name: 'Ada' }]);
    env.tabs.appendRows('Orders', [
      { order_id: 'a', status: 'Confirmed', due_date: '2026-12-10' },
      { order_id: 'b', status: 'Canceled', due_date: '2026-12-10' },
      { order_id: 'c', status: 'Request', due_date: '2026-11-01' },
      { order_id: 'me', status: 'Request', due_date: '2026-12-11' },
    ]);
    const editor = data(call('orders.editorData', { orderId: 'me' }), editorDataSchema);
    expect(editor.today).toBe('2026-11-30');
    expect(editor.goods.map((good) => good.goodId)).toEqual(['frost', 'choc', 'cake', 'custom']);
    expect(editor.goods[2]).not.toHaveProperty('options');
    expect(editor.goods[3]?.priceType).toBe('variable');
    expect(editor.adjustments).toEqual([
      { adjId: 'tax', name: 'Sales tax', kind: 'tax', mode: 'percent', amount: 8, taxable: false, autoApply: true },
    ]);
    expect(editor.questions).toEqual([
      { questionId: 'q3', label: 'Per good', type: 'text', options: [], required: false, scope: 'good', scopeIds: [] },
      { questionId: 'q1', label: 'Box', type: 'choice', options: ['Plain', 'Gift box'], required: true, scope: 'all', scopeIds: [] },
      { questionId: 'q2', label: 'Allergies?', type: 'text', options: [], required: false, scope: 'all', scopeIds: [] },
    ]);
    expect(editor.customers.map((customer) => customer.name)).toEqual(['Ada', 'Zoe']);
    expect(editor.deposit).toEqual({ mode: 'percent', value: 100 });
    expect(editor.rules).toMatchObject({ leadTimeDays: 3, maxOrdersPerDay: 5, paused: false });
    expect(editor.dateCounts).toEqual({ '2026-12-10': 1 });
    expect(editor.problems.join(' ')).toMatch(/Goods.*price/);
  });
});

describe('orders.save (P3-T02)', () => {
  it('warns about the combined stock and maximum across option lines', async () => {
    const { env, call } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}', max_qty: '3', stock_mode: 'per_date', stock: '3' });
    const result = data(call('orders.save', order({ lines: [
      { goodId: 'choc', qty: 2, option: 'Round' }, { goodId: 'choc', qty: 2, option: 'Square' },
    ] })), ordersSaveDataSchema);
    expect(result.saved).toBe(false);
    expect(result.warnings).toHaveLength(2);
    expect(env.tabs.readRows('Orders')).toHaveLength(0);
  });

  it('requires current options on new lines but retains saved choices and prices after renaming', async () => {
    const { env, call } = await shop();
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Round","Square"]}' });
    expect(errorOf(call('orders.save', order()))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(call('orders.save', order({ override: true, lines: [{ goodId: 'choc', qty: 1, option: 'Gone' }] })))).toMatchObject({ code: 'BAD_REQUEST' });
    const saved = data(call('orders.save', order({ lines: [{ goodId: 'choc', qty: 2, option: 'Round', unitPrice: 1 }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ variant: 'Option: Round', unit_price: '18.00' });
    env.tabs.updateCells('Goods', 0, { options_json: '{"choices":["Square"]}', price: '20' });
    data(call('orders.save', order({ orderId: saved.orderId, lines: [{ goodId: 'choc', qty: 2, variant: 'Option: Round' }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ variant: 'Option: Round', unit_price: '18.00' });
    data(call('orders.save', order({ orderId: saved.orderId, lines: [{ goodId: 'choc', qty: 2, option: 'Square' }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems')[0]).toMatchObject({ variant: 'Option: Square', unit_price: '20.00' });
  });

  it('puts a new order in the chosen drop, and keeps the drop when an edit leaves it out (NAV-DROPS-01)', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order()), ordersSaveDataSchema);
    const row = () => env.tabs.readRows('Orders').find((candidate) => candidate.order_id === saved.orderId);
    expect(row()?.drop_id).toBe(TEST_DROP_ROW.drop_id);
    data(call('orders.save', order({ orderId: saved.orderId, dropId: undefined })), ordersSaveDataSchema);
    expect(row()?.drop_id).toBe(TEST_DROP_ROW.drop_id);
  });

  it('saves a new order with no drop, and moves an order out of and into a drop (ORDER-ONEOFF-01)', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order({ dropId: null })), ordersSaveDataSchema);
    expect(saved.saved).toBe(true);
    const row = () => env.tabs.readRows('Orders').find((candidate) => candidate.order_id === saved.orderId);
    expect(row()?.drop_id).toBe('');
    data(call('orders.save', order({ orderId: saved.orderId, dropId: TEST_DROP_ROW.drop_id })), ordersSaveDataSchema);
    expect(row()?.drop_id).toBe(TEST_DROP_ROW.drop_id);
    data(call('orders.save', order({ orderId: saved.orderId, dropId: null })), ordersSaveDataSchema);
    expect(row()?.drop_id).toBe('');
    expect(errorOf(call('orders.save', order({ orderId: saved.orderId, dropId: 'drop_gone' })))?.code).toBe('BAD_REQUEST');
    expect(row()?.drop_id).toBe('');
  });

  it('refuses a new order that picks neither a drop nor No drop, or a drop that isn’t in the Sheet (NAV-DROPS-01)', async () => {
    const { env, call } = await shop();
    expect(errorOf(call('orders.save', order({ dropId: undefined })))).toMatchObject({ code: 'BAD_REQUEST', message: 'Choose a drop, or No drop.' });
    expect(errorOf(call('orders.save', order({ dropId: 'drop_gone' })))?.code).toBe('BAD_REQUEST');
    expect(env.tabs.readRows('Orders')).toHaveLength(0);
  });

  it('adds Hidden and not-for-sale goods without a warning, but still warns about Archived ones (ORDER-ONEOFF-01)', async () => {
    const { env, call } = await shop();
    env.tabs.updateCells('Goods', 0, { status: 'Hidden' });
    const hidden = data(call('orders.save', order({ dropId: null, lines: [{ goodId: 'choc', qty: 1 }, { goodId: 'frost', qty: 1, unitPrice: 500 }] })), ordersSaveDataSchema);
    expect(hidden).toMatchObject({ saved: true, warnings: [] });
    const archived = data(call('orders.save', order({ dropId: null, lines: [{ goodId: 'old', qty: 1 }] })), ordersSaveDataSchema);
    expect(archived.saved).toBe(false);
    expect(archived.warnings).toHaveLength(1);
  });

  it('offers Hidden and not-for-sale goods in the editor, but not Archived goods or add-ons (ORDER-ONEOFF-01)', async () => {
    const { env, call } = await shop();
    env.tabs.updateCells('Goods', 0, { status: 'Hidden' });
    env.tabs.appendRows('Goods', [{ good_id: 'box', name: 'Gift box', kind: 'addon', price: '2', status: 'Active' }]);
    const editor = data(call('orders.editorData', {}), editorDataSchema);
    expect(editor.goods.map((good) => good.goodId)).toEqual(['frost', 'choc', 'cake', 'custom']);
    expect(editor.goods[1]?.status).toBe('Hidden');
    expect(editor.goods[0]?.sellable).toBe(false);
  });

  it('keeps an agreed deadline and legacy deposit when policy or pickup changes, until explicitly edited', async () => {
    const { env, call } = await shop();
    const first = data(call('orders.save', order()), ordersSaveDataSchema);
    env.tabs.updateCells('Orders', 0, {
      deposit_required: '12.00', payment_reminded_at: '2026-11-29T12:00:00Z', payment_overdue_alerted_at: '2026-11-29T12:00:00Z',
    });
    expect(call('settings.save', { values: { payment_policy_days: '5' } }).ok).toBe(true);
    data(call('orders.save', order({ orderId: first.orderId, dueDate: '2026-12-11' })), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({
      payment_due_date: '2026-12-07', deposit_required: '12.00', payment_reminded_at: '2026-11-29T12:00:00Z', payment_overdue_alerted_at: '2026-11-29T12:00:00Z',
    });
    data(call('orders.save', order()), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[1]?.payment_due_date).toBe('2026-12-05');
    data(call('orders.save', order({ orderId: first.orderId, dueDate: '2026-12-11', paymentDueDate: '2026-12-08' })), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({ payment_due_date: '2026-12-08', payment_reminded_at: '', payment_overdue_alerted_at: '' });
    env.tabs.updateCells('Orders', 0, { payment_due_date: '' });
    data(call('orders.save', order({ orderId: first.orderId })), ordersSaveDataSchema);
    expect(data(call('orders.get', { orderId: first.orderId }), orderDetailSchema).paymentDueDate).toBeNull();
  });

  it('returns a fully paid unfinished order to Requests when repriced above its recorded payments', async () => {
    const { env, call } = await shop();
    const first = data(call('orders.save', order({ paidSoFar: 'full', paidMethod: 'cash' })), ordersSaveDataSchema);
    data(call('orders.save', order({ orderId: first.orderId, lines: [{ goodId: 'choc', qty: 3 }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({ status: 'Request', total: '54.00', amount_paid: '36.00', balance_due: '18.00', paid_at: '' });
    expect(env.tabs.readRows('Payments')).toHaveLength(1);
    expect(call('orders.setStatus', { orderId: first.orderId, status: 'Complete' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('adds a manual request: prices from the Goods tab, numbers it, saves the customer and items', async () => {
    const { env, call } = await shop();
    env.tabs.appendRows('Adjustments', [
      { adj_id: 'tax', name: 'Sales tax', kind: 'tax', mode: 'percent', amount: '10', active: 'TRUE' },
    ]);
    const saved = data(
      call('orders.save', order({
        lines: [
          { goodId: 'choc', qty: 2, unitPrice: 1 },
          { goodId: 'cake', qty: 1, variant: 'Size: 8 inch', itemNote: 'Happy birthday' },
          { goodId: null, name: 'Candles', qty: 1, unitPrice: 300 },
        ],
        adjustmentIds: ['tax'],
        internalNotes: '=SUM(A1)',
      })),
      ordersSaveDataSchema,
    );
    expect(saved).toMatchObject({ saved: true, orderNumber: '2026-0001', warnings: [] });

    const [row] = env.tabs.readRows('Orders');
    expect(row).toMatchObject({
      order_id: saved.orderId,
      status: 'Request',
      source: 'manual',
      subtotal: '79.00',
      total: '86.90',
      deposit_required: '86.90',
      payment_due_date: '2026-12-07',
      amount_paid: '0.00',
      balance_due: '86.90',
      internal_notes: "'=SUM(A1)",
    });
    expect(JSON.parse(row?.adjustments_json ?? '')).toEqual([{ name: 'Sales tax', kind: 'tax', amount: 790 }]);
    expect(env.tabs.readRows('OrderItems').map((item) => [item.good_name, item.variant, item.unit_price, item.line_total])).toEqual([
      ['Chocolate Chip', '', '18.00', '36.00'],
      ['Layer Cake', '', '40.00', '40.00'],
      ['Candles', '', '3.00', '3.00'],
    ]);
    expect(env.tabs.readRows('Customers')).toMatchObject([{ name: 'Ada Lovelace', email: 'ada@example.com', first_order_date: '2026-11-30' }]);
    expect(env.tabs.readRows('Settings').find((setting) => setting.key === 'order_counter')?.value).toBe('1');

    const second = data(call('orders.save', order({ customer: { name: 'Ada L.', email: 'ADA@example.com' } })), ordersSaveDataSchema);
    expect(second.orderNumber).toBe('2026-0002');
    expect(env.tabs.readRows('Orders')[1]?.status).toBe('Request');
    expect(env.tabs.readRows('Customers')).toMatchObject([{ name: 'Ada L.', phone: '(555) 010-0100' }]);
  });

  it('adds a new order under the ID the baker’s phone made, and a resend saves and emails nothing twice (D-215)', async () => {
    const { env, call } = await shop();
    const fresh = order({ orderId: 'ord_abc123xyz0', isNew: true, email: true, siteUrl: 'https://baker.github.io/Bakedesk/' });
    expect(data(call('orders.save', fresh), ordersSaveDataSchema)).toMatchObject({ saved: true, orderId: 'ord_abc123xyz0', orderNumber: '2026-0001', email: 'sent' });
    expect(data(call('orders.save', fresh), ordersSaveDataSchema)).toMatchObject({ saved: true, orderId: 'ord_abc123xyz0', orderNumber: '2026-0001', email: 'off' });
    expect(env.tabs.readRows('Orders')).toHaveLength(1);
    expect(env.tabs.readRows('OrderItems')).toHaveLength(1);
    expect(env.mailbox).toHaveLength(1);
  });

  it('refuses a badly made new order ID, and an unknown ID that isn’t marked new (D-215)', async () => {
    const { env, call } = await shop();
    expect(errorOf(call('orders.save', order({ orderId: 'ord_BAD', isNew: true })))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('orders.save', order({ orderId: 'ord_abc123xyz0' })))?.code).toBe('NOT_FOUND');
    expect(env.tabs.readRows('Orders')).toHaveLength(0);
  });

  it('warns about the date and items, saving nothing until the baker says save anyway', async () => {
    const { env, call } = await shop();
    const tooSoon = order({ dueDate: '2026-12-01', lines: [{ goodId: 'cake', qty: 3 }, { goodId: 'old', qty: 1 }] });
    const warned = data(call('orders.save', tooSoon), ordersSaveDataSchema);
    expect(warned.saved).toBe(false);
    expect(warned.warnings).toEqual([
      'That day is sooner than your lead time of 3 days.',
      'Layer Cake has a maximum of 2.',
      'Fruitcake isn’t for sale right now.',
    ]);
    expect(env.tabs.readRows('Orders')).toEqual([]);

    const forced = data(call('orders.save', { ...tooSoon, override: true }), ordersSaveDataSchema);
    expect(forced.saved).toBe(true);
    expect(env.tabs.readRows('Orders')[0]?.subtotal).toBe('130.00');
  });

  it('leaves totals blank until every line has a price, and requests full payment instead of an old deposit override', async () => {
    const { env, call } = await shop();
    data(call('orders.save', order({ lines: [{ goodId: 'custom', qty: 1 }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({ subtotal: '', total: '', deposit_required: '', balance_due: '' });
    expect(env.tabs.readRows('OrderItems')[0]?.unit_price).toBe('');

    data(call('orders.save', order({ lines: [{ goodId: 'custom', qty: 1, unitPrice: 25000 }], depositOverride: 10000 })), ordersSaveDataSchema);
    expect(env.tabs.readRows('Orders')[1]).toMatchObject({ total: '250.00', deposit_required: '250.00' });
  });

  it('edits keep the number, status and payments, and replace only that order’s items', async () => {
    const { env, call } = await shop();
    const first = data(call('orders.save', order()), ordersSaveDataSchema);
    data(call('orders.save', order({ customer: { name: 'Grace' } })), ordersSaveDataSchema);
    env.tabs.updateCells('Orders', 0, { status: 'Pending Deposit', amount_paid: '10.00' });
    env.tabs.appendRows('Payments', [{ payment_id: 'p-old', order_id: first.orderId, date: '2026-11-29', amount: '10.00' }]);

    const edited = data(
      call('orders.save', order({ orderId: first.orderId, lines: [{ goodId: 'choc', qty: 1 }, { goodId: null, name: 'Box', qty: 1, unitPrice: 200 }] })),
      ordersSaveDataSchema,
    );
    expect(edited).toMatchObject({ saved: true, orderNumber: '2026-0001' });
    expect(env.tabs.readRows('Orders')[0]).toMatchObject({ status: 'Request', total: '20.00', amount_paid: '10.00', balance_due: '10.00' });
    expect(env.tabs.readRows('OrderItems').map((item) => [item.order_id === first.orderId, item.good_name, item.order_status])).toEqual([
      [false, 'Chocolate Chip', 'Request'],
      [true, 'Chocolate Chip', 'Request'],
      [true, 'Box', 'Request'],
    ]);
    const detail = data(call('orders.get', { orderId: first.orderId }), orderDetailSchema);
    expect(detail.lines.map((line) => line.goodId)).toEqual(['choc', null]);
  });

  it('does not warn again about an unchanged date on an existing order', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order()), ordersSaveDataSchema);
    env.clock.now = new Date('2026-12-09T12:00:00Z');
    expect(data(call('orders.save', order({ orderId: saved.orderId })), ordersSaveDataSchema).saved).toBe(true);
    expect(data(call('orders.save', order({ orderId: saved.orderId, dueDate: '2026-12-10', dueTime: '' })), ordersSaveDataSchema).warnings).toEqual([]);
  });

  it('keeps a choice saved before options were removed, with its price, but never adds one (D-093)', async () => {
    const { env, call } = await shop();
    const first = data(call('orders.save', order({ lines: [{ goodId: 'cake', qty: 1 }] })), ordersSaveDataSchema);
    // An order from before D-093: an 8 inch cake that cost $15 more.
    env.tabs.updateCells('OrderItems', 0, { variant: 'Size: 8 inch', unit_price: '55.00', line_total: '55.00' });

    const lines = [
      { goodId: 'cake', qty: 2, variant: 'Size: 8 inch', itemNote: 'Two now' },
      { goodId: 'cake', qty: 1, variant: 'Size: 12 inch' },
      { goodId: 'choc', qty: 1, variant: 'Size: 8 inch' },
    ];
    data(call('orders.save', order({ orderId: first.orderId, lines, override: true })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems').map((item) => [item.good_name, item.variant, item.unit_price, item.item_note])).toEqual([
      ['Layer Cake', 'Size: 8 inch', '55.00', 'Two now'],
      ['Layer Cake', '', '40.00', ''],
      ['Chocolate Chip', '', '18.00', ''],
    ]);

    data(call('orders.save', order({ lines: [{ goodId: 'cake', qty: 1, variant: 'Size: 8 inch' }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems').at(-1)).toMatchObject({ variant: '', unit_price: '40.00' });
  });

  it('refuses unknown goods, adjustments and orders in plain words', async () => {
    const { call } = await shop();
    expect(errorOf(call('orders.save', order({ lines: [{ goodId: 'nope', qty: 1 }] })))?.message).toMatch(/Item 1 isn’t in your Goods tab/);
    expect(errorOf(call('orders.save', order({ adjustmentIds: ['gone'] })))?.message).toMatch(/no longer in your Sheet/);
    expect(errorOf(call('orders.save', order({ orderId: 'missing' })))?.code).toBe('NOT_FOUND');
    expect(errorOf(call('orders.save', order({ lines: [] })))?.message).toBe('lines: Add at least one item.');
    expect(errorOf(call('orders.save', order({ lines: [{ goodId: null, qty: 1 }] })))?.message).toBe('name: Name each custom item.');
  });
});

describe('orders.save: payment already received (P3-T03)', () => {
  it('records a paid-in-full order as Paid with its payment', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order({ paidSoFar: 'full', paidMethod: 'cash' })), ordersSaveDataSchema);
    const row = env.tabs.readRows('Orders')[0];
    expect(row).toMatchObject({ status: 'Paid', balance_due: '0.00', paid_at: env.clock.now.toISOString() });
    expect(row?.amount_paid).toBe(row?.total);
    expect(env.tabs.readRows('Payments')).toMatchObject([
      { order_id: saved.orderId, amount: row?.total, method: 'cash', date: '2026-11-30', note: 'Recorded when the order was added' },
    ]);
    expect(env.tabs.readRows('OrderItems').every((item) => item.order_status === 'Paid')).toBe(true);
  });

  it('rejects old clients trying to confirm an unspecified deposit as a full payment', async () => {
    const { env, call } = await shop();
    expect(call('orders.save', order({ depositOverride: 2000, paidSoFar: 'deposit', paidMethod: 'venmo' }))).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(env.tabs.readRows('Orders')).toEqual([]);
    expect(env.tabs.readRows('Payments')).toEqual([]);
  });

  it('refuses a deposit when there is none, and payment on an unpriced order', async () => {
    const { env, call } = await shop();
    expect(call('orders.save', order({ depositOverride: 0, paidSoFar: 'deposit' }))).toMatchObject({
      ok: false,
      error: { message: 'Create the order with Nothing yet, then record the actual partial payment on its order page.' },
    });
    expect(call('orders.save', order({ lines: [{ goodId: null, name: 'Mystery box', qty: 1, unitPrice: null }], paidSoFar: 'full' }))).toMatchObject({
      ok: false,
      error: { message: 'Price every item before marking it paid.' },
    });
    expect(env.tabs.readRows('Orders')).toHaveLength(0);
    expect(env.tabs.readRows('Payments')).toHaveLength(0);
  });

  it('ignores the payment choice when editing an existing order', async () => {
    const { env, call } = await shop();
    const first = data(call('orders.save', order()), ordersSaveDataSchema);
    call('orders.save', order({ orderId: first.orderId, paidSoFar: 'full' }));
    expect(env.tabs.readRows('Orders')[0]?.status).toBe('Request');
    expect(env.tabs.readRows('Payments')).toHaveLength(0);
  });
});

describe('orders.save holds “total” stock (P5-T02)', () => {
  async function fudgeShop() {
    const signedIn = await shop();
    signedIn.env.tabs.appendRows('Goods', [{ good_id: 'fudge', name: 'Fudge', price: '10', stock_mode: 'total', stock: '5' }]);
    const stock = () => signedIn.env.tabs.readRows('Goods').find((row) => row.good_id === 'fudge')?.stock;
    return { ...signedIn, stock };
  }
  const fudge = (qty: number) => order({ lines: [{ goodId: 'fudge', qty }] });

  it('takes stock for a new order and adjusts it by the difference when the order changes', async () => {
    const { call, stock } = await fudgeShop();
    const saved = data(call('orders.save', fudge(2)), ordersSaveDataSchema);
    expect(stock()).toBe('3');

    const bigger = data(call('orders.save', { ...fudge(5), orderId: saved.orderId }), ordersSaveDataSchema);
    expect(bigger).toMatchObject({ saved: true, warnings: [] });
    expect(stock()).toBe('0');

    data(call('orders.save', { ...order(), orderId: saved.orderId }), ordersSaveDataSchema);
    expect(stock()).toBe('5');
  });

  it('warns when there isn’t enough, and never goes below zero when saved anyway', async () => {
    const { call, stock } = await fudgeShop();
    expect(data(call('orders.save', fudge(7)), ordersSaveDataSchema)).toMatchObject({ saved: false });
    expect(stock()).toBe('5');
    expect(data(call('orders.save', { ...fudge(7), override: true }), ordersSaveDataSchema).saved).toBe(true);
    expect(stock()).toBe('0');
  });

  it('leaves stock alone when editing a canceled order', async () => {
    const { env, call, stock } = await fudgeShop();
    const saved = data(call('orders.save', fudge(2)), ordersSaveDataSchema);
    env.tabs.updateCells('Orders', 0, { status: 'Canceled' });
    data(call('orders.save', { ...fudge(4), orderId: saved.orderId }), ordersSaveDataSchema);
    expect(stock()).toBe('3');
  });
});

describe('orders.save emails the updated invoice (OR-04)', () => {
  const SITE = 'https://baker.github.io/Bakedesk/';

  async function sentOrder() {
    const signedIn = await shop();
    const saved = data(signedIn.call('orders.save', order()), ordersSaveDataSchema);
    signedIn.env.tabs.updateCells('Orders', 0, { invoice_sent_at: '2026-11-30T10:00:00Z', invoice_token: 'T'.repeat(32), status: 'Pending Deposit' });
    return { ...signedIn, orderId: saved.orderId };
  }

  it('formats saved and changed options like checkout, preserving snapshots and escaping HTML', async () => {
    const { env, call, orderId } = await sentOrder();
    env.tabs.updateCells('OrderItems', 0, { variant: 'Option: Oregano' });
    env.tabs.updateCells('Goods', 0, { options_json: JSON.stringify({ choices: ['Sage & <b>'] }) });
    const keep = order({ orderId, lines: [{ goodId: 'choc', qty: 2, variant: 'Option: Oregano' }], email: true, siteUrl: SITE });
    expect(data(call('orders.save', keep), ordersSaveDataSchema).email).toBe('off');
    expect(env.mailbox).toHaveLength(0);
    expect(data(call('orders.save', { ...keep, lines: [{ goodId: 'choc', qty: 2, option: 'Sage & <b>' }] }), ordersSaveDataSchema).email).toBe('sent');
    const sent = env.mailbox.at(-1);
    expect(sent?.body).toContain('Added: 2 × Chocolate Chip (Sage & <b>)');
    expect(sent?.body).toContain('Removed: 2 × Chocolate Chip (Oregano)');
    expect(sent?.body).not.toContain('Option:');
    expect(sent?.htmlBody).toContain('Chocolate Chip (Sage &amp; &lt;b&gt;)');
    expect(sent?.htmlBody).not.toContain('Sage & <b>');
    expect(env.tabs.readRows('OrderItems')[0]?.variant).toBe('Option: Sage & <b>');
  });

  it('lists what changed, with the new total and a link to the invoice', async () => {
    const { env, call, orderId } = await sentOrder();
    const edit = order({ orderId, dueDate: '2026-12-11', lines: [{ goodId: 'choc', qty: 3 }], email: true, siteUrl: SITE });
    expect(data(call('orders.save', edit), ordersSaveDataSchema)).toMatchObject({ saved: true, email: 'sent' });
    const [sent] = env.mailbox;
    expect(sent?.to).toBe('ada@example.com');
    expect(sent?.subject).toMatch(/Updated invoice 2026-0001$/);
    expect(sent?.body).toContain('Date: Thursday, December 10 → Friday, December 11');
    expect(sent?.body).toContain('Changed: Chocolate Chip: 2 → 3');
    expect(sent?.body).toContain('Total: $36.00 → $54.00');
    expect(sent?.htmlBody).toContain(`${SITE}#/i/${'T'.repeat(32)}`);
  });

  it('sends nothing when the box is off or nothing the customer sees changed', async () => {
    const { env, call, orderId } = await sentOrder();
    expect(data(call('orders.save', order({ orderId, lines: [{ goodId: 'choc', qty: 3 }] })), ordersSaveDataSchema).email).toBe('off');
    expect(data(call('orders.save', order({ orderId, lines: [{ goodId: 'choc', qty: 3 }], internalNotes: 'Use the blue box', email: true, siteUrl: SITE })), ordersSaveDataSchema).email).toBe('off');
    expect(env.mailbox).toHaveLength(0);
  });

  it('emails added items even when the invoice was never sent (ORDER-EMAIL-01)', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order()), ordersSaveDataSchema);
    env.tabs.updateCells('Orders', 0, { invoice_sent_at: '' });
    const edit = order({ orderId: saved.orderId, lines: [{ goodId: 'choc', qty: 2 }, { goodId: 'cake', qty: 1 }], email: true, siteUrl: SITE });
    expect(data(call('orders.save', edit), ordersSaveDataSchema).email).toBe('sent');
    expect(env.mailbox.at(-1)?.body).toContain('Added: 1 × Layer Cake');
  });
});

describe('orders.save emails a new order (ORDER-EMAIL-01)', () => {
  const SITE = 'https://baker.github.io/Bakedesk/';

  it('sends the same Order received email as the storefront, with a link to the order', async () => {
    const { env, call } = await shop();
    const saved = data(call('orders.save', order({ email: true, siteUrl: SITE })), ordersSaveDataSchema);
    expect(saved).toMatchObject({ saved: true, email: 'sent' });
    const [sent] = env.mailbox;
    expect(sent?.to).toBe('ada@example.com');
    expect(sent?.subject).toMatch(/Order received 2026-0001$/);
    expect(sent?.body).toContain('Item: 2 × Chocolate Chip');
    expect(sent?.htmlBody).toContain(`${SITE}#/i/${env.tabs.readRows('Orders')[0]?.invoice_token}`);
  });

  it('sends nothing when the baker turns it off, and says when there is no address', async () => {
    const { env, call } = await shop();
    expect(data(call('orders.save', order()), ordersSaveDataSchema).email).toBe('off');
    const noAddress = order({ customer: { name: 'Ada', email: '', phone: '' }, email: true, siteUrl: SITE });
    expect(data(call('orders.save', noAddress), ordersSaveDataSchema).email).toBe('noAddress');
    expect(env.mailbox).toHaveLength(0);
  });
});

describe('orders with add-ons (ADDON-01)', () => {
  async function withAddOns() {
    const signedIn = await shop();
    signedIn.env.tabs.appendRows('Goods', [
      { good_id: 'gift', name: 'Gift box', kind: 'addon', price: '2', stock_mode: 'total', stock: '3', sort: '7' },
      { good_id: 'card', name: 'Card', kind: 'addon', price: '1', sort: '8' },
      { good_id: 'gone', name: 'Bow', kind: 'addon', price: '1', status: 'Archived' },
    ]);
    signedIn.env.tabs.updateCells('Goods', 0, { addon_ids: 'gift | card' });
    return signedIn;
  }

  it('lists add-ons and which goods offer them, and keeps add-ons off the goods list', async () => {
    const { call } = await withAddOns();
    const editor = data(call('orders.editorData', {}), editorDataSchema);
    expect(editor.goods.map((good) => good.goodId)).not.toContain('gift');
    expect(editor.addOns).toEqual([
      { addOnId: 'gift', name: 'Gift box', price: 200, status: 'Active' },
      { addOnId: 'card', name: 'Card', price: 100, status: 'Active' },
    ]);
    expect(editor.addOnOptions).toEqual({ choc: ['gift', 'card'] });
  });

  it('saves add-ons right after their good, at its number, and reads them back with addOnFor', async () => {
    const { env, call } = await withAddOns();
    const saved = data(call('orders.save', order({ lines: [{ goodId: 'choc', qty: 2, addOnIds: ['gift'] }, { goodId: 'cake', qty: 1 }] })), ordersSaveDataSchema);
    expect(env.tabs.readRows('OrderItems').map((item) => [item.good_name, item.qty, item.addon_for])).toEqual([
      ['Chocolate Chip', '2', ''],
      ['Gift box', '2', '1'],
      ['Layer Cake', '1', ''],
    ]);
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'gift')?.stock).toBe('1');
    const detail = data(call('orders.get', { orderId: saved.orderId }), orderDetailSchema);
    expect(detail.lines.map((line) => [line.goodName, line.addOnFor ?? null])).toEqual([
      ['Chocolate Chip', null],
      ['Gift box', 1],
      ['Layer Cake', null],
    ]);
    expect(detail.total).toBe(3600 + 400 + 4000);
  });

  it('keeps an add-on that’s no longer offered, but refuses adding one that isn’t', async () => {
    const { env, call } = await withAddOns();
    const saved = data(call('orders.save', order({ lines: [{ goodId: 'choc', qty: 1, addOnIds: ['card'] }] })), ordersSaveDataSchema);
    env.tabs.updateCells('Goods', 0, { addon_ids: 'gift' });
    expect(data(call('orders.save', order({ orderId: saved.orderId, lines: [{ goodId: 'choc', qty: 1, addOnIds: ['card'] }] })), ordersSaveDataSchema).saved).toBe(true);
    expect(errorOf(call('orders.save', order({ lines: [{ goodId: 'cake', qty: 1, addOnIds: ['gift'] }] })))?.message).toBe(
      'Gift box isn’t offered on Layer Cake. Add it to the good’s Add-on options first.',
    );
    expect(errorOf(call('orders.save', order({ lines: [{ goodId: 'choc', qty: 1, addOnIds: ['nope'] }] })))?.message).toMatch(/isn’t in your Goods tab/);
  });

  it('warns when an add-on runs out, saving nothing until the baker says save anyway', async () => {
    const { env, call } = await withAddOns();
    const reply = data(call('orders.save', order({ lines: [{ goodId: 'choc', qty: 4, addOnIds: ['gift'] }] })), ordersSaveDataSchema);
    expect(reply.saved).toBe(false);
    expect(reply.warnings.join(' ')).toMatch(/Gift box/);
    expect(env.tabs.readRows('OrderItems')).toHaveLength(0);
  });
});
