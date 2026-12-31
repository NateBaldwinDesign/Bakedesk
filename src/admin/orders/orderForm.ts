/** The order editor's form values and how they turn into a save (plan Section 8). */
import { groupOrderLines } from '../../logic/addOns';
import { checkDate, checkGood } from '../../logic/availability';
import type { Good } from '../../logic/model';
import {
  dateProblemText,
  goodProblemText,
  itemSummary,
  type EditorData,
  type OrderDetail,
  type OrdersSavePayload,
  type OrderSummary,
  type PaidSoFar,
  type PaymentMethod,
} from '../../logic/orderContracts';
import { balanceDue, deliveryAdjustment, orderTotals, unitPrice, withoutDeliveryFee, type OrderTotals } from '../../logic/totals';
import { paymentStatus } from '../../logic/payments';
import { paymentOverdue } from '../../logic/paymentDeadline';
import { optionVariant, savedOptionItemName } from '../../logic/goodOptions';
import { orderChanges, type OrderSnapshot } from '../../logic/orderChanges';

export interface LineValues {
  /** Keeps React keys steady while lines are added and removed. */
  key: string;
  /** Null for a custom one-off line. */
  goodId: string | null;
  name: string;
  qty: number | string;
  /** A saved choice snapshot, kept as it was; blank for new lines. */
  variant: string;
  /** Set only when the baker deliberately chooses an option; saved snapshots otherwise stay unchanged. */
  option?: string;
  /** Cents saved with that choice (it may have cost extra); the script keeps it while the choice stays. */
  variantPrice: number | null;
  /** Dollars, for custom lines and goods priced by hand. */
  price: number | string;
  itemNote: string;
  /** The add-ons ticked on this good, in order (ADDON-01). Always empty on a custom line. */
  addOnIds: string[];
  /** Add-ons the saved order already had on this line, so one no longer offered can stay. */
  keptAddOns: AddOnChoice[];
}

/** An add-on the baker can tick on a line. */
export interface AddOnChoice {
  addOnId: string;
  name: string;
  /** Cents each, or null when it has no price. */
  price: number | null;
}

