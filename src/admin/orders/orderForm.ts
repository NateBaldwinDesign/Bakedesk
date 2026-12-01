/** The order editor's form values and how they turn into a save (plan Section 8). */
import { checkDate } from '../../logic/availability';
import type { Good } from '../../logic/model';
import {
  dateProblemText,
  type EditorData,
  type OrderDetail,
  type OrdersSavePayload,
  type PaidSoFar,
  type PaymentMethod,
} from '../../logic/orderContracts';
import { orderTotals, unitPrice, type OrderTotals } from '../../logic/totals';

export interface LineValues {
  /** Keeps React keys steady while lines are added and removed. */
  key: string;
  /** Null for a custom one-off line. */
  goodId: string | null;
  name: string;
  qty: number | string;
  choices: Record<string, string>;
  /** Dollars, for custom lines and goods priced by hand. */
  price: number | string;
  itemNote: string;
}

export interface OrderFormValues {
  name: string;
  email: string;
  phone: string;
  dueDate: string;
  dueTime: string;
  fulfillment: 'pickup' | 'delivery';
  address: string;
  lines: LineValues[];
  /** Answer text keyed by question label. */
  answers: Record<string, string>;
  adjustmentIds: string[];
  depositOn: boolean;
  /** Dollars. */
  deposit: number | string;
  customerNotes: string;
  internalNotes: string;
  /** New orders only: what the customer already paid, and how. */
  paidSoFar: PaidSoFar;
  paidMethod: PaymentMethod;
}

let nextKey = 0;
export const lineKey = () => `line-${(nextKey += 1)}`;

const toCents = (dollars: number | string): number | null =>
  typeof dollars === 'number' && Number.isFinite(dollars) && dollars >= 0 ? Math.round(dollars * 100) : null;
const toDollars = (cents: number | null): number | string => (cents === null ? '' : cents / 100);

export const findGood = (editor: EditorData, goodId: string | null): Good | undefined =>
  goodId === null ? undefined : editor.goods.find((good) => good.goodId === goodId);

/** The baker types a price for custom lines and for goods without a fixed price. */
export const pricedByHand = (good: Good | undefined) => good === undefined || good.priceType !== 'fixed' || good.price === null;

export function newGoodLine(good: Good): LineValues {
  return {
    key: lineKey(),
    goodId: good.goodId,
    name: '',
    qty: Math.max(1, good.minQty ?? 1),
    choices: {},
    price: '',
    itemNote: '',
  };
}

export const newCustomLine = (): LineValues => ({
  key: lineKey(),
  goodId: null,
  name: '',
  qty: 1,
  choices: {},
  price: '',
  itemNote: '',
});

/** Reads "Flavor: Chocolate, Size: Large" back into choices, keeping only the good's own groups. */
export function parseVariant(variant: string, good: Good | undefined): Record<string, string> {
  const choices: Record<string, string> = {};
  if (!good || variant === '') return choices;
  let current = '';
  for (const part of variant.split(', ')) {
    const group = good.options.find((option) => part.startsWith(`${option.name}: `));
    if (group) {
      current = group.name;
      choices[current] = part.slice(group.name.length + 2);
    } else if (current) {
      // A comma inside a choice label, such as "Lemon, extra".
      choices[current] += `, ${part}`;
    }
  }
  return choices;
}

/** The price of one unit as it will be saved, or null when it isn't priced yet. */
export function linePrice(line: LineValues, editor: EditorData): number | null {
  const good = findGood(editor, line.goodId);
  return pricedByHand(good) ? toCents(line.price) : unitPrice(good as Good, line.choices);
}

const quantity = (qty: number | string) => (typeof qty === 'number' && Number.isInteger(qty) && qty > 0 ? qty : 0);

/** The live totals, or null while any line is unpriced. */
export function liveTotals(values: OrderFormValues, editor: EditorData): OrderTotals | null {
  const adjustments = editor.adjustments.filter((adjustment) => values.adjustmentIds.includes(adjustment.adjId));
  const totals = orderTotals(
    values.lines.map((line) => ({
      unitPrice: linePrice(line, editor),
      qty: quantity(line.qty),
    })),
    adjustments,
    editor.deposit,
  );
  if (totals === null || !values.depositOn) return totals;
  return {
    ...totals,
    depositRequired: Math.min(toCents(values.deposit) ?? 0, totals.total),
  };
}

