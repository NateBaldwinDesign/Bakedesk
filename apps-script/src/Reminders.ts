/**
 * Customer reminders (plan Section 10.4, P6-T02). A daily trigger emails balance and pickup reminders; orders with
 * no email are marked "Needs reminder" so the baker can text instead. Reminders never use the last emails of the
 * day: those stay for invoices and owner alerts.
 */
import { completesToday } from '../../src/logic/autoComplete';
import { boolCell } from '../../src/logic/sheetCells';
import { ordersMarkRemindedPayload, type OrdersMarkRemindedData } from '../../src/logic/orderContracts';
import { pickupReadyDue, remindersDue, thankYouDue, type ReminderKind, type ReminderSwitches } from '../../src/logic/reminders';
import { balanceDue } from '../../src/logic/totals';
import { paymentStatus } from '../../src/logic/payments';
import { alertOwner } from './Alerts';
import type { Drop } from '../../src/logic/dropContracts';
import type { ShopEnv } from './Env';
import { handOverGoods, isDelivery, needsHandOver, pickupPlaceFor, pickupTimesFor } from './OrderPlace';
import { readDrops } from './Drops';
import { dropOrderEmail, emailCustomer, emailLook, hasEmailAddress, orderLink, reminderEmail, reviewLink, thankYouEmail, thankYouWords, type EmailLook } from './Notify';
import { hasTipLinks, refreshInvoiceCopy } from './Invoice';
import { findOrder, itemsByOrder, overdueOrder, verifiedOrders, type OrderRow } from './Orders';
import { paidSoFar, writeOrder } from './Payments';
import { shopToday } from './Schedule';
import { readSettings } from './Settings';
import { addSelfAddedColumns, logLine, parsePayload, updateRow, type RowValues } from './Table';

/** Owner's choice: the last 10 emails of the day stay for invoices and owner alerts (D-067). */
export const EMAIL_RESERVE = 10;

const switchOn = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? true;
const hasEmail = (row: OrderRow) => hasEmailAddress(row.customer_email);

export const reminderSwitches = (settings: Record<string, string>): ReminderSwitches => ({
  balance: switchOn(settings.reminder_balance_on),
  pickup: switchOn(settings.reminder_pickup_on),
});

/** What the order needs today, by the shared rule. */
function dueFor(env: ShopEnv, row: OrderRow, settings: Record<string, string>): ReminderKind[] {
  // Test orders never get reminders (TEST-01).
  if (row.is_test) return [];
  return remindersDue(
    {
      status: row.status,
      dueDate: row.due_date,
      balanceDue: balanceDue(row.total, row.amount_paid ?? 0),
      invoiceSent: row.invoice_sent_at !== '',
      balanceRemindedAt: row.balance_reminded_at,
      pickupRemindedAt: row.pickup_reminded_at,
      paymentDueDate: row.payment_due_date,
      paymentRemindedAt: row.payment_reminded_at,
    },
    shopToday(env, settings),
    env.now(),
    reminderSwitches(settings),
  );
}

/** Reminders the baker should text, because the order has no email. Empty when the script will email them. */
export const textReminders = (env: ShopEnv, row: OrderRow, settings: Record<string, string>): ReminderKind[] =>
  hasEmail(row) ? [] : dueFor(env, row, settings);

const stamps = (kinds: readonly ReminderKind[], now: string): RowValues<'Orders'> => ({
  ...(kinds.includes('balance') ? { payment_reminded_at: now } : {}),
  ...(kinds.includes('pickup') ? { pickup_reminded_at: now } : {}),
});

export interface ReminderRun {
  sent: number;
  waiting: number;
}

/** Only verified, fully paid past orders become Complete. Returns how many changed. */
export function runAutoComplete(env: ShopEnv): number {
  const changed: string[] = [];
  env.withLock(() => {
    const today = shopToday(env, readSettings(env));
    const numbers: string[] = [];
    for (const row of verifiedOrders(env).rows) {
      if (row.is_test) continue;
      if (!completesToday({ status: row.status, dueDate: row.due_date, total: row.total, amountPaid: row.amount_paid ?? 0 }, today)) continue;
      writeOrder(env, row, 'Complete');
      numbers.push(row.order_number);
      changed.push(row.order_id);
    }
    if (numbers.length > 0) {
      const what = numbers.length === 1 ? '1 past order' : `${numbers.length} past orders`;
      logLine(env, 'info', 'dailyReminders', `Marked ${what} complete: ${numbers.join(', ')}.`);
    }
  });
  // The order page stops showing the pickup address once the order is complete (DELIVERY-01).
  for (const orderId of changed) refreshInvoiceCopy(env, orderId);
  return changed.length;
}

