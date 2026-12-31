/**
 * The customer's private order page (plan Section 10.2, P5-T03, D-060): `invoice.get`, `invoice.markSent` and
 * `invoice.cancel`. Anyone holding the link can call these, so each one finds the order by its exact 32-character
 * code and returns only that order, the shop's look and its public payment handles and notes. Never the customer's contact
 * details, the baker's notes or anything about other orders.
 */
import { alertOwner } from './Alerts';
import { amountDueNow, customerCanCancel, LINK_METHODS, METHOD_SETTING } from '../../src/logic/invoice';
import { invoiceCancelPayload, invoiceGetPayload, invoiceMarkSentPayload, type InvoiceData } from '../../src/logic/invoiceContracts';
import { paymentMethodLabel } from '../../src/logic/orderContracts';
import { paymentStatus } from '../../src/logic/payments';
import { paymentOverdue } from '../../src/logic/paymentDeadline';
import { DRIVE_FILE_ID, drivePhotoUrl } from '../../src/logic/drive';
import { showingDrop } from '../../src/logic/drops';
import { shopHeader } from '../../src/logic/headerLogo';
import { emailChoices } from '../../src/logic/email';
import { dropTheme, readDrops } from './Drops';
import { dropOf, isDelivery, pickupPlaceFor, pickupTimesFor } from './OrderPlace';
import { shopToday } from './Schedule';
import { ShopError, type ShopEnv } from './Env';
import { adjustmentsJson, itemsByOrder, lenientJson, orderRow, paymentRow, type OrderRow } from './Orders';
import { paidSoFar, writeOrder } from './Payments';
import { changeTotalStock, heldQty } from './Stock';
import { readSettings, shopDisplayName, shopTheme } from './Settings';
import { checkTab, logLine, parsePayload, readTable, updateRow } from './Table';
import { invoiceCopyPath } from '../../src/logic/invoiceCopy';

const NOT_FOUND = 'We couldn’t find that order. Please check the link, or contact the shop.';
/** One "I sent payment" a minute per order, so the Log can't be flooded. */
const MARK_SENT_SECONDS = 60;

/** The order whose link code is exactly `token`. Every miss gets the same reply, so nothing hints at a near match. */
function findByToken(env: ShopEnv, token: string): OrderRow {
  checkTab(env, 'Orders');
  const raw = env.tabs.readRows('Orders').find((row) => (row.invoice_token ?? '').trim() === token);
  const parsed = raw ? orderRow.safeParse(raw) : null;
  if (!parsed?.success) throw new ShopError('NOT_FOUND', NOT_FOUND);
  return parsed.data;
}

const paymentHandles = (settings: Record<string, string>): InvoiceData['paymentMethods'] =>
  LINK_METHODS.flatMap((method) => {
    const handle = (settings[METHOD_SETTING[method]] ?? '').trim();
    return handle === '' ? [] : [{ method, handle }];
  });

/** Whether the order page can offer a tip (DELIVERY-01). */
export const hasTipLinks = (settings: Record<string, string>): boolean => paymentHandles(settings).length > 0;

/** The open drop's own colors, so the order page matches the storefront while a drop is on (DR-02). */
function openDropTheme(env: ShopEnv, settings: Record<string, string>): InvoiceData['dropTheme'] {
  if (env.tabs.headers('Drops') === null) return null;
  const showing = showingDrop(readDrops(env, 'invoice.get'), shopToday(env, settings));
  if (showing?.state !== 'open') return null;
  const theme = dropTheme(env, showing.drop, settings);
  return theme ? { theme, closesOn: showing.drop.closesOn } : null;
}

