import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { itemSummary, ORDER_LIST_LIMIT, orderDetailSchema, ordersListDataSchema } from '../../src/logic/orderContracts';
import { signedInShop } from './testEnv';

const list = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return ordersListDataSchema.parse(reply.data);
};
const detail = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return orderDetailSchema.parse(reply.data);
};
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

let counter = 0;
const order = (fields: Record<string, string>) => {
  counter += 1;
  return {
    order_id: `ord_${counter}`,
    order_number: `2026-${String(counter).padStart(4, '0')}`,
    status: 'Confirmed',
    customer_name: 'Ada Lovelace',
    customer_phone: '(555) 010-0100',
    due_date: '2026-12-10',
    total: '24.00',
    amount_paid: '10.00',
    ...fields,
  };
};

describe('itemSummary', () => {
  it('names the first line and counts the rest', () => {
    expect(itemSummary([])).toBe('No items yet');
    expect(itemSummary([{ qty: 2, goodName: 'Chocolate Chip' }])).toBe('2 × Chocolate Chip');
    expect(itemSummary([{ qty: 2, goodName: 'Chocolate Chip' }, { qty: 1, goodName: 'Sourdough' }])).toBe('2 × Chocolate Chip +1');
  });
});

describe('orders.list (P3-T02)', () => {
  it('shows open orders by default, soonest first, with items, balance and the request count', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({ order_id: 'late', due_date: '2026-12-20', status: 'Paid', amount_paid: '24.00' }),
      order({ order_id: 'early', due_date: '2026-12-05', due_time: '9:30', status: 'Pending Deposit', amount_paid: '' }),
      order({ order_id: 'same-day-later', due_date: '2026-12-05', due_time: '14:00' }),
      order({ order_id: 'req', status: 'request' }),
      order({ order_id: 'done', status: 'Complete' }),
      order({ order_id: 'gone', status: 'Canceled' }),
    ]);
    env.tabs.appendRows('OrderItems', [
      { order_id: 'early', line_no: '2', good_name: 'Sourdough', qty: '1' },
      { order_id: 'early', line_no: '1', good_name: 'Chocolate Chip', qty: '2' },
    ]);
    env.tabs.appendRows('Payments', [{ payment_id: 'p-late', order_id: 'late', amount: '24.00', date: '2026-11-30' }]);
    const reply = list(call('orders.list'));
    expect(reply.orders.map((o) => o.orderId)).toEqual(['late']);
    const requests = list(call('orders.list', { view: 'requests' }));
    expect(requests.orders.map((o) => o.orderId)).toEqual(['early', 'same-day-later', 'req']);
    expect(requests.orders[0]).toMatchObject({
      status: 'Request',
      dueTime: '09:30',
      itemSummary: '2 × Chocolate Chip +1',
      total: 2400,
      balanceDue: 2400,
      customerMarkedPaid: false,
    });
    expect(reply.orders[0]?.balanceDue).toBe(0);
    expect(reply).toMatchObject({ requestCount: 3, truncated: false, problems: [] });
  });

  it('filters by segment; Complete and All show the newest first', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({ order_id: 'req', status: 'Request' }),
      order({ order_id: 'old', status: 'Complete', due_date: '2026-11-01' }),
      order({ order_id: 'new', status: 'Complete', due_date: '2026-11-20' }),
      order({ order_id: 'gone', status: 'Canceled', due_date: '2026-12-31' }),
    ]);
    expect(list(call('orders.list', { view: 'requests' })).orders.map((o) => o.orderId)).toEqual(['req']);
    expect(list(call('orders.list', { view: 'complete' })).orders.map((o) => o.orderId)).toEqual(['new', 'old']);
    expect(list(call('orders.list', { view: 'all' })).orders.map((o) => o.orderId)).toEqual(['gone', 'req', 'new', 'old']);
  });

  it('searches names, phone numbers and order numbers', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({ order_id: 'ada', customer_name: 'Ada Lovelace', customer_phone: '(555) 010-0100', order_number: '2026-0042' }),
      order({ order_id: 'grace', customer_name: 'Grace Hopper', customer_phone: '555-777-1234', order_number: '2026-0043' }),
    ]);
    const ids = (search: string) => list(call('orders.list', { view: 'all', search })).orders.map((o) => o.orderId);
    expect(ids('grace')).toEqual(['grace']);
    expect(ids('555 0100')).toEqual(['ada']);
    expect(ids('0043')).toEqual(['grace']);
    expect(ids('nobody')).toEqual([]);
  });

  it("lists rows it can't read as problems without hiding the others or filling the Log", async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ order_id: 'good' }), order({ order_id: 'bad', total: 'lots' })]);
    const logRows = env.tabs.readRows('Log').length;
    const reply = list(call('orders.list', { view: 'all' }));
    expect(reply.orders.map((o) => o.orderId)).toEqual(['good']);
    expect(reply.problems).toEqual([expect.stringContaining('Orders row 3 was skipped: total "lots"')]);
    expect(env.tabs.readRows('Log')).toHaveLength(logRows);
  });

  it(`stops at ${ORDER_LIST_LIMIT} orders and says so`, async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', Array.from({ length: ORDER_LIST_LIMIT + 1 }, () => order({})));
    const reply = list(call('orders.list', { view: 'all' }));
    expect(reply.orders).toHaveLength(ORDER_LIST_LIMIT);
    expect(reply.truncated).toBe(true);
  });

  it('flags orders where the customer says they sent payment', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ customer_marked_paid_at: '2026-12-01T10:00:00Z' })]);
    expect(list(call('orders.list', { view: 'requests' })).orders[0]?.customerMarkedPaid).toBe(true);
  });

  it('lists one drop’s orders, or those without a drop, with that drop’s counts (NAV-DROPS-01)', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({ order_id: 'a-req', drop_id: 'drop_a', status: 'Request', amount_paid: '' }),
      order({ order_id: 'a-open', drop_id: 'drop_a', amount_paid: '24.00' }),
      order({ order_id: 'b-req', drop_id: 'drop_b', status: 'Request', amount_paid: '' }),
      order({ order_id: 'loose', status: 'Request', amount_paid: '' }),
    ]);
    env.tabs.appendRows('Payments', [{ payment_id: 'p-a', order_id: 'a-open', amount: '24.00', date: '2026-11-30' }]);
    const forDrop = list(call('orders.list', { view: 'all', dropId: 'drop_a' }));
    expect(forDrop.orders.map((o) => o.orderId).sort()).toEqual(['a-open', 'a-req']);
    expect(forDrop.orders.every((o) => o.dropId === 'drop_a')).toBe(true);
    expect(forDrop).toMatchObject({ requestCount: 3, dropRequestCount: 1 });
    const loose = list(call('orders.list', { view: 'all', dropId: null }));
    expect(loose.orders.map((o) => o.orderId)).toEqual(['loose']);
    expect(loose.dropRequestCount).toBe(1);
    const every = list(call('orders.list', { view: 'all' }));
    expect(every.orders).toHaveLength(4);
    expect(every.dropRequestCount).toBeUndefined();
  });

  it('refuses an unknown segment', async () => {
    const { call } = await signedInShop();
    expect(errorOf(call('orders.list', { view: 'archived' }))?.code).toBe('BAD_REQUEST');
  });
});