export interface OrderFormValues {
  /** The drop the order belongs to, `NO_DROP` for none, or '' while a new order hasn't chosen (ORDER-ONEOFF-01). */
  dropId: string;
  name: string;
  email: string;
  phone: string;
  dueDate: string;
  paymentDueDate?: string;
  dueTime: string;
  fulfillment: 'pickup' | 'delivery';
  address: string;
  /** Dollars; blank for no delivery fee (DELIVERY-01). */
  deliveryFee: number | string;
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

/** The drop choice for an order that belongs to no drop, like a one-off special request (ORDER-ONEOFF-01). */
export const NO_DROP = 'none';

/** How a good reads in the "Add a good" list, saying when it isn't on the menu. */
export function goodChoiceLabel(good: Pick<Good, 'name' | 'status' | 'sellable'>): string {
  if (good.status !== 'Active') return `${good.name} · ${good.status}`;
  return good.sellable ? good.name : `${good.name} · Not for sale`;
}

let nextKey = 0;
export const lineKey = () => `line-${(nextKey += 1)}`;

const toCents = (dollars: number | string): number | null =>
  typeof dollars === 'number' && Number.isFinite(dollars) && dollars >= 0 ? Math.round(dollars * 100) : null;
const toDollars = (cents: number | null): number | string => (cents === null ? '' : cents / 100);

export const findGood = (editor: EditorData, goodId: string | null): EditorData['goods'][number] | undefined =>
  goodId === null ? undefined : editor.goods.find((good) => good.goodId === goodId);

/** The baker types a price for custom lines and for goods without a fixed price. */
export const pricedByHand = (good: Good | undefined) => good === undefined || good.priceType !== 'fixed' || good.price === null;

export function newGoodLine(good: Good): LineValues {
  return {
    key: lineKey(),
    goodId: good.goodId,
    name: '',
    qty: Math.max(1, good.minQty ?? 1),
    variant: '',
    variantPrice: null,
    price: '',
    itemNote: '',
    addOnIds: [],
    keptAddOns: [],
  };
}

export const newCustomLine = (): LineValues => ({
  key: lineKey(),
  goodId: null,
  name: '',
  qty: 1,
  variant: '',
  variantPrice: null,
  price: '',
  itemNote: '',
  addOnIds: [],
  keptAddOns: [],
});

/** The add-ons the baker can tick on a line: the Active ones its good offers, then any it already had. */
export function addOnChoices(line: LineValues, editor: EditorData): AddOnChoice[] {
  if (line.goodId === null) return [];
  const offered = (editor.addOnOptions[line.goodId] ?? []).flatMap((id) => {
    const addOn = editor.addOns.find((entry) => entry.addOnId === id && entry.status === 'Active');
    return addOn ? [{ addOnId: addOn.addOnId, name: addOn.name, price: addOn.price }] : [];
  });
  const ids = new Set(offered.map((addOn) => addOn.addOnId));
  return [...offered, ...line.keptAddOns.filter((addOn) => !ids.has(addOn.addOnId))];
}

/** The ticked add-ons on a line, with their prices. */
function chosenAddOns(line: LineValues, editor: EditorData): AddOnChoice[] {
  const choices = addOnChoices(line, editor);
  return line.addOnIds.flatMap((id) => choices.find((addOn) => addOn.addOnId === id) ?? []);
}

/** The price of one unit as it will be saved, or null when it isn't priced yet. */
export function linePrice(line: LineValues, editor: EditorData): number | null {
  const good = findGood(editor, line.goodId);
  if (pricedByHand(good)) return toCents(line.price);
  return !line.option && line.variant !== '' && line.variantPrice !== null ? line.variantPrice : unitPrice(good as Good);
}

const quantity = (qty: number | string) => (typeof qty === 'number' && Number.isInteger(qty) && qty > 0 ? qty : 0);

/** The delivery fee an order charges, in cents; null for pickup or no fee. */
const deliveryFeeCents = (values: OrderFormValues): number | null => (values.fulfillment === 'delivery' ? toCents(values.deliveryFee) : null);

/** The usual delivery fee in dollars: the drop's own, or the shop's. Blank when there is none. */
export function usualDeliveryFee(editor: EditorData, dropId: string): number | string {
  const fees = editor.deliveryFees;
  const fee = fees ? (fees.drops[dropId] ?? fees.shop) : 0;
  return fee > 0 ? toDollars(fee) : '';
}

/** The live totals, or null while any line is unpriced. */
export function liveTotals(values: OrderFormValues, editor: EditorData): OrderTotals | null {
  const adjustments = editor.adjustments.filter((adjustment) => values.adjustmentIds.includes(adjustment.adjId));
  const totals = orderTotals(
    values.lines.flatMap((line) => [
      { unitPrice: linePrice(line, editor), qty: quantity(line.qty) },
      ...chosenAddOns(line, editor).map((addOn) => ({ unitPrice: addOn.price, qty: quantity(line.qty) })),
    ]),
    [...adjustments, ...deliveryAdjustment(deliveryFeeCents(values))],
    { mode: 'percent', value: 100 },
  );
  return totals;
}

/** A plain-English warning about the due date, matching what the shop script will say. */
export function dateHint(date: string, editor: EditorData): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const problem = checkDate(date, editor.today, { ...editor.rules, maxOrdersPerDay: null }, []);
  if (problem) return dateProblemText(problem, editor.rules);
  const max = editor.rules.maxOrdersPerDay;
  return max !== null && (editor.dateCounts[date] ?? 0) >= max ? dateProblemText('full', editor.rules) : null;
}

