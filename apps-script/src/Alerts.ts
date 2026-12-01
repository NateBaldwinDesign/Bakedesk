/**
 * Owner alerts (plan Section 10.3, P6-T01): an email to the owner's Gmail and a phone alert through ntfy for a new
 * request, the first time a customer opens their invoice, and when a customer says they sent payment. Alerts never
 * stop the customer's action: every problem is logged instead. Phone alerts leave out customer names because
 * ntfy.sh is someone else's server.
 */
import { alertsSavePayload, type AlertsTestData } from '../../src/logic/alertContracts';
import type { PaymentMethod } from '../../src/logic/orderContracts';
import { paymentMethodLabel } from '../../src/logic/orderContracts';
import { boolCell } from '../../src/logic/sheetCells';
import type { SettingsData } from '../../src/logic/contracts';
import type { PushMessage, ShopEnv } from './Env';
import { build, emailLook, longDay, money, type Layout } from './Notify';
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
    }
  | { kind: 'viewed'; orderId: string; orderNumber: string; customerName: string }
  | { kind: 'paymentSent'; orderId: string; orderNumber: string; customerName: string; method: PaymentMethod; note: string }
  | { kind: 'remindersWaiting'; count: number }
  | { kind: 'test' };

const TOPIC_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const TOPIC_LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';

/** A private ntfy topic: anyone who knows it can read the alerts, so it's 120 random bits. */
export function newNtfyTopic(env: ShopEnv): string {
  return `bakedesk-${env
    .randomBytes(24)
    .map((byte) => TOPIC_LETTERS[byte & 31])
    .join('')}`;
}

const on = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;

interface Message {
  subject: string;
  layout: Layout;
  push: Omit<PushMessage, 'topic' | 'click'>;
}

function message(alert: OwnerAlert): Message {
  const footer = 'You get this because alerts are on in BakeDesk, More, Alerts.';
  switch (alert.kind) {
    case 'request': {
      const count = alert.items.reduce((sum, item) => sum + item.qty, 0);
      const day = longDay(alert.dueDate);
      return {
        subject: `New order request ${alert.orderNumber} for ${day}`,
        layout: {
          greeting: '',
          intro: `${alert.customerName} sent a new order request.`,
          rows: [
            ['For', day],
            ...alert.items.map((item): [string, string] => ['Item', item.text]),
            ['Estimate', alert.total === null ? 'You set the price' : money(alert.total)],
          ],
          button: 'Open the order',
          link: '',
          footer,
        },
        push: { title: `New order request ${alert.orderNumber}`, message: `For ${day}. ${count} ${count === 1 ? 'item' : 'items'}.`, priority: 4 },
      };
    }
    case 'viewed':
      return {
        subject: `Order ${alert.orderNumber}: ${alert.customerName} opened the invoice`,
        layout: { greeting: '', intro: `${alert.customerName} opened the invoice for order ${alert.orderNumber}.`, rows: [], button: 'Open the order', link: '', footer },
        push: { title: `Order ${alert.orderNumber}: invoice opened`, message: 'The customer opened their invoice.', priority: 2 },
      };
    case 'paymentSent': {
      const method = paymentMethodLabel(alert.method);
      return {
        subject: `Order ${alert.orderNumber}: ${alert.customerName} says they sent payment`,
        layout: {
          greeting: '',
          intro: `${alert.customerName} says they sent payment for order ${alert.orderNumber}. Check it arrived, then record it in BakeDesk.`,
          rows: [['Paid by', method], ...(alert.note === '' ? [] : [['Note', alert.note] as [string, string]])],
          button: 'Open the order',
          link: '',
          footer,
        },
        push: { title: `Order ${alert.orderNumber}: payment sent`, message: `The customer says they paid by ${method}. Check it arrived.`, priority: 4 },
      };
    }
    case 'remindersWaiting': {
      const reminders = alert.count === 1 ? '1 customer reminder is' : `${alert.count} customer reminders are`;
      return {
        subject: `${reminders} waiting`,
        layout: {
          greeting: '',
          intro: `Gmail’s daily email limit is almost used up, so BakeDesk kept the last few emails for invoices and alerts. ${reminders} waiting. BakeDesk tries again tomorrow morning, or you can text those customers yourself.`,
          rows: [],
          button: 'Open Orders',
          link: '',
          footer,
        },
        push: { title: `${reminders} waiting`, message: 'Gmail’s daily limit is almost reached. BakeDesk tries again tomorrow.', priority: 3 },
      };
    }
    case 'test':
      return {
        subject: 'Test alert from BakeDesk',
        layout: { greeting: '', intro: 'Alerts are working. You’ll get one like this for new requests and payments.', rows: [], button: 'Open BakeDesk', link: '', footer },
        push: { title: 'Test alert from BakeDesk', message: 'Alerts are working.', priority: 3 },
      };
  }
}

