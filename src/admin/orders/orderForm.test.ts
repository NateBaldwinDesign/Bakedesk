import { describe, expect, it } from 'vitest';
import type { EditorData, OrderDetail } from '../../logic/orderContracts';
import type { Good } from '../../logic/model';
import {
  addOnChoices,
  blankOrder,
  dateHint,
  editedOrder,
  editedSummary,
  editWarnings,
  goodChoiceLabel,
  liveTotals,
  needsScriptCheck,
  newCustomLine,
  newOrderDetail,
  newGoodLine,
  NO_DROP,
  orderValues,
  stockGoods,
  toPayload,
  usualDeliveryFee,
} from './orderForm';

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
  addOns: [],
  addOnOptions: {},
};

describe('order form helpers', () => {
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
    // A choice saved before options were removed (D-093) keeps its saved price.
    values.lines = [{ ...newGoodLine(CAKE), variant: 'Size: 8 inch', variantPrice: 5500 }, { ...newCustomLine(), name: 'Candles', price: 3 }];
    expect(liveTotals(values, EDITOR)).toMatchObject({ subtotal: 5800, total: 6380, depositRequired: 6380 });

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

  it('sends null for No drop, and treats a saved order without a drop as No drop (ORDER-ONEOFF-01)', () => {
    const values = { ...blankOrder(EDITOR, { dropId: 'd1', pickupDate: '2026-12-11' }), lines: [newGoodLine(CAKE)] };
    expect(toPayload(values, EDITOR, undefined, false).dropId).toBe('d1');
    expect(toPayload({ ...values, dropId: NO_DROP }, EDITOR, undefined, false).dropId).toBeNull();
    const order = { dropId: '', status: 'Request', lines: [], answers: [], adjustments: [] } as unknown as OrderDetail;
    expect(orderValues(order, EDITOR).dropId).toBe(NO_DROP);
    expect(needsScriptCheck({ ...orderValues(order, EDITOR), dropId: 'd1' }, EDITOR, order)).toBe(true);
  });

  it('labels goods that aren’t on the menu in the Add a good list (ORDER-ONEOFF-01)', () => {
    expect(goodChoiceLabel(CAKE)).toBe('Layer Cake');
    expect(goodChoiceLabel({ ...CAKE, status: 'Hidden' })).toBe('Layer Cake · Hidden');
    expect(goodChoiceLabel({ ...CAKE, sellable: false })).toBe('Layer Cake · Not for sale');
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
        { lineNo: 1, goodId: 'cake', goodName: 'Layer Cake', variant: 'Size: 8 inch', qty: 1, unitPrice: 5500, lineTotal: 5500, itemNote: '' },
        { lineNo: 2, goodId: null, goodName: 'Candles', variant: '', qty: 2, unitPrice: 250, lineTotal: 500, itemNote: 'Gold' },
      ],
    } as unknown as OrderDetail;
    const values = orderValues(order, EDITOR);
    expect(values).toMatchObject({
      dueTime: '',
      fulfillment: 'delivery',
      answers: { Allergies: 'Nuts' },
      adjustmentIds: ['off'],
      depositOn: false,
      deposit: 10,
    });
    expect(values.lines.map(({ goodId, name, variant, variantPrice, price }) => ({ goodId, name, variant, variantPrice, price }))).toEqual([
      { goodId: 'cake', name: '', variant: 'Size: 8 inch', variantPrice: 5500, price: '' },
      { goodId: null, name: 'Candles', variant: '', variantPrice: null, price: 2.5 },
    ]);
    expect(toPayload(values, EDITOR, 'o1', false).lines.map((line) => line.variant)).toEqual(['Size: 8 inch', '']);
    expect(orderValues({ ...order, depositRequired: 2750 }, EDITOR).depositOn).toBe(false);
  });

  describe('saving an edit at once (D-134)', () => {
    const STOCKED = good({ goodId: 'buns', name: 'Buns', price: 500, stockMode: 'total', stock: 1 });
    const editor = { ...EDITOR, goods: [...EDITOR.goods, STOCKED] };
    const order = {
      orderId: 'o1',
      status: 'Confirmed',
      customerName: 'Ada',
      customerEmail: '',
      customerPhone: '',
      dueDate: '2026-12-11',
      dueTime: null,
      fulfillment: 'pickup',
      address: '',
      answers: [],
      adjustments: [],
      depositRequired: 500,
      amountPaid: 500,
      customerNotes: '',
      internalNotes: '',
      lines: [{ lineNo: 1, goodId: 'buns', goodName: 'Buns', variant: '', qty: 2, unitPrice: 500, lineTotal: 1000, itemNote: '' }],
    } as unknown as OrderDetail;

    it('counts the order’s own held stock, and warns about a new date only when it changed', () => {
      const values = orderValues(order, editor);
      expect(editWarnings(values, editor, order)).toEqual([]);
      values.lines = [{ ...values.lines[0]!, qty: 4 }];
      values.dueDate = '2026-12-01';
      expect(editWarnings(values, editor, order)).toEqual([
        'That day is sooner than your lead time of 3 days.',
        'Buns doesn’t have that many left.',
      ]);
      expect(stockGoods(values, editor, order)).toEqual(['buns']);
      expect(stockGoods(values, editor, { ...order, status: 'Canceled' })).toEqual([]);
    });

    it('checks a new order like the shop script: the date always, Hidden goods allowed (D-215)', () => {
      const hidden = { ...editor, goods: [...editor.goods, good({ goodId: 'secret', name: 'Secret Loaf', status: 'Hidden', sellable: false })] };
      const values = { ...blankOrder(hidden), dueDate: '2026-12-01', lines: [newGoodLine(hidden.goods[4]!), { ...newGoodLine(STOCKED), qty: 2 }] };
      expect(editWarnings(values, hidden)).toEqual(['That day is sooner than your lead time of 3 days.', 'Buns doesn’t have that many left.']);
      expect(stockGoods(values, hidden)).toEqual(['buns']);
    });

    it('shows a new order at once as a Request with no number or link yet, paid in full when the baker says so (D-215)', () => {
      const values = { ...blankOrder(EDITOR), dropId: 'drop_1', name: ' Ada ', dueDate: '2026-12-11', lines: [newGoodLine(CAKE)], paidSoFar: 'full' as const };
      const shown = newOrderDetail('ord_abc123xyz0', values, EDITOR);
      expect(shown).toMatchObject({ orderId: 'ord_abc123xyz0', orderNumber: '', invoiceToken: '', source: 'manual', customerName: 'Ada', dropId: 'drop_1', total: 4400, amountPaid: 4400, balanceDue: 0, status: 'Paid' });
      expect(shown.payments).toMatchObject([{ amount: 4400, method: 'venmo' }]);
      expect(newOrderDetail('ord_abc123xyz0', { ...values, dropId: NO_DROP, paidSoFar: 'none' }, EDITOR)).toMatchObject({ dropId: '', amountPaid: 0, status: 'Request', payments: [] });
    });

    it('leaves per-date stock for the shop script to check', () => {
      const values = orderValues(order, editor);
      expect(needsScriptCheck(values, editor)).toBe(false);
      const perDate = { ...editor, goods: [{ ...STOCKED, stockMode: 'per_date' as const }] };
      expect(needsScriptCheck(values, perDate)).toBe(true);
    });

    it('shows the edited order with new lines, totals and balance', () => {
      const values = orderValues(order, editor);
      values.name = '  Ada Lovelace ';
      values.lines = [...values.lines, { ...newCustomLine(), name: ' Candles ', price: 2.5, qty: 2 }];
      const next = editedOrder(order, values, editor);
      expect(next.customerName).toBe('Ada Lovelace');
      expect(next.lines.map((line) => [line.goodName, line.qty, line.lineTotal])).toEqual([
        ['Buns', 2, 1000],
        ['Candles', 2, 500],
      ]);
      expect(next.total).toBe(liveTotals(values, editor)?.total);
      expect(next.balanceDue).toBe((next.total ?? 0) - 500);
    });

    it('updates overdue and payment eligibility immediately after repricing or explicitly changing the deadline', () => {
      const paid = { ...order, status: 'Paid' as const, amountPaid: 1000, paymentDueDate: '2026-11-29', paymentOverdue: false };
      const values = orderValues(paid, editor);
      values.adjustmentIds = [];
      values.lines[0]!.qty = 3;
      const repriced = editedOrder(paid, values, editor);
      expect(repriced).toMatchObject({ status: 'Request', paymentOverdue: true, balanceDue: 500 });
      expect(editedSummary({ ...repriced, status: 'Paid', itemSummary: '', customerMarkedPaid: false, canceledByCustomer: false, delivery: false }, repriced).status).toBe('Request');
      values.paymentDueDate = '2026-12-01';
      expect(editedOrder(repriced, values, editor).paymentOverdue).toBe(false);
    });
  });
});