describe('orders.get (P3-T02)', () => {
  it('names the order’s drop (NAV-DROPS-01)', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ order_id: 'in-drop', drop_id: 'drop_a' }), order({ order_id: 'loose' })]);
    expect(detail(call('orders.get', { orderId: 'in-drop' })).dropId).toBe('drop_a');
    expect(detail(call('orders.get', { orderId: 'loose' })).dropId).toBe('');
  });

  it('returns the whole order with its items, answers, adjustments and payments', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({
        order_id: 'ord_full',
        order_number: '2026-0042',
        source: 'customer_form',
        customer_email: 'ada@example.com',
        due_time: '10:00',
        fulfillment: 'Delivery',
        address: '12 Analytical Way',
        answers_json: JSON.stringify([{ label: 'Occasion', value: 'Birthday' }]),
        customer_notes: 'Nut-free please',
        internal_notes: 'Regular',
        photo_file_ids: 'aaaaaaaaaaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbbbbbb,not-an-id',
        subtotal: '22.00',
        adjustments_json: JSON.stringify([{ name: 'Delivery fee', kind: 'fee', amount: 200 }]),
        total: '24.00',
        deposit_required: '12.00',
        amount_paid: '12.00',
        balance_due: '999.00',
      }),
    ]);
    env.tabs.appendRows('OrderItems', [
      { order_id: 'ord_full', line_no: '2', good_name: 'Custom cake topper', qty: '1', unit_price: '', item_note: '' },
      { order_id: 'ord_full', line_no: '1', good_name: 'Chocolate Chip', variant: 'Size: Dozen', qty: '2', unit_price: '11.00', item_note: 'Extra crispy' },
      { order_id: 'someone_else', line_no: '1', good_name: 'Rye', qty: '1' },
    ]);
    env.tabs.appendRows('Payments', [
      { payment_id: 'pay_2', order_id: 'ord_full', date: '2026-12-02', amount: '2.00', method: 'cash', note: '' },
      { payment_id: 'pay_1', order_id: 'ord_full', date: '2026-12-01', amount: '10.00', method: 'venmo', note: 'Deposit' },
      { payment_id: 'pay_x', order_id: 'someone_else', date: '2026-12-01', amount: '5.00', method: 'cash', note: '' },
    ]);
    const reply = detail(call('orders.get', { orderId: 'ord_full' }));
    expect(reply).toMatchObject({
      orderNumber: '2026-0042',
      customerEmail: 'ada@example.com',
      dueTime: '10:00',
      fulfillment: 'delivery',
      answers: [{ label: 'Occasion', value: 'Birthday' }],
      photoUrls: ['https://drive.google.com/thumbnail?id=aaaaaaaaaaaaaaaaaaaaaaaa&sz=w1000', 'https://drive.google.com/thumbnail?id=bbbbbbbbbbbbbbbbbbbbbbbb&sz=w1000'],
      subtotal: 2200,
      adjustments: [{ name: 'Delivery fee', kind: 'fee', amount: 200 }],
      total: 2400,
      depositRequired: 1200,
      amountPaid: 1200,
      // Worked out again from the total and amount paid, not read from the balance_due cell.
      balanceDue: 1200,
    });
    expect(reply.lines).toEqual([
      { lineNo: 1, goodId: null, goodName: 'Chocolate Chip', variant: 'Size: Dozen', qty: 2, unitPrice: 1100, lineTotal: 2200, itemNote: 'Extra crispy' },
      { lineNo: 2, goodId: null, goodName: 'Custom cake topper', variant: '', qty: 1, unitPrice: null, lineTotal: null, itemNote: '' },
    ]);
    expect(reply.payments.map((p) => p.paymentId)).toEqual(['pay_1', 'pay_2']);
  });

  it('still opens an order whose answers or adjustments cells hold broken JSON', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ order_id: 'ord_json', answers_json: '{oops', adjustments_json: '[1,2]' })]);
    const reply = detail(call('orders.get', { orderId: 'ord_json' }));
    expect(reply.answers).toEqual([]);
    expect(reply.adjustments).toEqual([]);
  });

  it("says plainly when an order is missing or has a cell it can't read", async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ order_id: 'ord_bad', due_date: 'next week' })]);
    expect(errorOf(call('orders.get', { orderId: 'ord_nope' }))).toMatchObject({ code: 'NOT_FOUND' });
    const damaged = errorOf(call('orders.get', { orderId: 'ord_bad' }));
    expect(damaged?.code).toBe('SERVER');
    expect(damaged?.message).toContain('due_date "next week" should be a date');
  });
});
