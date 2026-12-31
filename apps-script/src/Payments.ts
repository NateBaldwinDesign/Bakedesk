/**
 * Payments and status changes on one order (plan Sections 4 and 6, P3-T03): `orders.addPayment`,
 * `orders.deletePayment`, `orders.setStatus`, `orders.sendInvoice` and `orders.paymentNotReceived`. The script works out the amount paid,
 * the balance and the automatic status itself; it never takes them from the app.
 */
import {
  ordersAddPaymentPayload,
  ordersDeletePaymentPayload,
  ordersPaymentNotReceivedPayload,
  ordersSendInvoicePayload,
  ordersSetStatusPayload,
  type OrdersAddPaymentData,
  type OrderStatusData,
} from '../../src/logic/orderContracts';
import type { OrderStatus } from '../../src/logic/model';
import { amountDueNow } from '../../src/logic/invoice';
import { fullyPaid, paymentStatus, statusAfterInvoice, statusAfterPayments } from '../../src/logic/payments';
import { paymentOverdue } from '../../src/logic/paymentDeadline';
import { centsToDollars, type CellValue } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { emailCustomer, orderEmailLook, invoiceEmail, orderLink, paymentEmail, paymentNotReceivedEmail } from './Notify';
import { dropOf, isDelivery, pickupPlaceFor, pickupTimesFor } from './OrderPlace';
import { findOrder, paymentRow, type OrderRow } from './Orders';
import { shopToday } from './Schedule';
import { changeTotalStock, heldQty } from './Stock';
import { clearStorefrontCache, readSettings } from './Settings';
import { appendRow, logLine, newId, parsePayload, readTable, updateRow, type RowValues } from './Table';

/** "$15.00" for messages. */
const formatDollars = (cents: number) => `$${centsToDollars(cents)}`;

/** Dollars for a money cell. Negative amounts go in as numbers, so the formula guard doesn't make them text. */
const moneyValue = (cents: number): CellValue => (cents < 0 ? cents / 100 : centsToDollars(cents));

export const paidSoFar = (env: ShopEnv, orderId: string): number =>
  readTable(env, 'Payments', paymentRow)
    .rows.filter((payment) => payment.order_id === orderId)
    .reduce((sum, payment) => sum + payment.amount, 0);

/** Copies the status to the order's item rows, which the baker uses for their own reports. */
function copyStatusToItems(env: ShopEnv, orderId: string, status: OrderStatus): void {
  env.tabs.readRows('OrderItems').forEach((row, index) => {
    if ((row.order_id ?? '').trim() === orderId) env.tabs.updateCells('OrderItems', index, { order_status: status });
  });
}

/** Writes the order's new status (and any other cells), stamping when it became Paid or Complete. */
export function writeOrder(env: ShopEnv, order: OrderRow, status: OrderStatus, changes: RowValues<'Orders'> = {}): void {
  const now = env.now().toISOString();
  const stamps: RowValues<'Orders'> = {};
  if (status !== order.status) {
    const unpaid = status === 'Request' || status === 'Pending Deposit' || status === 'Confirmed';
    stamps.paid_at = status === 'Paid' ? now : unpaid ? '' : undefined;
    stamps.completed_at = status === 'Complete' ? now : '';
  }
  updateRow(env, 'Orders', 'order_id', order.order_id, { ...stamps, ...changes, status, updated_at: now });
  if (status !== order.status) copyStatusToItems(env, order.order_id, status);
  clearStorefrontCache(env);
}

/** The amount paid and balance after the payments changed, with the automatic status. */
function afterPaymentsChanged(env: ShopEnv, order: OrderRow, before: number): { status: OrderStatus; changes: RowValues<'Orders'> } {
  const after = paidSoFar(env, order.order_id);
  const status = statusAfterPayments(order.status, { total: order.total, deposit: order.deposit_required, before, after });
  return {
    status,
    changes: { amount_paid: moneyValue(after), balance_due: order.total === null ? '' : moneyValue(order.total - after) },
  };
}