/** Each drop by its ID, for its pickup times (DROP-PICKUP-01). A Sheet without the Drops tab has none. */
const dropsById = (env: ShopEnv): Map<string, Drop> =>
  env.tabs.headers('Drops') === null ? new Map() : new Map(readDrops(env, 'dailyReminders').map((drop) => [drop.dropId, drop]));

/** The "ready for pickup" email on pickup day, once for each fully paid drop order (DROP-PICKUP-01). Call inside the lock. */
function sendPickupReady(env: ShopEnv, look: EmailLook, settings: Record<string, string>, drops: ReadonlyMap<string, Drop>): ReminderRun {
  const run: ReminderRun = { sent: 0, waiting: 0 };
  const site = (settings.site_url ?? '').trim();
  const today = shopToday(env, settings);
  const switches = reminderSwitches(settings);
  const items = itemsByOrder(env);
  const handOver = handOverGoods(env, 'dailyReminders');
  for (const row of verifiedOrders(env).rows) {
    if (row.is_test || !hasEmail(row)) continue;
    const facts = { status: row.status, dueDate: row.due_date, balanceDue: balanceDue(row.total, row.amount_paid ?? 0), dropId: row.drop_id, readySentAt: row.pickup_ready_sent_at };
    if (!pickupReadyDue(facts, today, switches)) continue;
    if (env.mail.remainingQuota() <= EMAIL_RESERVE) {
      run.waiting += 1;
      continue;
    }
    const content = dropOrderEmail(look, 'ready', {
      customerName: row.customer_name,
      orderNumber: row.order_number,
      dueDate: today,
      today,
      delivery: isDelivery(row),
      ...pickupTimesFor(row, drops.get(row.drop_id)),
      pickupPlace: pickupPlaceFor(settings, row, row.status, drops.get(row.drop_id)),
      handOver: needsHandOver(row, items, handOver),
      message: '',
      link: site && row.invoice_token ? orderLink(site, row.invoice_token) : '',
    });
    // Before the email goes out, so a Sheet that can't take the note never emails twice.
    addSelfAddedColumns(env, 'Orders');
    if (emailCustomer(env, row.customer_email, look, content, `the ready-for-pickup note for order ${row.order_number}`) !== 'sent') continue;
    updateRow(env, 'Orders', 'order_id', row.order_id, { pickup_ready_sent_at: env.now().toISOString() });
    run.sent += 1;
  }
  return run;
}

/**
 * The thank-you after a completed order, once each (DELIVERY-01). One that doesn't fit today's emails goes tomorrow, so
 * the baker isn't alerted. Call inside the lock.
 */
function sendThankYous(env: ShopEnv, look: EmailLook, settings: Record<string, string>): number {
  if (boolCell.safeParse(settings.thank_you_on ?? '').data !== true) return 0;
  const today = shopToday(env, settings);
  const site = (settings.site_url ?? '').trim();
  const reviewsOn = switchOn(settings.reviews_on);
  const items = itemsByOrder(env);
  let sent = 0;
  for (const row of verifiedOrders(env).rows) {
    if (row.is_test || !hasEmail(row)) continue;
    if (!thankYouDue({ status: row.status, dueDate: row.due_date, sentAt: row.thank_you_sent_at }, today, true)) continue;
    if (env.mail.remainingQuota() <= EMAIL_RESERVE) break;
    const content = thankYouEmail(look, thankYouWords(settings), {
      customerName: row.customer_name,
      items: (items.get(row.order_id) ?? []).filter((item) => !(item.addon_for ?? 0)).map((item) => item.good_name),
      reviewLink: site && reviewsOn ? reviewLink(site) : '',
      tipLink: site && row.invoice_token && hasTipLinks(settings) ? orderLink(site, row.invoice_token) : '',
    });
    addSelfAddedColumns(env, 'Orders');
    if (emailCustomer(env, row.customer_email, look, content, `the thank-you for order ${row.order_number}`) !== 'sent') continue;
    updateRow(env, 'Orders', 'order_id', row.order_id, { thank_you_sent_at: env.now().toISOString() });
    sent += 1;
  }
  return sent;
}

