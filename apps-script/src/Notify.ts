/**
 * Customer emails (plan Section 10.4, P5-T04, EM-01): the invoice, "payment received" and reminders. The layout and
 * templates live in `src/logic/email.ts` so the admin's Emails page previews exactly what is sent. Sent from the
 * baker's Gmail with replies going to the shop's contact email.
 */
import { z } from 'zod';
import type { EmailsTestData } from '../../src/logic/alertContracts';
import { isAddOnLine } from '../../src/logic/addOns';
import { emailLookFrom, oneLine, orderLink, previewEmail, requestReceivedEmail, testOrderLook, type EmailContent, type EmailLook } from '../../src/logic/email';
import { savedOptionItemName } from '../../src/logic/goodOptions';
import type { OrderLine } from '../../src/logic/model';
import type { EmailResult } from '../../src/logic/orderContracts';
import type { ShopEnv } from './Env';
import { readSettings, shopTheme } from './Settings';
import { logLine } from './Table';

export {
  build,
  dropOrderEmail,
  invoiceEmail,
  longDay,
  money,
  oneLine,
  orderLink,
  paymentEmail,
  paymentNotReceivedEmail,
  reminderEmail,
  requestReceivedEmail,
  reviewLink,
  thankYouEmail,
  thankYouWords,
  updatedInvoiceEmail,
  type EmailContent,
  type EmailLook,
  type Layout,
} from '../../src/logic/email';

const emailAddress = z.string().trim().email().max(200);

/** Whether the order has an address an email can go to. */
export const hasEmailAddress = (address: string): boolean => emailAddress.safeParse(address).success;

/** The shop's email look: its theme (both color schemes), its Emails choices, logo and contact details. */
export const emailLook = (env: ShopEnv, settings: Record<string, string>): EmailLook => emailLookFrom(shopTheme(env, settings).roles, settings);

/** The shop's email look for one order: a test order's emails say so (TEST-01). */
export const orderEmailLook = (env: ShopEnv, settings: Record<string, string>, order: { is_test: boolean }): EmailLook =>
  order.is_test ? testOrderLook(emailLook(env, settings)) : emailLook(env, settings);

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

/** What the "Order received" email needs about a just-saved order. */
export interface ReceivedOrder {
  email: string;
  name: string;
  dueDate: string;
  paymentDueDate: string;
  orderNumber: string;
  orderToken: string;
  total: number | null;
  lines: OrderLine[];
  test: boolean;
}

/**
 * The "Order received" email (REQ-EMAIL-01). The storefront sends it on every request, and the admin order editor
 * on a new order when the baker leaves "Email the customer their order" on (ORDER-EMAIL-01), so both read the same.
 */
export function sendRequestReceived(env: ShopEnv, settings: Record<string, string>, order: ReceivedOrder, siteUrl: string): EmailResult {
  const look = orderEmailLook(env, settings, { is_test: order.test });
  const content = requestReceivedEmail(look, {
    customerName: order.name,
    orderNumber: order.orderNumber,
    dueDate: order.dueDate,
    paymentDueDate: order.paymentDueDate,
    items: order.lines.map((line) => ({ qty: line.qty, text: savedOptionItemName(line.goodName, line.variant), addOn: isAddOnLine(line) })),
    total: order.total,
    link: siteUrl === '' ? '' : orderLink(siteUrl, order.orderToken),
  });
  return emailCustomer(env, order.email, look, content, `the request-received note for order ${order.orderNumber}`);
}

/** emails.test (EM-01): a sample invoice to the owner, built from the saved email settings, and what happened. */
export function testEmail(env: ShopEnv): EmailsTestData {
  const settings = readSettings(env);
  try {
    if (env.mail.remainingQuota() < 1) return { email: 'limit' };
    const site = (settings.site_url ?? '').trim();
    const sample = previewEmail(emailLook(env, settings), 'invoice', site === '' ? '#' : site);
    env.mail.send({ to: env.ownerEmail(), ...sample, subject: `${sample.subject} (test)`, name: 'BakeDesk', replyTo: '' });
    return { email: 'sent' };
  } catch (error) {
    env.logError(`Couldn’t send the test email: ${error instanceof Error ? error.message : String(error)}`);
    return { email: 'failed' };
  }
}