export function addPayment(payload: unknown, env: ShopEnv): OrdersAddPaymentData {
  const input = parsePayload(ordersAddPaymentPayload, payload);
  return env.withLock((): OrdersAddPaymentData => {
    const order = findOrder(env, input.orderId);
    const before = paidSoFar(env, order.order_id);
    const warnings: string[] = [];
    if (order.total !== null && input.amount > order.total - before) {
      warnings.push(`${formatDollars(input.amount)} is more than the ${formatDollars(Math.max(order.total - before, 0))} balance.`);
    }
    if (warnings.length > 0 && !input.override) return { saved: false, status: order.status, warnings };

    appendRow(env, 'Payments', {
      payment_id: newId(env, 'pay'),
      order_id: order.order_id,
      date: input.date || shopToday(env, readSettings(env)),
      amount: centsToDollars(input.amount),
      method: input.method,
      note: input.note,
      created_at: env.now().toISOString(),
    });
    const { status, changes } = afterPaymentsChanged(env, order, before);
    const token = order.invoice_token || (input.email ? newInvoiceToken(env) : '');
    // The baker has now seen the customer's 'I sent payment', so the flag clears.
    writeOrder(env, order, status, { ...changes, customer_marked_paid_at: '', ...(token ? { invoice_token: token } : {}) });
    logLine(env, 'info', 'orders.addPayment', `Recorded ${formatDollars(input.amount)} by ${input.method} for order ${order.order_number}.`);
    if (!input.email) return { saved: true, status, warnings, email: 'off' };
    const paid = before + input.amount;
    const settings = readSettings(env);
    const drop = dropOf(env, order, 'orders.addPayment');
    const look = orderEmailLook(env, settings, order);
    const content = paymentEmail(look, {
      customerName: order.customer_name,
      orderNumber: order.order_number,
      amount: input.amount,
      paid,
      balance: order.total === null ? null : order.total - paid,
      link: orderLink(input.siteUrl, token),
      note: input.note,
      dueDate: order.due_date,
      delivery: isDelivery(order),
      ...pickupTimesFor(order, drop),
      pickupPlace: pickupPlaceFor(settings, order, status, drop),
    });
    const email = emailCustomer(env, order.customer_email, look, content, `a payment receipt for order ${order.order_number}`);
    return { saved: true, status, warnings, email };
  });
}

export function deletePayment(payload: unknown, env: ShopEnv): OrderStatusData {
  const input = parsePayload(ordersDeletePaymentPayload, payload);
  return env.withLock((): OrderStatusData => {
    const order = findOrder(env, input.orderId);
    const rows = env.tabs.readRows('Payments');
    const index = rows.findIndex((row) => (row.payment_id ?? '').trim() === input.paymentId && (row.order_id ?? '').trim() === order.order_id);
    if (index < 0) throw new ShopError('NOT_FOUND', "That payment isn't in your Sheet anymore. Reload the order.");
    const before = paidSoFar(env, order.order_id);
    env.tabs.deleteRow('Payments', index);
    const { status, changes } = afterPaymentsChanged(env, order, before);
    writeOrder(env, order, status, changes);
    logLine(env, 'info', 'orders.deletePayment', `Removed a ${rows[index]?.amount ?? ''} payment from order ${order.order_number}.`);
    return { status };
  });
}

export function setStatus(payload: unknown, env: ShopEnv): OrderStatusData {
  const input = parsePayload(ordersSetStatusPayload, payload);
  return env.withLock((): OrderStatusData => {
    const order = findOrder(env, input.orderId);
    if (input.status !== 'Canceled' && input.status !== 'Request' && !fullyPaid(order.total, paidSoFar(env, order.order_id))) {
      throw new ShopError('BAD_REQUEST', 'Verify and record the full payment before confirming or completing this order.');
    }
    if (input.status === 'Pending Deposit' || input.status === 'Confirmed') {
      throw new ShopError('BAD_REQUEST', 'Use Request for unpaid orders or Paid after recording the full payment.');
    }
    const restoring = input.status !== 'Canceled' && order.status === 'Canceled';
    const status = paymentStatus(input.status, order.total, paidSoFar(env, order.order_id));
    writeOrder(env, order, status, restoring ? { canceled_by_customer_at: '' } : {});
    const canceling = input.status === 'Canceled' && order.status !== 'Canceled';
    if ((canceling || restoring) && !order.is_test) {
      const held = heldQty(env, order.order_id);
      changeTotalStock(env, new Map([...held].map(([goodId, qty]) => [goodId, canceling ? -qty : qty])), 'orders.setStatus', order.order_number);
    }
    logLine(env, 'info', 'orders.setStatus', `Changed order ${order.order_number} from ${order.status} to ${input.status}.`);
    return { status };
  });
}

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** 32 random letters and digits: the order's private link code (plan Section 5). Made when the order is. */
export const newInvoiceToken = (env: ShopEnv) =>
  env.randomBytes(32).map((byte) => TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length]).join('');