function invoiceData(env: ShopEnv, order: OrderRow): InvoiceData {
  const settings = readSettings(env);
  const paid = paidSoFar(env, order.order_id);
  const sent = order.invoice_sent_at !== '';
  const open = order.status !== 'Canceled' && order.status !== 'Complete';
  const due = sent && open ? amountDueNow({ total: order.total, deposit: order.deposit_required, paid }) : null;
  const overdue = open && paymentStatus(order.status, order.total, paid) === 'Request' && paymentOverdue(order.payment_due_date, shopToday(env, settings));
  const payNow = due !== null && due > 0 && !overdue;
  const logo = (settings.logo_file_id ?? '').trim();
  const delivery = isDelivery(order);
  const status = paymentStatus(order.status, order.total, paid);
  const drop = dropOf(env, order, 'invoice.get');
  const times = pickupTimesFor(order, drop);
  const pickup = pickupPlaceFor(settings, order, status, drop);
  return {
    shop: {
      name: shopDisplayName(settings),
      logoUrl: DRIVE_FILE_ID.test(logo) ? drivePhotoUrl(logo) : '',
      ...shopHeader(settings),
      headerLogoAlign: emailChoices(settings).headerLogoAlign,
      contactEmail: settings.contact_email ?? '',
      contactPhone: settings.contact_phone ?? '',
    },
    theme: shopTheme(env, settings),
    dropTheme: openDropTheme(env, settings),
    order: {
      orderNumber: order.order_number,
      status,
      customerName: order.customer_name,
      dueDate: order.due_date,
      dueTime: order.due_time,
      pickupFrom: times.pickupFrom ?? '',
      pickupUntil: times.pickupUntil ?? '',
      fulfillment: delivery ? 'delivery' : 'pickup',
      place: delivery ? order.address : (pickup?.address ?? ''),
      ...(pickup?.instructions ? { pickupInstructions: pickup.instructions } : {}),
      lines: (itemsByOrder(env).get(order.order_id) ?? []).map((line) => ({
        goodName: line.good_name,
        variant: line.variant,
        qty: line.qty ?? 0,
        lineTotal: line.line_total ?? (line.unit_price === null ? null : line.unit_price * (line.qty ?? 0)),
        itemNote: line.item_note,
        ...(line.addon_for === null ? {} : { addOnFor: line.addon_for }),
      })),
      subtotal: order.subtotal,
      adjustments: lenientJson(order.adjustments_json, adjustmentsJson, []).map(({ name, kind, amount }) => ({
        name,
        amount: kind === 'discount' ? -Math.abs(amount) : amount,
      })),
      total: order.total,
      depositRequired: order.deposit_required,
      amountPaid: paid,
      balanceDue: order.total === null ? null : order.total - paid,
      paymentDueDate: order.payment_due_date,
      paymentOverdue: overdue,
      invoiceSent: sent,
      customerMarkedPaid: order.customer_marked_paid_at !== '',
      canceledByCustomer: order.status === 'Canceled' && order.canceled_by_customer_at !== '',
    },
    payments: readTable(env, 'Payments', paymentRow)
      .rows.filter((payment) => payment.order_id === order.order_id)
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
      .map(({ date, amount }) => ({ date, amount })),
    amountDue: due,
    paymentMethods: payNow ? paymentHandles(settings) : [],
    paymentNotes: payNow ? (settings.payment_notes ?? '').trim() : '',
    cashNote: payNow ? (settings.cash_note ?? '').trim() : '',
    ...(status === 'Complete' ? { tipMethods: paymentHandles(settings) } : {}),
    // Drop orders are paid for a set bake, so only the baker can cancel them (D-082).
    canCancel: order.drop_id === '' && customerCanCancel(order.status, paid),
  };
}

/** How long the script remembers that a copy is already current, so repeat views skip the Firestore write. */
const COPY_MEMORY_SECONDS = 6 * 60 * 60;
const copyMemoryKey = (env: ShopEnv, token: string) => `invoicecopy:${env.sha256Hex(token)}`;

/**
 * Saves the order page to Firestore (FB-07) so the next visit shows it at once. Skips the write when nothing changed
 * since the last one. Never throws: the copy only makes the page faster, and the script still answers every visit.
 */
