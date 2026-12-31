/**
 * Owner alerts (plan Section 10.3, P6-T01): an email to the owner's Gmail for a new request, the first time a customer
 * opens their invoice, and when a customer says they sent payment. Email is the only channel: Telegram phone alerts
 * were removed (D-113). Alerts never stop the customer's action: every problem is logged instead.
 */
import { alertsSavePayload, type AlertsTestData } from '../../src/logic/alertContracts';
import type { PaymentMethod } from '../../src/logic/orderContracts';
import { paymentMethodLabel } from '../../src/logic/orderContracts';
import { boolCell } from '../../src/logic/sheetCells';
import type { SettingsData } from '../../src/logic/contracts';
import type { SoldOut } from '../../src/logic/soldOut';
import { adminPaths, siteLink } from '../../src/logic/siteLinks';
import type { ShopEnv } from './Env';
import { build, emailLook, longDay, money, type EmailLook, type Layout } from './Notify';
import { getSettings, putSettings, readSettings } from './Settings';
import { logLine, parsePayload } from './Table';

export type OwnerAlert =
  | {
      kind: 'request';
      orderId: string;
      orderNumber: string;
      customerName: string;
      dueDate: string;
      items: readonly { qty: number; text: string }[];
      total: number | null;
      /** Set for a request from a drop (BK-02). */
      dropName?: string;
      /** A test order from the test link (TEST-01). */
      test?: boolean;
    }
  | { kind: 'viewed'; orderId: string; orderNumber: string; customerName: string }
  | { kind: 'paymentSent'; orderId: string; orderNumber: string; customerName: string; method: PaymentMethod; note: string }
  | { kind: 'paymentOverdue'; orderId: string; orderNumber: string; customerName: string; deadline: string }
  /** `pickupToday` counts the "ready for pickup" emails among them, which can't wait for tomorrow (DROP-PICKUP-01). */
  | { kind: 'remindersWaiting'; count: number; pickupToday: number }
  | { kind: 'soldOut'; goods: readonly SoldOut[] }
  /** A customer's message to order (BK-03). */
  | { kind: 'message'; customerName: string; goodName: string; message: string }
  /** A customer's review (SF-R10). */
  | { kind: 'review'; customerName: string; stars: number; review: string }
  | { kind: 'test' };

const on = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;

interface Message {
  subject: string;
  layout: Layout;
}

function message(alert: OwnerAlert): Message {
  const footer = 'You get this because alerts are on in BakeDesk, More, Alerts.';
  switch (alert.kind) {
    case 'request': {
      const day = longDay(alert.dueDate);
      const drop = alert.dropName ?? '';
      const kind = drop === '' ? 'order request' : 'drop order';
      const what = alert.test === true ? `test ${kind}` : kind;
      return {
        subject: `New ${what} ${alert.orderNumber} for ${day}`,
        layout: {
          greeting: '',
          intro:
            drop === ''
              ? `${alert.customerName} sent a new order request.`
              : `${alert.customerName} ordered from your drop “${drop}”. Payment instructions are available. Verify the full payment before fulfillment.`,
          rows: [
            ['For', day],
            ...alert.items.map((item): [string, string] => ['Item', item.text]),
            ['Estimate', alert.total === null ? 'You set the price' : money(alert.total)],
          ],
          button: 'View the order',
          link: '',
          footer,
        }
      };
    }
    case 'paymentOverdue':
      return {
        subject: `Action needed: payment overdue for order ${alert.orderNumber}`,
        layout: {
          greeting: '',
          intro: `${alert.customerName}’s order is not verified fully paid. Check your payment account, then record any payment received or cancel the order. Do not fulfill it while payment is outstanding.`,
          rows: [['Payment deadline', longDay(alert.deadline)]], button: 'Check the order', link: '', footer,
        },
      };
    case 'viewed':
      return {
        subject: `${alert.customerName} opened the invoice for order ${alert.orderNumber}`,
        layout: { greeting: '', intro: `${alert.customerName} opened the invoice for order ${alert.orderNumber}.`, rows: [], button: 'View the order', link: '', footer }
      };
    case 'paymentSent': {
      const method = paymentMethodLabel(alert.method);
      return {
        subject: `${alert.customerName} says they sent payment for order ${alert.orderNumber}`,
        layout: {
          greeting: '',
          intro: `${alert.customerName} says they sent payment for order ${alert.orderNumber}. Check it arrived, then record it in BakeDesk.`,
          rows: [['Paid by', method], ...(alert.note === '' ? [] : [['Note', alert.note] as [string, string]])],
          button: 'View the order',
          link: '',
          footer,
        }
      };
    }
    case 'remindersWaiting': {
      const reminders = alert.count === 1 ? '1 customer reminder is' : `${alert.count} customer reminders are`;
      return {
        subject: `${reminders} waiting`,
        layout: {
          greeting: '',
          intro: `Gmail’s daily email limit is almost used up, so BakeDesk kept the last few emails for invoices and alerts. ${reminders} waiting. BakeDesk tries again tomorrow morning, or you can text those customers yourself.${
            alert.pickupToday > 0 ? ` For pickups today (${alert.pickupToday}), don’t wait: open the drop and choose Email customers.` : ''
          }`,
          rows: [],
          button: 'Open Orders',
          link: '',
          footer,
        }
      };
    }
    case 'soldOut': {
      const names = alert.goods.map((good) => (good.date === null ? good.name : `${good.name} for ${longDay(good.date)}`)).join(', ');
      const hint = 'Add more in Goods if you can make more.';
      return {
        subject: `${names} sold out`,
        layout: {
          greeting: '',
          intro: `A customer’s order took the last of ${names}. The storefront now shows it as sold out. ${hint}`,
          rows: [],
          button: 'Open Goods',
          link: '',
          footer,
        }
      };
    }
    case 'message': {
      const about = alert.goodName === '' ? '' : ` about ${alert.goodName}`;
      return {
        subject: `New message${about} from ${alert.customerName}`,
        layout: {
          greeting: '',
          intro: `${alert.customerName} sent you a message${about}. Reply to them by email or text.`,
          rows: [['Message', alert.message]],
          button: 'Open Messages',
          link: '',
          footer,
        }
      };
    }
    case 'review':
      return {
        subject: `${alert.customerName} left you a review`,
        layout: {
          greeting: '',
          intro: `${alert.customerName} left you a review. It shows on your storefront only if you pick it in Reviews.`,
          rows: [
            ['Stars', `${alert.stars} of 5`],
            ['Review', alert.review],
          ],
          button: 'Open Reviews',
          link: '',
          footer,
        },
      };
    case 'test':
      return {
        subject: 'Test alert from BakeDesk',
        layout: { greeting: '', intro: 'Alerts are working. You’ll get one like this for new requests and payments.', rows: [], button: 'Open BakeDesk', link: '', footer }
      };
  }
}