/** A new order, in `drop` when the baker came from one; its due date starts on the drop's pickup day. */
export function blankOrder(editor: EditorData, drop?: { dropId: string; pickupDate: string }): OrderFormValues {
  return {
    dropId: drop?.dropId ?? '',
    name: '',
    email: '',
    phone: '',
    dueDate: drop?.pickupDate ?? '',
    paymentDueDate: '',
    dueTime: '',
    fulfillment: 'pickup',
    address: '',
    deliveryFee: '',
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
  const asLine = (line: OrderDetail['lines'][number], good: Good | undefined, addOns: OrderDetail['lines']): LineValues => {
    const kept = addOns.flatMap((addOn) => (addOn.goodId ? [{ addOnId: addOn.goodId, name: addOn.goodName, price: addOn.unitPrice }] : []));
    return {
      key: lineKey(),
      goodId: good ? good.goodId : null,
      name: good ? '' : line.goodName,
      qty: line.qty,
      variant: good ? line.variant : '',
      variantPrice: good && line.variant !== '' ? line.unitPrice : null,
      price: pricedByHand(good) ? toDollars(line.unitPrice) : '',
      itemNote: line.itemNote,
      addOnIds: kept.map((addOn) => addOn.addOnId),
      keptAddOns: kept,
    };
  };
  // An add-on stays with its good. If the good can't be ordered any more, the add-on becomes its own custom line.
  const lines = groupOrderLines(order.lines).flatMap((group) => {
    const good = findGood(editor, group.line.goodId);
    if (good) return [asLine(group.line, good, group.addOns)];
    return [group.line, ...group.addOns].map((line) => asLine(line, undefined, []));
  });
  // The delivery fee has its own field, so a baker's fee with the same name isn't mistaken for it.
  const applied = withoutDeliveryFee(order.adjustments, order.deliveryFee ?? null);
  const values: OrderFormValues = {
    dropId: order.dropId || NO_DROP,
    name: order.customerName,
    email: order.customerEmail,
    phone: order.customerPhone,
    dueDate: order.dueDate ?? '',
    paymentDueDate: order.paymentDueDate ?? '',
    dueTime: order.dueTime ?? '',
    fulfillment: order.fulfillment === 'delivery' ? 'delivery' : 'pickup',
    address: order.address,
    deliveryFee: toDollars(order.deliveryFee ?? null),
    lines,
    answers: Object.fromEntries(order.answers.map((answer) => [answer.label, answer.value])),
    adjustmentIds: editor.adjustments
      .filter((adjustment) => applied.some((entry) => entry.name === adjustment.name))
      .map((adjustment) => adjustment.adjId),
    depositOn: false,
    deposit: toDollars(order.depositRequired),
    customerNotes: order.customerNotes,
    internalNotes: order.internalNotes,
    paidSoFar: 'none',
    paidMethod: 'venmo',
  };
  return values;
}

/** What the shop script receives. It re-prices everything it can from the Sheet. */
export function toPayload(values: OrderFormValues, editor: EditorData, orderId: string | undefined, override: boolean): OrdersSavePayload {
  return {
    ...(orderId ? { orderId } : {}),
    dropId: values.dropId === NO_DROP ? null : values.dropId,
    customer: {
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
    },
    dueDate: values.dueDate,
    ...(orderId && values.paymentDueDate !== undefined ? { paymentDueDate: values.paymentDueDate || null } : values.paymentDueDate ? { paymentDueDate: values.paymentDueDate } : {}),
    dueTime: values.dueTime,
    fulfillment: values.fulfillment,
    address: values.fulfillment === 'delivery' ? values.address : '',
    // An older shop script doesn't list the fees and wouldn't take one.
    ...(values.fulfillment === 'delivery' && editor.deliveryFees ? { deliveryFee: deliveryFeeCents(values) } : {}),
    lines: values.lines.map((line) => ({
      goodId: line.goodId,
      name: line.goodId === null ? line.name.trim() : '',
      qty: quantity(line.qty),
      variant: line.goodId === null || line.option ? '' : line.variant,
      ...(line.goodId !== null && line.option ? { option: line.option } : {}),
      unitPrice: pricedByHand(findGood(editor, line.goodId)) ? toCents(line.price) : null,
      itemNote: line.itemNote,
      addOnIds: line.goodId === null ? [] : line.addOnIds,
    })),
    answers: Object.entries(values.answers)
      .filter(([, value]) => value.trim() !== '')
      .map(([label, value]) => ({ label, value })),
    adjustmentIds: values.adjustmentIds,
    depositOverride: null,
    customerNotes: values.customerNotes,
    internalNotes: values.internalNotes,
    paidSoFar: orderId ? 'none' : values.paidSoFar,
    paidMethod: values.paidMethod,
    override,
  };
}

/**
 * Goods whose stock depends on other orders the editor doesn't load, so only the shop script can check them. The
 * Options also wait for current choice validation and combined limits; add-ons need the script's stock check. Moving
 * an order to another drop, or out of one, waits too, so each drop's Orders list refreshes.
 */
export const needsScriptCheck = (values: OrderFormValues, editor: EditorData, order?: OrderDetail): boolean =>
  (order !== undefined && values.dropId !== (order.dropId || NO_DROP)) ||
  values.lines.some((line) => line.option !== undefined || !!findGood(editor, line.goodId)?.options?.length || findGood(editor, line.goodId)?.stockMode === 'per_date' || (line.goodId !== null && line.addOnIds.length > 0)) ||
  (order?.lines.some((line) => typeof line.addOnFor === 'number' && line.addOnFor > 0) ?? false);

/** How many of each good the saved order holds, which counts as available while it's edited. */
function heldByOrder(order: OrderDetail): Map<string, number> {
  const held = new Map<string, number>();
  if (order.status === 'Canceled') return held;
  for (const line of order.lines) if (line.goodId) held.set(line.goodId, (held.get(line.goodId) ?? 0) + line.qty);
  return held;
}

/**
 * The warnings the shop script gives when an edited order breaks the shop's rules, worked out here so an edit can
 * save at once (D-134). Per-date stock needs other orders, so `needsScriptCheck` sends those edits to wait instead.
 */
export function editWarnings(values: OrderFormValues, editor: EditorData, order?: OrderDetail): string[] {
  const warnings: string[] = [];
  if (values.dueDate !== (order?.dueDate ?? '')) {
    const hint = dateHint(values.dueDate, editor);
    if (hint) warnings.push(hint);
  }
  const held = order ? heldByOrder(order) : new Map<string, number>();
  for (const line of values.lines) {
    const good = findGood(editor, line.goodId);
    if (!good) continue;
    const own = good.stockMode === 'total' ? (held.get(good.goodId) ?? 0) : 0;
    const problem = checkGood(own > 0 ? { ...good, stock: (good.stock ?? 0) + own } : good, { date: values.dueDate, qty: quantity(line.qty) }, []);
    // Like the script, the baker may add Hidden and not-for-sale goods herself (ORDER-ONEOFF-01).
    if (problem && !(problem === 'not_sold' && good.status !== 'Archived')) warnings.push(goodProblemText(problem, good));
  }
  return warnings;
}

/** The goods whose total stock a new order or an edit changes, so the save list knows this device changed them. */
export function stockGoods(values: OrderFormValues, editor: EditorData, order?: OrderDetail): string[] {
  if (order?.status === 'Canceled') return [];
  const ids = new Set([...values.lines.map((line) => line.goodId), ...(order?.lines ?? []).map((line) => line.goodId)]);
  return [...ids].filter((id) => findGood(editor, id)?.stockMode === 'total') as string[];
}

/** The order as the shop script will save it, for showing an edit at once. The script re-prices it all again. */
export function editedOrder(order: OrderDetail, values: OrderFormValues, editor: EditorData): OrderDetail {
  const totals = liveTotals(values, editor);
  const lines: OrderDetail['lines'] = [];
  for (const line of values.lines) {
    const good = findGood(editor, line.goodId);
    const qty = quantity(line.qty);
    const price = linePrice(line, editor);
    const lineNo = lines.length + 1;
    lines.push({
      lineNo,
      goodId: good ? good.goodId : null,
      goodName: good ? good.name : line.name.trim(),
      variant: good ? (line.option ? optionVariant(line.option) : line.variant) : '',
      qty,
      unitPrice: price,
      lineTotal: price === null ? null : price * qty,
      itemNote: line.itemNote.trim(),
    });
    if (!good) continue;
    for (const addOn of chosenAddOns(line, editor)) {
      lines.push({
        lineNo: lines.length + 1,
        goodId: addOn.addOnId,
        goodName: addOn.name,
        variant: '',
        qty,
        unitPrice: addOn.price,
        lineTotal: addOn.price === null ? null : addOn.price * qty,
        itemNote: '',
        addOnFor: lineNo,
      });
    }
  }
  const total = totals?.total ?? null;
  const status = paymentStatus(order.status, total, order.amountPaid);
  const deadline = values.paymentDueDate === undefined ? order.paymentDueDate : values.paymentDueDate || null;
  return {
    ...order,
    customerName: values.name.trim(),
    customerEmail: values.email.trim(),
    customerPhone: values.phone.trim(),
    dueDate: values.dueDate || null,
    paymentDueDate: deadline,
    paymentOverdue: !order.isTest && status === 'Request' && paymentOverdue(deadline, editor.today),
    dueTime: values.dueTime || null,
    fulfillment: values.fulfillment,
    address: values.fulfillment === 'delivery' ? values.address.trim() : '',
    deliveryFee: deliveryFeeCents(values),
    answers: Object.entries(values.answers)
      .map(([label, value]) => ({ label, value: value.trim() }))
      .filter((answer) => answer.value !== ''),
    customerNotes: values.customerNotes.trim(),
    internalNotes: values.internalNotes.trim(),
    lines,
    subtotal: totals?.subtotal ?? null,
    adjustments: totals?.applied ?? [],
    total,
    status,
    depositRequired: order.depositRequired,
    balanceDue: balanceDue(total, order.amountPaid),
  };
}

/**
 * A new order as it will look once the shop script saves it, shown at once (D-215). Its number and customer link
 * come from the script, so both stay blank until the order reloads.
 */
export function newOrderDetail(orderId: string, values: OrderFormValues, editor: EditorData): OrderDetail {
  const blank: OrderDetail = {
    orderId,
    orderNumber: '',
    status: 'Request',
    source: 'manual',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    dueDate: null,
    dueTime: null,
    fulfillment: 'pickup',
    address: '',
    answers: [],
    customerNotes: '',
    internalNotes: '',
    photoUrls: [],
    lines: [],
    subtotal: null,
    adjustments: [],
    total: null,
    depositRequired: null,
    amountPaid: 0,
    balanceDue: null,
    payments: [],
    invoiceSentAt: '',
    customerMarkedPaidAt: '',
    canceledByCustomerAt: '',
    invoiceToken: '',
    needsReminder: [],
    isTest: false,
    dropId: values.dropId === NO_DROP ? '' : values.dropId,
  };
  const shown = editedOrder(blank, values, editor);
  const paid = values.paidSoFar === 'full' && shown.total !== null ? shown.total : 0;
  if (paid === 0) return { ...shown, depositRequired: shown.total };
  return {
    ...shown,
    depositRequired: shown.total,
    amountPaid: paid,
    balanceDue: balanceDue(shown.total, paid),
    status: paymentStatus('Request', shown.total, paid),
    paymentOverdue: false,
    payments: [{ paymentId: `unsaved-${orderId}`, date: editor.today, amount: paid, method: values.paidMethod, note: 'Recorded when the order was added' }],
  };
}

/** The Orders list row for an order, after it changed on screen. */
export const editedSummary = (summary: OrderSummary, order: OrderDetail): OrderSummary => ({
  ...summary,
  status: order.status,
  customerName: order.customerName,
  dueDate: order.dueDate,
  dueTime: order.dueTime,
  itemSummary: itemSummary(order.lines),
  total: order.total,
  balanceDue: order.balanceDue,
  paymentDueDate: order.paymentDueDate,
  paymentOverdue: order.paymentOverdue,
  delivery: order.fulfillment === 'delivery',
});

const snapshot = (order: OrderDetail): OrderSnapshot => ({
  dueDate: order.dueDate,
  dueTime: order.dueTime,
  fulfillment: order.fulfillment,
  address: order.address,
  items: order.lines.map((line) => ({ name: savedOptionItemName(line.goodName, line.variant), qty: line.qty ?? 0 })),
  total: order.total,
  deposit: order.depositRequired,
});

/**
 * Whether an edit changes something the customer sees, so the updated invoice email has something to say. Uses the
 * same check as the shop script (OR-04), which still decides.
 */
export function customerSeesChanges(order: OrderDetail, values: OrderFormValues, editor: EditorData): boolean {
  const next = editedOrder(order, values, editor);
  if (order.status === 'Canceled' || next.total === null) return false;
  if ((next.paymentDueDate ?? '') !== (order.paymentDueDate ?? '')) return true;
  return orderChanges(snapshot(order), { ...snapshot(next), deposit: order.depositRequired }).length > 0;
}