/** Run by the daily trigger at 8 am: emails every reminder due today and today's "ready for pickup" notes, once. */
export function runReminders(env: ShopEnv): ReminderRun {
  const look = emailLook(env, readSettings(env));
  let readyWaiting = 0;
  const result = env.withLock((): ReminderRun => {
    const settings = readSettings(env);
    const drops = dropsById(env);
    // Pickup is today, so these go first when few emails are left.
    const run = sendPickupReady(env, look, settings, drops);
    readyWaiting = run.waiting;
    const items = itemsByOrder(env);
    const handOver = handOverGoods(env, 'dailyReminders');
    const site = (settings.site_url ?? '').trim();
    for (const row of verifiedOrders(env).rows) {
      if (!hasEmail(row)) continue;
      const kinds = dueFor(env, row, settings);
      if (kinds.length === 0) continue;
      if (env.mail.remainingQuota() <= EMAIL_RESERVE) {
        run.waiting += 1;
        continue;
      }
      const balance = balanceDue(row.total, row.amount_paid ?? 0);
      const content = reminderEmail(look, {
        customerName: row.customer_name,
        orderNumber: row.order_number,
        dueDate: row.due_date ?? '',
        paymentDueDate: row.payment_due_date,
        delivery: isDelivery(row),
        ...pickupTimesFor(row, drops.get(row.drop_id)),
        ...(kinds.includes('pickup')
          ? { pickupPlace: pickupPlaceFor(settings, row, row.status, drops.get(row.drop_id)), handOver: needsHandOver(row, items, handOver) }
          : {}),
        pickup: kinds.includes('pickup'),
        balance: kinds.includes('balance') ? balance : null,
        link: site && row.invoice_token ? orderLink(site, row.invoice_token) : '',
      });
      if (emailCustomer(env, row.customer_email, look, content, `a reminder for order ${row.order_number}`) !== 'sent') continue;
      updateRow(env, 'Orders', 'order_id', row.order_id, stamps(kinds, env.now().toISOString()));
      run.sent += 1;
    }
    // Last, so a thank-you never takes the place of an email a customer needs.
    run.sent += sendThankYous(env, look, settings);
    return run;
  });
  if (result.waiting > 0) alertOwner(env, { kind: 'remindersWaiting', count: result.waiting, pickupToday: readyWaiting });
  alertOverduePayments(env);
  return result;
}

/** Separate from customer reminders: once successfully emailed, the persistent admin warning remains. */
export function alertOverduePayments(env: ShopEnv): void {
  const look = emailLook(env, readSettings(env));
  env.withLock(() => {
    const today = shopToday(env, readSettings(env));
    for (const row of verifiedOrders(env).rows) {
      if (!overdueOrder(row, today) || row.payment_overdue_alerted_at !== '') continue;
      const result = alertOwner(env, {
        kind: 'paymentOverdue', orderId: row.order_id, orderNumber: row.order_number,
        customerName: row.customer_name, deadline: row.payment_due_date ?? '',
      }, look);
      if (result.email === 'sent') updateRow(env, 'Orders', 'order_id', row.order_id, { payment_overdue_alerted_at: env.now().toISOString() });
    }
  });
}

/** orders.markReminded: the baker texted this order's reminders, so it stops showing "Needs reminder". */
export function markReminded(payload: unknown, env: ShopEnv): OrdersMarkRemindedData {
  const { orderId } = parsePayload(ordersMarkRemindedPayload, payload);
  return env.withLock(() => {
    const settings = readSettings(env);
    const found = findOrder(env, orderId);
    const paid = paidSoFar(env, orderId);
    const row = { ...found, amount_paid: paid, status: paymentStatus(found.status, found.total, paid) };
    const kinds = dueFor(env, row, settings);
    if (kinds.length > 0) updateRow(env, 'Orders', 'order_id', row.order_id, stamps(kinds, env.now().toISOString()));
    return { needsReminder: [] };
  });
}