export function saveInvoiceCopy(env: ShopEnv, token: string, data: InvoiceData): void {
  try {
    const store = env.firestore();
    if (!store) return;
    const json = JSON.stringify(data);
    const hash = env.sha256Hex(json);
    const key = copyMemoryKey(env, token);
    if (env.cache.get(key) === hash) return;
    store.commit([{ kind: 'set', path: invoiceCopyPath(token), data: { data: json, publishedAt: env.now().toISOString() } }]);
    env.cache.put(key, hash, COPY_MEMORY_SECONDS);
  } catch (error) {
    env.logError(`Saving the order page copy failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Removes the copy of a link that no longer finds an order, so a deleted order's page can't still be read. Never throws. */
function forgetInvoiceCopy(env: ShopEnv, token: string): void {
  try {
    env.firestore()?.commit([{ kind: 'delete', path: invoiceCopyPath(token) }]);
    env.cache.remove(copyMemoryKey(env, token));
  } catch (error) {
    env.logError(`Removing an order page copy failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Removes every order page copy, once, when the pickup address became private (DELIVERY-01): copies saved before then
 * could hold it. Each is made again at the next visit. Orders themselves aren't touched.
 */
export function forgetInvoiceCopies(env: ShopEnv): void {
  if (env.firestore() === null || env.tabs.headers('Orders') === null) return;
  for (const row of env.tabs.readRows('Orders')) {
    const token = (row.invoice_token ?? '').trim();
    if (token !== '') forgetInvoiceCopy(env, token);
  }
}

/**
 * Refreshes the copy after the baker changes an order, so the customer's next visit is fast and right: the pickup
 * address appears once it's paid, and goes away when it's complete, canceled or no longer paid (DELIVERY-01).
 */
export function refreshInvoiceCopy(env: ShopEnv, orderId: string): void {
  const raw = env.tabs.readRows('Orders').find((row) => (row.order_id ?? '').trim() === orderId);
  const token = (raw?.invoice_token ?? '').trim();
  if (token === '' || env.firestore() === null) return;
  try {
    saveInvoiceCopy(env, token, invoiceData(env, findByToken(env, token)));
  } catch (error) {
    env.logError(`Saving the order page copy failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The order's payment details for checkout, right after it is placed (PAY-CHECKOUT-03). Not a customer view: nothing is stamped or alerted. */
export function checkoutInvoice(env: ShopEnv, token: string): InvoiceData {
  const data = invoiceData(env, findByToken(env, token));
  saveInvoiceCopy(env, token, data);
  return data;
}

/** The order for a link, removing that link's copy when there is no such order any more. */
function findOrForget(env: ShopEnv, token: string): OrderRow {
  try {
    return findByToken(env, token);
  } catch (error) {
    if (error instanceof ShopError && error.code === 'NOT_FOUND') forgetInvoiceCopy(env, token);
    throw error;
  }
}

export function getInvoice(payload: unknown, env: ShopEnv): InvoiceData {
  const { token, checkout } = parsePayload(invoiceGetPayload, payload);
  const order = findOrForget(env, token);
  if (checkout !== true && order.invoice_sent_at !== '' && order.invoice_first_viewed_at === '') {
    env.withLock(() => updateRow(env, 'Orders', 'order_id', order.order_id, { invoice_first_viewed_at: env.now().toISOString() }));
    logLine(env, 'info', 'invoice.get', `The customer opened the invoice for order ${order.order_number}.`);
    alertOwner(env, { kind: 'viewed', orderId: order.order_id, orderNumber: order.order_number, customerName: order.customer_name });
  }
  const data = invoiceData(env, order);
  saveInvoiceCopy(env, token, data);
  return data;
}

export function markSent(payload: unknown, env: ShopEnv): InvoiceData {
  const input = parsePayload(invoiceMarkSentPayload, payload);
  const { reply, order } = env.withLock(() => {
    const order = findByToken(env, input.token);
    const data = invoiceData(env, order);
    if (data.amountDue === null || data.amountDue === 0) throw new ShopError('BAD_REQUEST', 'There’s nothing to pay on this order right now.');
    const key = `marksent:${env.sha256Hex(input.token)}`;
    if (env.cache.get(key) !== null) throw new ShopError('RATE_LIMITED', 'Thanks, we already got your note. Please wait a minute before sending another.');
    const now = env.now().toISOString();
    updateRow(env, 'Orders', 'order_id', order.order_id, {
      customer_marked_paid_at: now,
      updated_at: now,
      ...(input.note ? {
        customer_notes: [order.customer_notes, `Payment sent (${paymentMethodLabel(input.method)}, ${now}):\n${input.note}`].filter(Boolean).join('\n\n'),
      } : {}),
    });
    env.cache.put(key, '1', MARK_SENT_SECONDS);
    const note = input.note === '' ? '' : `: “${input.note}”`;
    logLine(env, 'info', 'invoice.markSent', `The customer says they sent payment for order ${order.order_number} by ${paymentMethodLabel(input.method)}${note}.`);
    return { reply: { ...data, order: { ...data.order, customerMarkedPaid: true } }, order };
  });
  alertOwner(env, {
    kind: 'paymentSent',
    orderId: order.order_id,
    orderNumber: order.order_number,
    customerName: order.customer_name,
    method: input.method,
    note: input.note,
  });
  saveInvoiceCopy(env, input.token, reply);
  return reply;
}

export function cancelOrder(payload: unknown, env: ShopEnv): InvoiceData {
  const { token } = parsePayload(invoiceCancelPayload, payload);
  const reply = env.withLock((): InvoiceData => {
    const order = findByToken(env, token);
    if (order.drop_id !== '' || !customerCanCancel(order.status, paidSoFar(env, order.order_id))) {
      throw new ShopError('BAD_REQUEST', 'This order can’t be canceled here anymore. Please contact the shop.');
    }
    writeOrder(env, order, 'Canceled', { canceled_by_customer_at: env.now().toISOString() });
    if (!order.is_test) {
      const held = heldQty(env, order.order_id);
      changeTotalStock(env, new Map([...held].map(([goodId, qty]) => [goodId, -qty])), 'invoice.cancel', order.order_number);
    }
    logLine(env, 'info', 'invoice.cancel', `The customer canceled order ${order.order_number} from their order page.`);
    return invoiceData(env, findByToken(env, token));
  });
  saveInvoiceCopy(env, token, reply);
  return reply;
}