function linkFor(settings: Record<string, string>, alert: OwnerAlert): string {
  const site = (settings.site_url ?? '').trim();
  if (site === '') return '';
  switch (alert.kind) {
    case 'test':
      return siteLink(site, '/admin/more/alerts');
    case 'remindersWaiting':
      return siteLink(site, '/admin/orders');
    case 'soldOut':
      return siteLink(site, '/admin/goods');
    case 'message':
      return siteLink(site, '/admin/more/messages');
    case 'review':
      return siteLink(site, '/admin/more/reviews');
    case 'request':
    case 'viewed':
    case 'paymentSent':
    case 'paymentOverdue':
      return siteLink(site, adminPaths.order(alert.orderId));
  }
}

const problem = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Call outside the script lock, or supply an email look resolved before taking the lock. Never throws. */
export function alertOwner(env: ShopEnv, alert: OwnerAlert, resolvedLook?: EmailLook): AlertsTestData {
  const result: AlertsTestData = { email: 'off' };
  try {
    const settings = readSettings(env);
    // The sold-out switch defaults to on: only a saved FALSE turns it off.
    if (alert.kind === 'soldOut' && (boolCell.safeParse(settings.notify_sold_out_on ?? '').data ?? true) === false) return result;
    const content = message(alert);
    const link = linkFor(settings, alert);
    if (on(settings.notify_email_on)) {
      try {
        if (env.mail.remainingQuota() < 1) {
          result.email = 'limit';
          logLine(env, 'warn', 'alerts', `Didn’t email you about “${content.subject}”: Gmail’s daily email limit is reached.`);
        } else {
          const look = resolvedLook ?? emailLook(env, settings);
          env.mail.send({ to: env.ownerEmail(), ...build(look, content.subject, { ...content.layout, link }), name: 'BakeDesk', replyTo: '' });
          result.email = 'sent';
        }
      } catch (error) {
        result.email = 'failed';
        env.logError(`Couldn’t email you about “${content.subject}”: ${problem(error)}`);
      }
    }
  } catch (error) {
    env.logError(`Couldn’t send an alert: ${problem(error)}`);
  }
  return result;
}

/** alerts.save: the owner's alert choices and the site address the links use. */
export function saveAlerts(payload: unknown, env: ShopEnv): SettingsData {
  const input = parsePayload(alertsSavePayload, payload);
  env.withLock(() => {
    const values: Record<string, string> = {
      notify_email_on: input.emailOn ? 'TRUE' : 'FALSE',
      site_url: input.siteUrl,
      ...(input.reminderBalance === undefined ? {} : { reminder_balance_on: input.reminderBalance ? 'TRUE' : 'FALSE' }),
      ...(input.reminderPickup === undefined ? {} : { reminder_pickup_on: input.reminderPickup ? 'TRUE' : 'FALSE' }),
      ...(input.soldOut === undefined ? {} : { notify_sold_out_on: input.soldOut ? 'TRUE' : 'FALSE' }),
    };
    putSettings(env, values);
  });
  return getSettings(env);
}

/** alerts.test: one test email when email alerts are on, and what happened. */
export const testAlert = (_payload: unknown, env: ShopEnv): AlertsTestData => alertOwner(env, { kind: 'test' });