describe('add-ons in the order editor (ADDON-01)', () => {
  const editor: EditorData = {
    ...EDITOR,
    addOns: [
      { addOnId: 'gift', name: 'Gift box', price: 200, status: 'Active' },
      { addOnId: 'card', name: 'Card', price: 0, status: 'Active' },
      { addOnId: 'old', name: 'Old ribbon', price: 100, status: 'Hidden' },
    ],
    addOnOptions: { cake: ['card', 'gift', 'old'] },
  };
  const order = {
    orderId: 'o1',
    status: 'Request',
    customerName: 'Ada',
    customerEmail: '',
    customerPhone: '',
    dueDate: '2026-12-11',
    dueTime: null,
    fulfillment: 'pickup',
    address: '',
    answers: [],
    adjustments: [],
    depositRequired: null,
    amountPaid: 0,
    customerNotes: '',
    internalNotes: '',
    lines: [
      { lineNo: 1, goodId: 'cake', goodName: 'Layer Cake', variant: '', qty: 2, unitPrice: 4000, lineTotal: 8000, itemNote: '' },
      { lineNo: 2, goodId: 'choc', goodName: 'Chocolate Chip', variant: '', qty: 1, unitPrice: 1800, lineTotal: 1800, itemNote: '' },
      { lineNo: 3, goodId: 'old', goodName: 'Old ribbon', variant: '', qty: 2, unitPrice: 100, lineTotal: 200, itemNote: '', addOnFor: 1 },
    ],
  } as unknown as OrderDetail;

  it('puts saved add-ons back on their good, and offers Active ones plus any already chosen', () => {
    const values = orderValues(order, editor);
    expect(values.lines.map((line) => [line.goodId, line.addOnIds])).toEqual([
      ['cake', ['old']],
      ['choc', []],
    ]);
    expect(addOnChoices(values.lines[0]!, editor).map((addOn) => addOn.name)).toEqual(['Card', 'Gift box', 'Old ribbon']);
    expect(addOnChoices(values.lines[1]!, editor)).toEqual([]);
    expect(addOnChoices(newCustomLine(), editor)).toEqual([]);
  });

  it('charges each add-on for every one ordered, and sends the ticked ones with their good', () => {
    const values = orderValues(order, editor);
    values.adjustmentIds = [];
    values.lines[0]!.addOnIds = ['gift', 'old'];
    expect(liveTotals(values, editor)?.subtotal).toBe(8000 + 400 + 200 + 1800);
    expect(toPayload(values, editor, 'o1', false).lines.map((line) => line.addOnIds)).toEqual([['gift', 'old'], []]);
    expect(editedOrder(order, values, editor).lines.map((line) => [line.lineNo, line.goodName, line.qty, line.lineTotal, line.addOnFor])).toEqual([
      [1, 'Layer Cake', 2, 8000, undefined],
      [2, 'Gift box', 2, 400, 1],
      [3, 'Old ribbon', 2, 200, 1],
      [4, 'Chocolate Chip', 1, 1800, undefined],
    ]);
  });

  it('keeps an add-on as its own item when its good can no longer be ordered', () => {
    const values = orderValues(order, { ...editor, goods: EDITOR.goods.filter((entry) => entry.goodId !== 'cake') });
    expect(values.lines.map((line) => [line.goodId, line.name, line.addOnIds])).toEqual([
      [null, 'Layer Cake', []],
      [null, 'Old ribbon', []],
      ['choc', '', []],
    ]);
  });

  it('lets the shop script check an edit when add-ons are on the order before or after it', () => {
    const plain = { ...order, lines: order.lines.slice(1, 2) };
    const values = orderValues(plain, editor);
    expect(needsScriptCheck(values, editor, plain)).toBe(false);
    expect(needsScriptCheck(orderValues(order, editor), editor, order)).toBe(true);
    values.lines = [{ ...newGoodLine(CAKE), addOnIds: ['gift'] }];
    expect(needsScriptCheck(values, editor, plain)).toBe(true);
  });
});

