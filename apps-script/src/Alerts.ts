/**
 * Owner alerts (plan Section 10.3, P6-T01): an email to the owner's Gmail and a phone alert from the owner's own
 * Telegram bot (P6-T03, D-069) for a new request, the first time a customer opens their invoice, and when a customer
 * says they sent payment. Alerts never stop the customer's action: every problem is logged instead. Phone alerts
 * leave out customer names because Telegram is someone else's server.
 */
import { z } from 'zod';
import { alertsSavePayload, type AlertsConnectData, type AlertsTestData } from '../../src/logic/alertContracts';
import type { PaymentMethod } from '../../src/logic/orderContracts';
import { paymentMethodLabel } from '../../src/logic/orderContracts';
import { boolCell } from '../../src/logic/sheetCells';
import type { SettingsData } from '../../src/logic/contracts';
import type { SoldOut } from '../../src/logic/soldOut';
import { ShopError, type PushMessage, type ShopEnv } from './Env';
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
      /** Set for an order from a drop (BK-02): it's already invoiced, not waiting for review. */
      dropName?: string;
    }
  | { kind: 'viewed'; orderId: string; orderNumber: string; customerName: string }
  | { kind: 'paymentSent'; orderId: string; orderNumber: string; customerName: string; method: PaymentMethod; note: string }
  | { kind: 'remindersWaiting'; count: number }
  | { kind: 'soldOut'; goods: readonly SoldOut[] }
  /** A customer's message to order (BK-03). */
  | { kind: 'message'; customerName: string; goodName: string; message: string }
  | { kind: 'test' };

const on = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;

interface Message {
  subject: string;
  layout: Layout;
  push: Omit<PushMessage, 'click'>;
}

