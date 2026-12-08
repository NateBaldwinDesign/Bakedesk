import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { reportsOrdersDataSchema } from '../../src/logic/reportContracts';
import { signedInShop } from './testEnv';

const data = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return reportsOrdersDataSchema.parse(reply.data);
};
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

const order = (fields: Record<string, string>) => ({
  order_number: `2026-${fields.order_id ?? 'x'}`,
  status: 'Request',
  customer_name: 'Ada Lovelace',
  customer_phone: '(555) 010-0100',
  due_date: '2026-12-19',
  total: '24.00',
  amount_paid: '10.00',
  ...fields,
});

describe('reports.orders (P4-T01)', () => {
  it('returns orders due in the range, minus canceled ones, with lines and print labels', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({
        order_id: 'a',
        due_time: '10:00',
        fulfillment: 'Delivery',
        address: '12 Oak St',
        customer_notes: 'Ring twice',
        internal_notes: 'Regular',
        answers_json: JSON.stringify([
          { label: 'How did you hear about us?', value: 'Instagram' },
          { label: 'Allergies', value: 'Nuts' },
        ]),
      }),
      order({ order_id: 'request', status: 'Request', total: '', amount_paid: '' }),
      order({ order_id: 'done', status: 'Complete', due_date: '2026-12-20' }),
      order({ order_id: 'gone', status: 'Canceled' }),
      order({ order_id: 'early', due_date: '2026-12-18' }),
      order({ order_id: 'late', due_date: '2026-12-21' }),
      order({ order_id: 'no-date', due_date: '' }),
    ]);
    env.tabs.appendRows('OrderItems', [
      { order_id: 'a', line_no: '2', good_id: '', good_name: 'Birthday cake', variant: '', qty: '1', unit_price: '', item_note: 'Blue icing' },
      { order_id: 'a', line_no: '1', good_id: 'g1', good_name: 'Chocolate Chip', variant: 'Dozen', qty: '2', unit_price: '18.00' },
    ]);
    env.tabs.appendRows('FormQuestions', [
      { question_id: 'q1', label: 'How did you hear about us?', print_label: 'Heard via', type: 'text', active: 'TRUE' },
      { question_id: 'q2', label: 'Allergies', print_label: '', type: 'text', active: 'TRUE' },
    ]);
    env.tabs.appendRows('Payments', ['a', 'done'].map((id) => ({ payment_id: `p-${id}`, order_id: id, date: '2026-11-30', amount: '24.00' })));

    const reply = data(call('reports.orders', { from: '2026-12-19', to: '2026-12-20' }));
    expect(reply.orders.map((o) => o.orderId).sort()).toEqual(['a', 'done']);
    const a = reply.orders.find((o) => o.orderId === 'a');
    expect(a).toEqual({
      orderId: 'a',
      orderNumber: '2026-a',
      status: 'Paid',
      customerName: 'Ada Lovelace',
      customerPhone: '(555) 010-0100',
      dueDate: '2026-12-19',
      dueTime: '10:00',
      fulfillment: 'delivery',
      address: '12 Oak St',
      customerNotes: 'Ring twice',
      internalNotes: 'Regular',
      total: 2400,
      amountPaid: 2400,
      answers: [
        { label: 'Heard via', value: 'Instagram' },
        { label: 'Allergies', value: 'Nuts' },
      ],
      lines: [
        { goodId: 'g1', goodName: 'Chocolate Chip', variant: 'Dozen', qty: 2, unitPrice: 1800, itemNote: '' },
        { goodId: null, goodName: 'Birthday cake', variant: '', qty: 1, unitPrice: null, itemNote: 'Blue icing' },
      ],
    });
    expect(reply.orders.find((o) => o.orderId === 'request')).toBeUndefined();
  });

  it('reports rows it cannot read instead of failing', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [order({ order_id: 'ok' }), order({ order_id: 'bad', status: 'Maybe' })]);
    env.tabs.appendRows('Payments', [{ payment_id: 'p-ok', order_id: 'ok', date: '2026-11-30', amount: '24.00' }]);
    const reply = data(call('reports.orders', { from: '2026-12-19', to: '2026-12-19' }));
    expect(reply.orders.map((o) => o.orderId)).toEqual(['ok']);
    expect(reply.problems).toHaveLength(1);
  });

  it('refuses a backwards or too-long range', async () => {
    const { call } = await signedInShop();
    expect(errorOf(call('reports.orders', { from: '2026-12-20', to: '2026-12-19' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('reports.orders', { from: '2026-01-01', to: '2026-12-31' }))?.code).toBe('BAD_REQUEST');
  });

  it('returns one drop’s paid orders, whatever their dates (NAV-DROPS-01)', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order({ order_id: 'in', drop_id: 'drop_1', due_date: '2026-12-19' }),
      order({ order_id: 'in-late', drop_id: 'drop_1', due_date: '2027-03-01' }),
      order({ order_id: 'unpaid', drop_id: 'drop_1' }),
      order({ order_id: 'gone', drop_id: 'drop_1', status: 'Canceled' }),
      order({ order_id: 'other', drop_id: 'drop_2' }),
      order({ order_id: 'none' }),
    ]);
    env.tabs.appendRows(
      'Payments',
      ['in', 'in-late', 'gone', 'other', 'none'].map((id) => ({ payment_id: `p-${id}`, order_id: id, date: '2026-11-30', amount: '24.00' })),
    );
    const reply = data(call('reports.orders', { dropId: 'drop_1' }));
    expect(reply.orders.map((o) => o.orderId).sort()).toEqual(['in', 'in-late']);
    expect(errorOf(call('reports.orders', { dropId: '' }))?.code).toBe('BAD_REQUEST');
  });

  it('is for the signed-in owner only', async () => {
    const { handleRequest } = await import('./Main');
    const { env } = await signedInShop();
    const reply = handleRequest(JSON.stringify({ action: 'reports.orders', payload: { from: '2026-12-19', to: '2026-12-19' } }), env);
    expect(errorOf(reply)?.code).toBe('UNAUTHORIZED');
  });
});