/** A plain-English warning about the due date, matching what the shop script will say. */
export function dateHint(date: string, editor: EditorData): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const problem = checkDate(date, editor.today, { ...editor.rules, maxOrdersPerDay: null }, []);
  if (problem) return dateProblemText(problem, editor.rules);
  const max = editor.rules.maxOrdersPerDay;
  return max !== null && (editor.dateCounts[date] ?? 0) >= max ? dateProblemText('full', editor.rules) : null;
}

export function blankOrder(editor: EditorData): OrderFormValues {
  return {
    name: '',
    email: '',
    phone: '',
    dueDate: '',
    dueTime: '',
    fulfillment: 'pickup',
    address: '',
    lines: [],
    answers: {},
    adjustmentIds: editor.adjustments.filter((adjustment) => adjustment.autoApply).map((adjustment) => adjustment.adjId),
    depositOn: false,
    deposit: '',
    customerNotes: '',
    internalNotes: '',
    paidSoFar: 'none',
    paidMethod: 'venmo',
  };
}

/** Fills the form from a saved order. */
export function orderValues(order: OrderDetail, editor: EditorData): OrderFormValues {
  const lines = order.lines.map((line): LineValues => {
    const good = findGood(editor, line.goodId);
    return {
      key: lineKey(),
      goodId: good ? good.goodId : null,
      name: good ? '' : line.goodName,
      qty: line.qty,
      choices: parseVariant(line.variant, good),
      price: pricedByHand(good) ? toDollars(line.unitPrice) : '',
      itemNote: line.itemNote,
    };
  });
  const values: OrderFormValues = {
    name: order.customerName,
    email: order.customerEmail,
    phone: order.customerPhone,
    dueDate: order.dueDate ?? '',
    dueTime: order.dueTime ?? '',
    fulfillment: order.fulfillment === 'delivery' ? 'delivery' : 'pickup',
    address: order.address,
    lines,
    answers: Object.fromEntries(order.answers.map((answer) => [answer.label, answer.value])),
    adjustmentIds: editor.adjustments
      .filter((adjustment) => order.adjustments.some((applied) => applied.name === adjustment.name))
      .map((adjustment) => adjustment.adjId),
    depositOn: false,
    deposit: toDollars(order.depositRequired),
    customerNotes: order.customerNotes,
    internalNotes: order.internalNotes,
    paidSoFar: 'none',
    paidMethod: 'venmo',
  };
  const computed = liveTotals(values, editor);
  values.depositOn = order.depositRequired !== null && computed !== null && computed.depositRequired !== order.depositRequired;
  return values;
}

/** What the shop script receives. It re-prices everything it can from the Sheet. */
export function toPayload(values: OrderFormValues, editor: EditorData, orderId: string | undefined, override: boolean): OrdersSavePayload {
  const totals = liveTotals(values, editor);
  return {
    ...(orderId ? { orderId } : {}),
    customer: {
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
    },
    dueDate: values.dueDate,
    dueTime: values.dueTime,
    fulfillment: values.fulfillment,
    address: values.fulfillment === 'delivery' ? values.address : '',
    lines: values.lines.map((line) => ({
      goodId: line.goodId,
      name: line.goodId === null ? line.name.trim() : '',
      qty: quantity(line.qty),
      choices: Object.fromEntries(Object.entries(line.choices).filter(([, label]) => label !== '')),
      unitPrice: pricedByHand(findGood(editor, line.goodId)) ? toCents(line.price) : null,
      itemNote: line.itemNote,
    })),
    answers: Object.entries(values.answers)
      .filter(([, value]) => value.trim() !== '')
      .map(([label, value]) => ({ label, value })),
    adjustmentIds: values.adjustmentIds,
    depositOverride: values.depositOn ? (totals?.depositRequired ?? toCents(values.deposit) ?? 0) : null,
    customerNotes: values.customerNotes,
    internalNotes: values.internalNotes,
    paidSoFar: orderId ? 'none' : values.paidSoFar,
    paidMethod: values.paidMethod,
    override,
  };
}