/**
 * Marks the invoice as sent, making the order's link code if an older order has none, and emails the customer when
 * the baker asks (P5-T04). An email problem never undoes the invoice; the reply says what happened.
 */
export function sendInvoice(payload: unknown, env: ShopEnv): OrderStatusData {
  const input = parsePayload(ordersSendInvoicePayload, payload);
  return env.withLock((): OrderStatusData => {
    const order = findOrder(env, input.orderId);
    if (order.status === 'Canceled') throw new ShopError('BAD_REQUEST', 'This order is canceled. Change its status first.');
    if (order.total === null || order.total <= 0) throw new ShopError('BAD_REQUEST', 'Set a total above $0 before sending the invoice.');
    const paid = paidSoFar(env, order.order_id);
    const status = statusAfterInvoice(order.status, { total: order.total, deposit: order.deposit_required, paid });
    const token = order.invoice_token || newInvoiceToken(env);
    writeOrder(env, order, status, { invoice_token: token, invoice_sent_at: env.now().toISOString() });
    logLine(env, 'info', 'orders.sendInvoice', `Marked the invoice for order ${order.order_number} as sent.`);
    if (!input.email) return { status, email: 'off' };
    const look = orderEmailLook(env, readSettings(env), order);
    const content = invoiceEmail(look, {
      customerName: order.customer_name,
      orderNumber: order.order_number,
      total: order.total,
      amountDue: amountDueNow({ total: order.total, deposit: order.deposit_required, paid }),
      dueDate: order.due_date,
      paymentDueDate: order.payment_due_date,
      paymentOverdue: paymentOverdue(order.payment_due_date, shopToday(env, readSettings(env))),
      link: orderLink(input.siteUrl, token),
    });
    return { status, email: emailCustomer(env, order.customer_email, look, content, `the invoice for order ${order.order_number}`) };
  });
}

/**
 * The customer tapped "I sent payment" but it never arrived (OR-03): clear the flag so their invoice asks for payment
 * again, and email them if the baker asked.
 */
export function paymentNotReceived(payload: unknown, env: ShopEnv): OrderStatusData {
  const input = parsePayload(ordersPaymentNotReceivedPayload, payload);
  return env.withLock((): OrderStatusData => {
    const order = findOrder(env, input.orderId);
    if (order.customer_marked_paid_at === '') throw new ShopError('BAD_REQUEST', 'The customer hasn’t said they sent payment.');
    const paid = paidSoFar(env, order.order_id);
    const status = paymentStatus(order.status, order.total, paid);
    const token = order.invoice_token || (input.email ? newInvoiceToken(env) : '');
    writeOrder(env, order, status, { customer_marked_paid_at: '', ...(token ? { invoice_token: token } : {}) });
    logLine(env, 'info', 'orders.paymentNotReceived', `Marked the payment for order ${order.order_number} as not received.`);
    if (!input.email) return { status, email: 'off' };
    const look = orderEmailLook(env, readSettings(env), order);
    const amountDue = order.total === null ? null : amountDueNow({ total: order.total, deposit: order.deposit_required, paid });
    const content = paymentNotReceivedEmail(look, {
      customerName: order.customer_name,
      orderNumber: order.order_number,
      amountDue,
      paymentDueDate: order.payment_due_date,
      paymentOverdue: paymentOverdue(order.payment_due_date, shopToday(env, readSettings(env))),
      link: orderLink(input.siteUrl, token),
    });
    const email = emailCustomer(env, order.customer_email, look, content, `a payment-not-received note for order ${order.order_number}`);
    return { status, email };
  });
}