function message(alert: OwnerAlert): Message {
  const footer = 'You get this because alerts are on in BakeDesk, More, Alerts.';
  switch (alert.kind) {
    case 'request': {
      const count = alert.items.reduce((sum, item) => sum + item.qty, 0);
      const day = longDay(alert.dueDate);
      const drop = alert.dropName ?? '';
      const what = drop === '' ? 'order request' : 'drop order';
      return {
        subject: `New ${what} ${alert.orderNumber} for ${day}`,
        layout: {
          greeting: '',
          intro:
            drop === ''
              ? `${alert.customerName} sent a new order request.`
              : `${alert.customerName} ordered from your drop “${drop}”. Their invoice is ready for them to pay.`,
          rows: [
            ['For', day],
            ...alert.items.map((item): [string, string] => ['Item', item.text]),
            ['Estimate', alert.total === null ? 'You set the price' : money(alert.total)],
          ],
          button: 'Open the order',
          link: '',
          footer,
        },
        push: { title: `New ${what} ${alert.orderNumber}`, message: `For ${day}. ${count} ${count === 1 ? 'item' : 'items'}.`, priority: 4 },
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
    case 'soldOut': {
      const names = alert.goods.map((good) => (good.date === null ? good.name : `${good.name} for ${longDay(good.date)}`)).join(', ');
      const hint = 'Add more in Goods if you can make more.';
      return {
        subject: `Sold out: ${names}`,
        layout: {
          greeting: '',
          intro: `A customer’s order took the last of ${names}. The storefront now shows it as sold out. ${hint}`,
          rows: [],
          button: 'Open Goods',
          link: '',
          footer,
        },
        push: { title: `Sold out: ${names}`, message: hint, priority: 3 },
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
        },
        push: { title: `New message${about}`, message: 'Open Messages in BakeDesk to read it.', priority: 3 },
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
      return `${site}#/admin/more/alerts`;
    case 'remindersWaiting':
      return `${site}#/admin/orders`;
    case 'soldOut':
      return `${site}#/admin/goods`;
    case 'message':
      return `${site}#/admin/more/messages`;
    case 'request':
    case 'viewed':
    case 'paymentSent':
      return `${site}#/admin/orders/${encodeURIComponent(alert.orderId)}`;
  }
}

const problem = (error: unknown) => (error instanceof Error ? error.message : String(error));

const setting = (settings: Record<string, string>, key: string) => (settings[key] ?? '').trim();

/** One message to the owner's chat. A link becomes a button; low priority arrives without a sound. */
function sendTelegram(env: ShopEnv, settings: Record<string, string>, push: PushMessage): void {
  const token = setting(settings, 'telegram_token');
  const chatId = setting(settings, 'telegram_chat_id');
  if (token === '' || chatId === '') throw new Error('Telegram isn’t connected yet. Open your bot, tap Start, then tap Connect on the Alerts screen.');
  env.telegram(token, 'sendMessage', {
    chat_id: chatId,
    text: `${push.title}\n${push.message}`,
    disable_notification: push.priority <= 2,
    ...(push.click ? { reply_markup: { inline_keyboard: [[{ text: 'Open in BakeDesk', url: push.click }]] } } : {}),
  });
}

/** Sends the alert by every channel the owner turned on. Never throws. Call it outside the script lock. */
export function alertOwner(env: ShopEnv, alert: OwnerAlert): AlertsTestData {
  const result: AlertsTestData = { email: 'off', push: 'off' };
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
          const look = emailLook(env, settings);
          env.mail.send({ to: env.ownerEmail(), ...build(look, content.subject, { ...content.layout, link }), name: 'BakeDesk', replyTo: '' });
          result.email = 'sent';
        }
      } catch (error) {
        result.email = 'failed';
        env.logError(`Couldn’t email you about “${content.subject}”: ${problem(error)}`);
      }
    }
    if (settings.push_provider === 'telegram') {
      try {
        sendTelegram(env, settings, { ...content.push, ...(link ? { click: link } : {}) });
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

const botSchema = z.object({ username: z.string().min(1).max(64) });

/** Asks Telegram who the bot is, which also checks the token. Never shows the token. */
function botName(env: ShopEnv, token: string): string {
  try {
    return botSchema.parse(env.telegram(token, 'getMe', {})).username;
  } catch {
    throw new ShopError('BAD_REQUEST', 'Telegram didn’t accept that bot token. Copy it again from your chat with BotFather.');
  }
}

/** alerts.save: the owner's alert choices and the site address the links use. */
export function saveAlerts(payload: unknown, env: ShopEnv): SettingsData {
  const input = parsePayload(alertsSavePayload, payload);
  const newToken = input.telegramToken !== undefined && input.telegramToken !== '' && input.telegramToken !== setting(readSettings(env), 'telegram_token');
  const bot = newToken && input.telegramToken ? botName(env, input.telegramToken) : '';
  env.withLock(() => {
    const values: Record<string, string> = {
      notify_email_on: input.emailOn ? 'TRUE' : 'FALSE',
      push_provider: input.push,
      site_url: input.siteUrl,
      ...(input.reminderBalance === undefined ? {} : { reminder_balance_on: input.reminderBalance ? 'TRUE' : 'FALSE' }),
      ...(input.reminderPickup === undefined ? {} : { reminder_pickup_on: input.reminderPickup ? 'TRUE' : 'FALSE' }),
      ...(input.soldOut === undefined ? {} : { notify_sold_out_on: input.soldOut ? 'TRUE' : 'FALSE' }),
    };
    // A new or removed bot starts unconnected: its chat is the one the owner opens next.
    if (input.telegramToken === '' || newToken) {
      Object.assign(values, { telegram_token: input.telegramToken ?? '', telegram_bot: bot, telegram_chat_id: '', telegram_chat_name: '' });
    }
    putSettings(env, values);
  });
  return getSettings(env);
}

const updatesSchema = z.array(
  z.object({
    message: z
      .object({ chat: z.object({ id: z.union([z.number(), z.string()]), type: z.string(), first_name: z.string().max(200).optional() }) })
      .optional(),
  }),
);

/**
 * alerts.connectTelegram: finds the newest private chat with the bot (the owner tapped Start), saves it and says hello
 * there. Telegram keeps those messages for 24 hours. Returns the person's first name so the owner can check it's them.
 */
export function connectTelegram(_payload: unknown, env: ShopEnv): AlertsConnectData {
  const token = setting(readSettings(env), 'telegram_token');
  if (token === '') throw new ShopError('BAD_REQUEST', 'Paste your bot token and save alerts first.');
  let updates: z.infer<typeof updatesSchema>;
  try {
    updates = updatesSchema.parse(env.telegram(token, 'getUpdates', { allowed_updates: ['message'] }));
  } catch (error) {
    throw new ShopError('SERVER', `Couldn’t reach Telegram: ${problem(error)}`);
  }
  const chat = updates
    .map((update) => update.message?.chat)
    .filter((found) => found?.type === 'private')
    .at(-1);
  if (chat === undefined) return { name: null };
  const name = (chat.first_name ?? '').trim() || 'you';
  env.withLock(() => putSettings(env, { telegram_chat_id: String(chat.id), telegram_chat_name: name }));
  try {
    env.telegram(token, 'sendMessage', { chat_id: String(chat.id), text: 'BakeDesk is connected. Your shop alerts will arrive here.' });
  } catch (error) {
    throw new ShopError('SERVER', `Connected, but Telegram didn’t take the hello message: ${problem(error)}`);
  }
  return { name };
}

/** alerts.test: one alert on every channel that's on, and what happened. */
export const testAlert = (_payload: unknown, env: ShopEnv): AlertsTestData => alertOwner(env, { kind: 'test' });
