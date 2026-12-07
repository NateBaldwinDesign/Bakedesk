/**
 * Customer reminders (plan Section 10.4, P6-T02). A daily trigger emails balance and pickup reminders; orders with
 * no email are marked "Needs reminder" so the baker can text instead. Reminders never use the last emails of the
 * day: those stay for invoices and owner alerts.
 */
import { z } from 'zod';
import { completesToday } from '../../src/logic/autoComplete';
import { boolCell } from '../../src/logic/sheetCells';
import { ordersMarkRemindedPayload, type OrdersMarkRemindedData } from '../../src/logic/orderContracts';
import { remindersDue, type ReminderKind, type ReminderSwitches } from '../../src/logic/reminders';
import { balanceDue } from '../../src/logic/totals';
import { alertOwner } from './Alerts';
import type { ShopEnv } from './Env';
import { emailCustomer, emailLook, orderLink, reminderEmail } from './Notify';
import { findOrder, orderRow, type OrderRow } from './Orders';
import { writeOrder } from './Payments';
import { shopToday } from './Schedule';
import { readSettings } from './Settings';
import { logLine, parsePayload, updateRow, type RowValues } from './Table';

/** Owner's choice: the last 10 emails of the day stay for invoices and owner alerts (D-067). */
export const EMAIL_RESERVE = 10;

const switchOn = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? true;
const hasEmail = (row: OrderRow) => z.string().trim().email().safeParse(row.customer_email).success;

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
  ...(kinds.includes('balance') ? { balance_reminded_at: now } : {}),
  ...(kinds.includes('pickup') ? { pickup_reminded_at: now } : {}),
});

export interface ReminderRun {
  sent: number;
  waiting: number;
}

/** BK-01: Paid and Confirmed orders whose date has passed become Complete. Returns how many changed. */
export function runAutoComplete(env: ShopEnv): number {
  return env.withLock((): number => {
    const today = shopToday(env, readSettings(env));
    const numbers: string[] = [];
    for (const raw of env.tabs.readRows('Orders')) {
      const parsed = orderRow.safeParse(raw);
      if (!parsed.success) continue;
      const row = parsed.data;
      if (row.is_test) continue;
      if (!completesToday({ status: row.status, dueDate: row.due_date }, today)) continue;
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

/** Run by the daily trigger at 8 am: emails every reminder due today, once. */
export function runReminders(env: ShopEnv): ReminderRun {
  const result = env.withLock((): ReminderRun => {
    const run: ReminderRun = { sent: 0, waiting: 0 };
    const settings = readSettings(env);
    const look = emailLook(env, settings);
    const site = (settings.site_url ?? '').trim();
    for (const raw of env.tabs.readRows('Orders')) {
      const parsed = orderRow.safeParse(raw);
      if (!parsed.success || !hasEmail(parsed.data)) continue;
      const row = parsed.data;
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
        delivery: row.fulfillment.toLowerCase() === 'delivery',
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
  if (result.waiting > 0) alertOwner(env, { kind: 'remindersWaiting', count: result.waiting });
  return result;
}

/** orders.markReminded: the baker texted this order's reminders, so it stops showing "Needs reminder". */
export function markReminded(payload: unknown, env: ShopEnv): OrdersMarkRemindedData {
  const { orderId } = parsePayload(ordersMarkRemindedPayload, payload);
  return env.withLock(() => {
    const settings = readSettings(env);
    const row = findOrder(env, orderId);
    const kinds = dueFor(env, row, settings);
    if (kinds.length > 0) updateRow(env, 'Orders', 'order_id', row.order_id, stamps(kinds, env.now().toISOString()));
    return { needsReminder: [] };
  });
}
