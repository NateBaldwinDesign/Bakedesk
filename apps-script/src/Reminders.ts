/**
 * Customer reminders (plan Section 10.4, P6-T02). A daily trigger emails balance and pickup reminders; orders with
 * no email are marked "Needs reminder" so the baker can text instead. Reminders never use the last emails of the
 * day: those stay for invoices and owner alerts.
 */
import { completesToday } from '../../src/logic/autoComplete';
import { boolCell } from '../../src/logic/sheetCells';
import { ordersMarkRemindedPayload, type OrdersMarkRemindedData } from '../../src/logic/orderContracts';
import { pickupReadyDue, remindersDue, type ReminderKind, type ReminderSwitches } from '../../src/logic/reminders';
import { balanceDue } from '../../src/logic/totals';
import { paymentStatus } from '../../src/logic/payments';
import { alertOwner } from './Alerts';
import type { Drop } from '../../src/logic/dropContracts';
import type { ShopEnv } from './Env';
import { isDelivery, pickupTimesFor } from './DropEmails';
import { readDrops } from './Drops';
import { dropOrderEmail, emailCustomer, emailLook, hasEmailAddress, orderLink, reminderEmail, type EmailLook } from './Notify';
import { findOrder, overdueOrder, verifiedOrders, type OrderRow } from './Orders';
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
  return env.withLock((): number => {
    const today = shopToday(env, readSettings(env));
    const numbers: string[] = [];
    for (const row of verifiedOrders(env).rows) {
      if (row.is_test) continue;
      if (!completesToday({ status: row.status, dueDate: row.due_date, total: row.total, amountPaid: row.amount_paid ?? 0 }, today)) continue;
      writeOrder(env, row, 'Complete');
      numbers.push(row.order_number);
    }
    if (numbers.length > 0) {
      const what = numbers.length === 1 ? '1 past order' : `${numbers.length} past orders`;
      logLine(env, 'info', 'dailyReminders', `Marked ${what} complete: ${numbers.join(', ')}.`);
    }
    return numbers.length;
  });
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
        pickup: kinds.includes('pickup'),
        balance: kinds.includes('balance') ? balance : null,
        link: site && row.invoice_token ? orderLink(site, row.invoice_token) : '',
      });
      if (emailCustomer(env, row.customer_email, look, content, `a reminder for order ${row.order_number}`) !== 'sent') continue;
      updateRow(env, 'Orders', 'order_id', row.order_id, stamps(kinds, env.now().toISOString()));
      run.sent += 1;
    }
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