function linkFor(settings: Record<string, string>, alert: OwnerAlert): string {
  const site = (settings.site_url ?? '').trim();
  if (site === '') return '';
  switch (alert.kind) {
    case 'test':
      return `${site}#/admin`;
    case 'remindersWaiting':
      return `${site}#/admin/orders`;
    case 'request':
    case 'viewed':
    case 'paymentSent':
      return `${site}#/admin/orders/${encodeURIComponent(alert.orderId)}`;
  }
}

const problem = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Sends the alert by every channel the owner turned on. Never throws. Call it outside the script lock. */
export function alertOwner(env: ShopEnv, alert: OwnerAlert): AlertsTestData {
  const result: AlertsTestData = { email: 'off', push: 'off' };
  try {
    const settings = readSettings(env);
    const content = message(alert);
    const link = linkFor(settings, alert);
    if (on(settings.notify_email_on)) {
      try {
        if (env.mail.remainingQuota() < 1) {
          result.email = 'limit';
          logLine(env, 'warn', 'alerts', `Didn’t email you about “${content.subject}”: Gmail’s daily email limit is reached.`);
        } else {
          const look = emailLook(env, settings);
          env.mail.send({ to: env.ownerEmail(), ...build(look, content.subject, { ...content.layout, link }), name: 'BakeDesk', replyTo: '' });
          result.email = 'sent';
        }
      } catch (error) {
        result.email = 'failed';
        env.logError(`Couldn’t email you about “${content.subject}”: ${problem(error)}`);
      }
    }
    const topic = (settings.ntfy_topic ?? '').trim();
    if (settings.push_provider === 'ntfy' && TOPIC_PATTERN.test(topic)) {
      try {
        env.push.ntfy({ topic, ...content.push, ...(link ? { click: link } : {}) }, (settings.ntfy_token ?? '').trim());
        result.push = 'sent';
      } catch (error) {
        result.push = 'failed';
        result.pushProblem = problem(error);
        env.logError(`Couldn’t send the phone alert “${content.push.title}”: ${problem(error)}`);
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
      push_provider: input.push,
      site_url: input.siteUrl,
      ...(input.ntfyToken === undefined ? {} : { ntfy_token: input.ntfyToken }),
      ...(input.reminderBalance === undefined ? {} : { reminder_balance_on: input.reminderBalance ? 'TRUE' : 'FALSE' }),
      ...(input.reminderPickup === undefined ? {} : { reminder_pickup_on: input.reminderPickup ? 'TRUE' : 'FALSE' }),
    };
    if (input.push === 'ntfy' && !TOPIC_PATTERN.test((readSettings(env).ntfy_topic ?? '').trim())) values.ntfy_topic = newNtfyTopic(env);
    putSettings(env, values);
  });
  return getSettings(env);
}

/** alerts.test: one alert on every channel that's on, and what happened. */
export const testAlert = (_payload: unknown, env: ShopEnv): AlertsTestData => alertOwner(env, { kind: 'test' });
