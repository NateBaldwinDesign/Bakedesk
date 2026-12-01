import { describe, expect, it } from 'vitest';
import type { EditorData, OrderDetail } from '../../logic/orderContracts';
import type { Good } from '../../logic/model';
import { blankOrder, dateHint, liveTotals, newCustomLine, newGoodLine, orderValues, parseVariant, toPayload } from './orderForm';

const good = (changes: Partial<Good>): Good => ({
  goodId: 'choc',
  name: 'Chocolate Chip',
  categoryId: '',
  status: 'Active',
  sellable: true,
  priceType: 'fixed',
  price: 1800,
  unitLabel: 'dozen',
  piecesPerUnit: null,
  minQty: null,
  maxQty: null,
  qtyStep: null,
  options: [],
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  stock: null,
  ...changes,
});

const CAKE = good({
  goodId: 'cake',
  name: 'Layer Cake',
  price: 4000,
  options: [
    { name: 'Size', required: true, choices: [{ label: '6 inch', priceChange: 0 }, { label: '8 inch', priceChange: 1500 }] },
    { name: 'Flavor', required: false, choices: [{ label: 'Lemon, extra', priceChange: 0 }] },
  ],
});

const EDITOR: EditorData = {
  today: '2026-11-30',
  goods: [good({}), CAKE, good({ goodId: 'wedding', name: 'Wedding Cake', priceType: 'variable', price: null })],
  adjustments: [
    { adjId: 'tax', name: 'Sales tax', kind: 'tax', mode: 'percent', amount: 10, taxable: false, autoApply: true },
    { adjId: 'off', name: 'Friend discount', kind: 'discount', mode: 'flat', amount: 500, taxable: false, autoApply: false },
  ],
  questions: [],
  customers: [],
  deposit: { mode: 'percent', value: 50 },
  rules: { paused: false, leadTimeDays: 3, maxOrdersPerDay: 2, bookingHorizonMonths: 3, blockedDates: ['2026-12-25'] },
  dateCounts: { '2026-12-10': 2 },
  problems: [],
};

describe('order form helpers', () => {
  it('reads a saved variant back into choices, even with commas in a label', () => {
    expect(parseVariant('Size: 8 inch, Flavor: Lemon, extra', CAKE)).toEqual({ Size: '8 inch', Flavor: 'Lemon, extra' });
    expect(parseVariant('Dozen', good({}))).toEqual({});
  });

  it('warns about the due date the same way the shop script does', () => {
    expect(dateHint('2026-12-01', EDITOR)).toBe('That day is sooner than your lead time of 3 days.');
    expect(dateHint('2026-12-25', EDITOR)).toBe('That day is blocked on your Schedule.');
    expect(dateHint('2026-12-10', EDITOR)).toBe('That day already has 2 orders, your daily limit.');
    expect(dateHint('2026-12-11', EDITOR)).toBeNull();
    expect(dateHint('', EDITOR)).toBeNull();
  });

  it('totals the order live, and only once every line has a price', () => {
    const values = blankOrder(EDITOR);
    expect(values.adjustmentIds).toEqual(['tax']);
    values.lines = [{ ...newGoodLine(CAKE), choices: { Size: '8 inch' } }, { ...newCustomLine(), name: 'Candles', price: 3 }];
    expect(liveTotals(values, EDITOR)).toMatchObject({ subtotal: 5800, total: 6380, depositRequired: 3190 });

    values.depositOn = true;
    values.deposit = 100;
    expect(liveTotals(values, EDITOR)?.depositRequired).toBe(6380);

    values.lines.push(newGoodLine(EDITOR.goods[2] as Good));
    expect(liveTotals(values, EDITOR)).toBeNull();
  });

  it('sends hand prices only for lines without a fixed price', () => {
    const values = blankOrder(EDITOR);
    Object.assign(values, { name: ' Ada ', dueDate: '2026-12-11', address: 'Ignored for pickup', paidSoFar: 'full', paidMethod: 'zelle' });
    values.lines = [{ ...newGoodLine(good({})), price: 1 }, { ...newGoodLine(EDITOR.goods[2] as Good), price: 250.5 }];
    values.answers = { Allergies: 'None', Blank: ' ' };
    expect(toPayload(values, EDITOR, undefined, false)).toMatchObject({
      customer: { name: 'Ada' },
      address: '',
      lines: [
        { goodId: 'choc', qty: 1, unitPrice: null },
        { goodId: 'wedding', qty: 1, unitPrice: 25050 },
      ],
      answers: [{ label: 'Allergies', value: 'None' }],
      depositOverride: null,
      paidSoFar: 'full',
      paidMethod: 'zelle',
      override: false,
    });
    expect(toPayload(values, EDITOR, 'o1', true)).toMatchObject({ orderId: 'o1', paidSoFar: 'none', override: true });
  });

  it('fills the form from a saved order, spotting a hand-set deposit', () => {
    const order = {
      orderId: 'o1',
      customerName: 'Ada',
      customerEmail: '',
      customerPhone: '',
      dueDate: '2026-12-11',
      dueTime: null,
      fulfillment: 'delivery',
      address: '1 Oak Lane',
      answers: [{ label: 'Allergies', value: 'Nuts' }],
      adjustments: [{ name: 'Friend discount', kind: 'discount', amount: -500 }],
      depositRequired: 1000,
      customerNotes: '',
      internalNotes: '',
      lines: [
        { lineNo: 1, goodId: 'cake', goodName: 'Layer Cake', variant: 'Size: 6 inch', qty: 1, unitPrice: 4000, lineTotal: 4000, itemNote: '' },
        { lineNo: 2, goodId: null, goodName: 'Candles', variant: '', qty: 2, unitPrice: 250, lineTotal: 500, itemNote: 'Gold' },
      ],
    } as unknown as OrderDetail;
    const values = orderValues(order, EDITOR);
    expect(values).toMatchObject({
      dueTime: '',
      fulfillment: 'delivery',
      answers: { Allergies: 'Nuts' },
      adjustmentIds: ['off'],
      depositOn: true,
      deposit: 10,
    });
    expect(values.lines.map(({ goodId, name, choices, price }) => ({ goodId, name, choices, price }))).toEqual([
      { goodId: 'cake', name: '', choices: { Size: '6 inch' }, price: '' },
      { goodId: null, name: 'Candles', choices: {}, price: 2.5 },
    ]);
    expect(orderValues({ ...order, depositRequired: 2000 }, EDITOR).depositOn).toBe(false);
  });
});