describe('delivery fee (DELIVERY-01)', () => {
  const editor: EditorData = { ...EDITOR, adjustments: [], deliveryFees: { shop: 500, drops: { d1: 0, d2: 900 } } };
  const delivery = { ...blankOrder(editor), fulfillment: 'delivery' as const, address: '9 Elm Rd', deliveryFee: 8, lines: [newGoodLine(good({}))] };

  it('starts from the drop’s own fee, or the shop’s', () => {
    expect(usualDeliveryFee(editor, 'd2')).toBe(9);
    expect(usualDeliveryFee(editor, 'd1')).toBe('');
    expect(usualDeliveryFee(editor, 'other')).toBe(5);
    expect(usualDeliveryFee(EDITOR, 'd2')).toBe('');
  });

  it('counts for delivery only, and is sent only to a script that knows it', () => {
    expect(liveTotals(delivery, editor)?.total).toBe(2600);
    expect(liveTotals({ ...delivery, fulfillment: 'pickup' }, editor)?.total).toBe(1800);
    expect(toPayload(delivery, editor, undefined, false).deliveryFee).toBe(800);
    expect(toPayload({ ...delivery, deliveryFee: '' }, editor, undefined, false).deliveryFee).toBeNull();
    expect(toPayload({ ...delivery, fulfillment: 'pickup' }, editor, undefined, false)).not.toHaveProperty('deliveryFee');
    expect(toPayload(delivery, EDITOR, undefined, false)).not.toHaveProperty('deliveryFee');
  });

  it('keeps the fee when a saved order is opened and saved again, without doubling it', () => {
    const own = { ...editor, adjustments: [{ adjId: 'own', name: 'Delivery', kind: 'fee' as const, mode: 'flat' as const, amount: 800, taxable: false, autoApply: false }] };
    const saved = newOrderDetail('o1', delivery, own);
    expect(saved).toMatchObject({ deliveryFee: 800, total: 2600 });
    const values = orderValues(saved, own);
    expect(values).toMatchObject({ deliveryFee: 8, adjustmentIds: [] });
    expect(editedOrder(saved, values, own).total).toBe(2600);
  });
});
