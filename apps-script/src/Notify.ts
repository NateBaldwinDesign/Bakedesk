/**
 * Customer emails (plan Section 10.4, P5-T04): the invoice and "payment received". Plain HTML that carries the shop's
 * name and its light-mode accent for the header band and button. Body text stays dark. Sent from the baker's Gmail
 * with replies going to the shop's contact email.
 */
import { z } from 'zod';
import { centsToDollars } from '../../src/logic/sheetCells';
import type { EmailResult } from '../../src/logic/orderContracts';
import type { ShopEnv } from './Env';
import { shopAccent } from './Settings';
import { logLine } from './Table';
import { shopTheme } from './Theme';

export interface EmailLook {
  shopName: string;
  accent: string;
  textOnAccent: string;
  text: string;
  border: string;
  replyTo: string;
}

export interface EmailContent {
  subject: string;
  htmlBody: string;
  body: string;
}

const emailAddress = z.string().trim().email().max(200);

export function emailLook(env: ShopEnv, settings: Record<string, string>): EmailLook {
  const { light } = shopTheme(env, shopAccent(env, settings).accentColor).roles;
  const replyTo = emailAddress.safeParse(settings.contact_email ?? '');
  return {
    shopName: (settings.business_name ?? '').trim() || env.shopName(),
    accent: light.accent,
    textOnAccent: light.textOnAccent,
    text: light.text,
    border: light.border,
    replyTo: replyTo.success ? replyTo.data : '',
  };
}

export const orderLink = (siteUrl: string, token: string) => `${siteUrl}#/i/${token}`;

export const money = (cents: number) => `$${centsToDollars(cents)}`;
export const oneLine = (text: string) => text.replace(/[\r\n]+/g, ' ').trim();
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Saturday, December 19" from YYYY-MM-DD. */
export function longDay(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(day.getTime()) ? date : `${WEEKDAYS[day.getUTCDay()]}, ${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`;
}

export interface Layout {
  /** Left out when blank. */
  greeting: string;
  intro: string;
  rows: [label: string, value: string][];
  button: string;
  /** The button shows only with a link. */
  link: string;
  /** The last line. Defaults to inviting a reply. */
  footer?: string;
}

const REPLY_FOOTER = 'Questions? Just reply to this email.';

function html(look: EmailLook, layout: Layout): string {
  const font = 'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif';
  const rows = layout.rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid ${look.border}">${escapeHtml(label)}</td>` +
        `<td style="padding:6px 0;border-bottom:1px solid ${look.border};text-align:right;font-weight:600">${escapeHtml(value)}</td></tr>`,
    )
    .join('');
  return [
    `<div style="${font};color:${look.text};max-width:560px;margin:0 auto;font-size:16px;line-height:1.5">`,
    `<div style="background:${look.accent};color:${look.textOnAccent};padding:16px 20px;font-size:20px;font-weight:700">${escapeHtml(look.shopName)}</div>`,
    '<div style="padding:20px">',
    layout.greeting ? `<p style="margin:0 0 12px">${escapeHtml(layout.greeting)}</p>` : '',
    `<p style="margin:0 0 16px">${escapeHtml(layout.intro)}</p>`,
    rows ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px">${rows}</table>` : '',
    layout.link === ''
      ? ''
      : `<p style="margin:0 0 20px"><a href="${escapeHtml(layout.link)}" style="display:inline-block;background:${look.accent};color:${look.textOnAccent};padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(layout.button)}</a></p>`,
    `<p style="margin:0;font-size:14px">${escapeHtml(layout.footer ?? REPLY_FOOTER)}</p>`,
    '</div></div>',
  ].join('');
}

function text(look: EmailLook, layout: Layout): string {
  return [
    ...(layout.greeting ? [layout.greeting, ''] : []),
    layout.intro,
    '',
    ...layout.rows.map(([label, value]) => `${label}: ${value}`),
    '',
    ...(layout.link ? [`${layout.button}: ${layout.link}`, ''] : []),
    layout.footer ?? REPLY_FOOTER,
    look.shopName,
  ].join('\n');
}

export const build = (look: EmailLook, subject: string, layout: Layout): EmailContent => ({
  subject: oneLine(subject),
  htmlBody: html(look, layout),
  body: text(look, layout),
});

export function invoiceEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; total: number; amountDue: number | null; dueDate: string | null; link: string },
): EmailContent {
  const due = facts.amountDue !== null && facts.amountDue > 0;
  return build(look, `Your invoice for order ${facts.orderNumber} from ${look.shopName}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `Here’s your invoice for order ${facts.orderNumber}.${due ? ' You can pay from your order page.' : ''}`,
    rows: [
      ...(facts.dueDate ? [['For', longDay(facts.dueDate)] as [string, string]] : []),
      ['Total', money(facts.total)],
      ...(due ? [['Due now', money(facts.amountDue ?? 0)] as [string, string]] : []),
    ],
    button: due ? 'View and pay' : 'View your order',
    link: facts.link,
  });
}

export function paymentEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; amount: number; paid: number; balance: number | null; link: string },
): EmailContent {
  return build(look, `Payment received for order ${facts.orderNumber} from ${look.shopName}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `We got your payment of ${money(facts.amount)} for order ${facts.orderNumber}. Thank you!`,
    rows: [
      ['Paid so far', money(facts.paid)],
      facts.balance === 0 ? ['Balance', 'Paid in full'] : ['Balance due', facts.balance === null ? 'Not priced yet' : money(facts.balance)],
    ],
    button: 'View your order and receipt',
    link: facts.link,
  });
}

/** A reminder before the order date (P6-T02): the pickup or delivery tomorrow, the balance still owed, or both. */
export function reminderEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; dueDate: string; delivery: boolean; pickup: boolean; balance: number | null; link: string },
): EmailContent {
  const day = longDay(facts.dueDate);
  const rows: [string, string][] = [['For', day], ...(facts.balance === null ? [] : [['Balance due', money(facts.balance)] as [string, string]])];
  const layout = {
    greeting: `Hi ${facts.customerName},`,
    rows,
    button: facts.balance === null ? 'View your order' : 'View and pay',
    link: facts.link,
  };
  if (facts.pickup) {
    const ready = facts.delivery ? 'coming to you' : 'ready for pickup';
    return build(look, `Your order ${facts.orderNumber} from ${look.shopName} is tomorrow`, {
      ...layout,
      intro: `Just a reminder: your order ${facts.orderNumber} will be ${ready} tomorrow, ${day}.`,
    });
  }
  return build(look, `Reminder: balance due for order ${facts.orderNumber} from ${look.shopName}`, {
    ...layout,
    intro: `Your order ${facts.orderNumber} is coming up on ${day}. There’s still a balance to pay.`,
  });
}

/** Sends one customer email and logs it. A problem never stops the change the baker made; it's reported instead. */
export function emailCustomer(env: ShopEnv, address: string, look: EmailLook, content: EmailContent, what: string): EmailResult {
  const to = emailAddress.safeParse(address);
  if (!to.success) return 'noAddress';
  try {
    if (env.mail.remainingQuota() < 1) {
      logLine(env, 'warn', 'notify', `Didn’t email ${what}: Gmail’s daily email limit is reached.`);
      return 'limit';
    }
    env.mail.send({ to: to.data, ...content, name: oneLine(look.shopName), replyTo: look.replyTo });
  } catch (error) {
    env.logError(`Couldn’t email ${what}: ${error instanceof Error ? error.message : String(error)}`);
    return 'failed';
  }
  logLine(env, 'info', 'notify', `Emailed ${what}.`);
  return 'sent';
}
