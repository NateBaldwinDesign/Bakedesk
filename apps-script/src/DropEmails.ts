/**
 * Emailing a drop's customers by hand (DROP-PICKUP-01, D-265): who can be emailed, and the send itself. Only verified
 * paid orders in the drop get an email. The baker's typed message goes out only here, never in an automatic email.
 */
import { addDays } from '../../src/logic/availability';
import type { Drop } from '../../src/logic/dropContracts';
import {
  dropsEmailCustomersDataSchema,
  dropsEmailCustomersPayload,
  dropsRecipientsPayload,
  type DropsEmailCustomersData,
  type DropsRecipientsData,
} from '../../src/logic/dropEmailContracts';
import { dropOrderEmail, orderLink, type DropEmailKind } from '../../src/logic/email';
import type { EmailResult } from '../../src/logic/orderContracts';
import { readDrops } from './Drops';
import { ShopError, type ShopEnv } from './Env';
import { emailCustomer, hasEmailAddress, orderEmailLook } from './Notify';
import { handOverGoods, isDelivery, needsHandOver, pickupPlaceFor, pickupTimesFor } from './OrderPlace';
import { itemsByOrder, verifiedOrders, type OrderRow } from './Orders';
import { shopToday } from './Schedule';
import { readSettings } from './Settings';
import { addSelfAddedColumns, logLine, parsePayload, updateRow, type RowValues } from './Table';

/** How long a send is remembered, so a repeated request replies with the first result instead of emailing again. */
const REMEMBER_SECONDS = 6 * 60 * 60;
const SENDING = 'sending';

function findDrop(env: ShopEnv, action: string, dropId: string): Drop {
  const drop = readDrops(env, action).find((listed) => listed.dropId === dropId);
  if (!drop) throw new ShopError('BAD_REQUEST', 'That drop isn’t in your Sheet anymore.');
  return drop;
}

/** Paid orders waiting for pickup. A test drop also lists its test orders, so the baker can try the emails. */
const paidOrders = (env: ShopEnv, drop: Drop): OrderRow[] =>
  verifiedOrders(env).rows.filter((row) => row.drop_id === drop.dropId && row.status === 'Paid' && (!row.is_test || drop.test === true));

/** drops.recipients: the drop's paid orders, by customer name. */
export function listDropRecipients(payload: unknown, env: ShopEnv): DropsRecipientsData {
  const { dropId } = parsePayload(dropsRecipientsPayload, payload);
  const drop = findDrop(env, 'drops.recipients', dropId);
  return {
    recipients: paidOrders(env, drop)
      .map((row) => ({
        orderId: row.order_id,
        orderNumber: row.order_number,
        customerName: row.customer_name,
        hasEmail: hasEmailAddress(row.customer_email),
        dueDate: row.due_date ?? drop.pickupDate,
        dueTime: row.due_time,
        delivery: isDelivery(row),
        reminderSentAt: row.pickup_reminded_at,
        readySentAt: row.pickup_ready_sent_at,
      }))
      .sort((a, b) => a.customerName.localeCompare(b.customerName)),
    today: shopToday(env, readSettings(env)),
  };
}

/** What to note on the order. A reminder sent days ahead doesn't replace the automatic one the day before. */
function stampFor(kind: DropEmailKind, dueDate: string, today: string, now: string): RowValues<'Orders'> | null {
  switch (kind) {
    case 'reminder':
      return dueDate <= addDays(today, 1) ? { pickup_reminded_at: now } : null;
    case 'ready':
      return { pickup_ready_sent_at: now };
    case 'message':
      return null;
  }
}

const emailsWord = (count: number) => (count === 1 ? '1 email' : `${count} emails`);

/**
 * drops.emailCustomers. Everything is checked before the first email goes out, and nothing sends when Gmail can't send
 * them all. Emails go out after the lock is let go, so customers can still check out while a long list sends.
 */
export function emailDropCustomers(payload: unknown, env: ShopEnv): DropsEmailCustomersData {
  const input = parsePayload(dropsEmailCustomersPayload, payload);
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const key = `dropEmails_${input.requestId}`;

  const start = env.withLock((): { done: DropsEmailCustomersData } | { drop: Drop; rows: OrderRow[] } => {
    const earlier = env.cache.get(key);
    if (earlier === SENDING) throw new ShopError('CONFLICT', 'These emails are already being sent. Check your Gmail Sent folder before sending again.');
    if (earlier !== null) return { done: dropsEmailCustomersDataSchema.parse(JSON.parse(earlier)) };
    const drop = findDrop(env, 'drops.emailCustomers', input.dropId);
    const byId = new Map(paidOrders(env, drop).map((row) => [row.order_id, row]));
    const rows = input.orderIds.flatMap((id) => {
      const row = byId.get(id);
      return row && hasEmailAddress(row.customer_email) ? [row] : [];
    });
    if (rows.length !== input.orderIds.length) {
      throw new ShopError('CONFLICT', 'Some of these orders changed, so nothing was sent. Close this and open Email customers again.');
    }
    const left = env.mail.remainingQuota();
    if (left < rows.length) {
      throw new ShopError('CONFLICT', `This needs ${emailsWord(rows.length)}, but Gmail has ${left} left today. Nothing was sent. Choose fewer people, or try again tomorrow.`);
    }
    env.cache.put(key, SENDING, REMEMBER_SECONDS);
    return { drop, rows };
  });
  if ('done' in start) return start.done;

  const { drop, rows } = start;
  const items = itemsByOrder(env);
  const handOver = handOverGoods(env, 'drops.emailCustomers');
  const sent: { orderId: string; dueDate: string }[] = [];
  const results = rows.map((row): { orderId: string; email: EmailResult } => {
    const dueDate = row.due_date ?? drop.pickupDate;
    const look = orderEmailLook(env, settings, row);
    const content = dropOrderEmail(look, input.kind, {
      customerName: row.customer_name,
      orderNumber: row.order_number,
      dueDate,
      today,
      delivery: isDelivery(row),
      ...pickupTimesFor(row, drop),
      pickupPlace: pickupPlaceFor(settings, row, row.status, drop),
      handOver: needsHandOver(row, items, handOver),
      message: input.message,
      link: row.invoice_token ? orderLink(input.siteUrl, row.invoice_token) : '',
    });
    const email = emailCustomer(env, row.customer_email, look, content, `a drop update for order ${row.order_number}`);
    if (email === 'sent') sent.push({ orderId: row.order_id, dueDate });
    return { orderId: row.order_id, email };
  });
  const data: DropsEmailCustomersData = { results };
  env.cache.put(key, JSON.stringify(data), REMEMBER_SECONDS);

  try {
    env.withLock(() => {
      if (input.kind === 'ready') addSelfAddedColumns(env, 'Orders');
      const now = env.now().toISOString();
      for (const { orderId, dueDate } of sent) {
        const stamp = stampFor(input.kind, dueDate, today, now);
        if (stamp) updateRow(env, 'Orders', 'order_id', orderId, stamp);
      }
    });
  } catch (error) {
    // The emails are out, so the baker still gets the real result.
    env.logError(`Emails sent, but couldn’t note it on the orders: ${error instanceof Error ? error.message : String(error)}`);
  }
  logLine(env, 'info', 'drops.emailCustomers', `Emailed ${sent.length} of ${rows.length} customers of “${drop.name}”.`);
  return data;
}
