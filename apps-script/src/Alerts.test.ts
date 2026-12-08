import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { alertsTestDataSchema } from '../../src/logic/alertContracts';
import { OWNER, signedInShop } from './testEnv';
import { alertOwner } from './Alerts';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

/** A shop with one good and one sent invoice, and email alerts on. */
async function shop() {
  const signedIn = await signedInShop();
  const { env, call } = signedIn;
  const { handleRequest } = await import('./Main');
  const visit = (action: string, payload?: unknown) => handleRequest(JSON.stringify({ action, payload }), env);
  env.tabs.appendRows('Goods', [{ good_id: 'g1', name: 'Cookies', price: '3', sort: '1' }]);
  // These alerts are for storefront requests, which the baker can turn back on (DR-01).
  env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === 'storefront_requests'), { value: 'TRUE' });
  env.tabs.appendRows('Orders', [
    {
      order_id: 'o1',
      order_number: '2026-0001',
      status: 'Pending Deposit',
      customer_name: 'Ada Baker',
      customer_email: 'ada@example.com',
      due_date: '2026-12-10',
      subtotal: '30.00',
      total: '30.00',
      deposit_required: '15.00',
      amount_paid: '0',
      balance_due: '30.00',
      invoice_token: TOKEN,
      invoice_sent_at: '2026-11-29T10:00:00Z',
    },
  ]);
  const saved = call('alerts.save', { emailOn: true, siteUrl: SITE });
  if (!saved.ok) throw new Error(saved.error.message);
  const ownerSubjects = () => env.mailbox.filter((email) => email.to === OWNER).map((email) => email.subject);
  const submit = (qty = 4, email = 'ada@example.com') =>
    visit('order.submit', {
      customer: { name: 'Ada Baker', email, phone: '' },
      dueDate: '2026-12-05',
      fulfillment: 'pickup',
      address: '',
      lines: [{ goodId: 'g1', choices: {}, qty, note: '' }],
      answers: [],
      notes: '',
      termsAccepted: false,
      photos: [],
      website: '',
      elapsedMs: 20_000,
    });
  return { ...signedIn, visit, submit, ownerSubjects };
}

describe('alerts.save (P6-T01)', () => {
  it('saves the choices and the site address', async () => {
    const { env, call } = await shop();
    call('alerts.save', { emailOn: false, siteUrl: SITE, reminderBalance: false, soldOut: false });
    const settings = Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    expect(settings).toMatchObject({ notify_email_on: 'FALSE', site_url: SITE, reminder_balance_on: 'FALSE', reminder_pickup_on: 'TRUE', notify_sold_out_on: 'FALSE' });
  });

  it('ignores the phone alert fields an older app still sends, and has no Telegram action (D-113)', async () => {
    const { env, call } = await shop();
    expect(call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, telegramToken: `123456789:AAH${'x1Y_'.repeat(8)}` }).ok).toBe(true);
    const keys = env.tabs.readRows('Settings').map((row) => row.key);
    expect(keys.filter((key) => key.startsWith('telegram_') || key === 'push_provider')).toEqual([]);
    expect(errorOf(call('alerts.connectTelegram'))?.code).toBe('NOT_FOUND');
  });

  it('refuses bad input and callers who aren’t signed in', async () => {
    const { call, visit } = await shop();
    expect(errorOf(call('alerts.save', { emailOn: true, siteUrl: 'javascript:alert(1)' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(visit('alerts.save', { emailOn: true, siteUrl: SITE }))?.code).toBe('UNAUTHORIZED');
    expect(errorOf(visit('alerts.test'))?.code).toBe('UNAUTHORIZED');
  });

  it('keeps the site address out of settings.save', async () => {
    const { call } = await shop();
    expect(errorOf(call('settings.save', { values: { site_url: 'https://evil.example/' } }))?.code).toBe('BAD_REQUEST');
  });
});

describe('owner alerts (P6-T01)', () => {
  it.each(['Sent by Ada & Bo <today>', '', '   '])('includes only a nonblank customer payment note in both email bodies (%j)', async (note) => {
    const { env, visit } = await shop();
    expect(visit('invoice.markSent', { token: TOKEN, method: 'venmo', note }).ok).toBe(true);
    const sent = env.mailbox.at(-1);
    expect(sent?.subject).toBe('Your shop: Ada Baker says they sent payment for order 2026-0001');
    if (note.trim()) {
      expect(sent?.body).toContain(`Note: ${note}`);
      expect(sent?.htmlBody).toContain('Sent by Ada &amp; Bo &lt;today&gt;');
    } else {
      expect(sent?.body).not.toContain('Note:');
      expect(sent?.htmlBody).not.toContain('>Note<');
    }
  });

  it.each(['', 'Holiday Cookie Drop'])('labels the order link as viewing, not opening a status (%s)', async (dropName) => {
    const { env } = await shop();
    alertOwner(env, {
      kind: 'request',
      orderId: 'o1',
      orderNumber: '2026-0001',
      customerName: 'Ada Baker',
      dueDate: '2026-12-10',
      items: [{ qty: 1, text: '1 × Cookies' }],
      total: 3000,
      dropName,
    });
    const email = env.mailbox.at(-1);
    expect(email?.htmlBody).toContain('View the order');
    expect(email?.body).toContain('View the order');
    expect(email?.htmlBody).not.toContain('Open the order');
    if (dropName) {
      expect(email?.body).toContain('Verify the full payment before fulfillment.');
      expect(email?.htmlBody).not.toContain('invoice is ready');
    }
    expect(env.tabs.readRows('Orders')[0]?.status).toBe('Pending Deposit');
  });

  it('emails the owner about a new request, with a link to the order', async () => {
    const { env, submit } = await shop();
    expect(submit().ok).toBe(true);
    const email = env.mailbox.find((mail) => mail.to === OWNER);
    expect(email?.subject).toBe('Your shop: New order request 2026-0001 for Saturday, December 5');
    expect(email?.body).toContain('Ada Baker');
    expect(email?.body).toContain('4 × Cookies');
    expect(email?.body).toContain(`${SITE}admin/order?id=`);
  });

  it('alerts once when the customer first opens the invoice, and when they say they sent payment', async () => {
    const { env, visit, ownerSubjects } = await shop();
    visit('invoice.get', { token: TOKEN });
    visit('invoice.get', { token: TOKEN });
    expect(ownerSubjects()).toEqual(['Your shop: Ada Baker opened the invoice for order 2026-0001']);
    expect(env.mailbox.at(-1)?.htmlBody).toContain('View the order');
    visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'Sent!' });
    expect(env.mailbox.at(-1)?.subject).toBe('Your shop: Ada Baker says they sent payment for order 2026-0001');
    expect(env.mailbox.at(-1)?.body).toContain('Venmo');
    expect(env.mailbox.at(-1)?.body).toContain('Sent!');
    expect(env.mailbox.at(-1)?.htmlBody).toContain('View the order');
  });

  it('sends the owner nothing when email alerts are off', async () => {
    const { env, call, submit } = await shop();
    call('alerts.save', { emailOn: false, siteUrl: SITE });
    submit();
    expect(env.mailbox.filter((mail) => mail.to === OWNER)).toHaveLength(0);
  });

  it('never stops the customer when an alert fails', async () => {
    const { env, submit, visit } = await shop();
    const problems: string[] = [];
    env.logError = (line) => void problems.push(line);
    env.mail.send = () => {
      throw new Error('Mail is down');
    };
    expect(submit().ok).toBe(true);
    expect(visit('invoice.get', { token: TOKEN }).ok).toBe(true);
    expect(problems.join(' ')).toContain('Mail is down');
  });

  it('skips the email when Gmail’s daily limit is reached', async () => {
    const { env, submit } = await shop();
    env.mailQuota = 0;
    expect(submit().ok).toBe(true);
    expect(env.mailbox).toHaveLength(0);
  });

  it('sends a test alert and says what happened', async () => {
    const { env, call } = await shop();
    const reply = call('alerts.test');
    if (!reply.ok) throw new Error(reply.error.message);
    expect(alertsTestDataSchema.parse(reply.data)).toEqual({ email: 'sent' });
    expect(env.mailbox.at(-1)?.subject).toBe('Your shop: Test alert from BakeDesk');
    expect(env.mailbox.at(-1)?.body).toContain(`${SITE}admin/more/alerts`);
    env.mailQuota = 0;
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'limit' });
    call('alerts.save', { emailOn: false, siteUrl: SITE });
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'off' });
  });
});

describe('sold-out alerts (BK-06)', () => {
  const stock = (env: Awaited<ReturnType<typeof shop>>['env'], mode: string, count: string) =>
    env.tabs.updateCells('Goods', 0, { stock_mode: mode, stock: count });
  const soldOutEmails = (env: Awaited<ReturnType<typeof shop>>['env']) => env.mailbox.filter((email) => email.subject.endsWith('sold out'));

  it('alerts once, by name and without the customer, when an order takes the last one', async () => {
    const { env, submit } = await shop();
    stock(env, 'total', '6');
    expect(submit(2).ok).toBe(true);
    expect(soldOutEmails(env)).toHaveLength(0);

    expect(submit(4, 'bo@example.com').ok).toBe(true);
    const soldOut = soldOutEmails(env);
    expect(soldOut.map((email) => email.subject)).toEqual(['Your shop: Cookies sold out']);
    expect(soldOut[0]?.body).toContain(`${SITE}admin/goods`);
    expect(soldOut[0]?.body).not.toContain('Ada');

    // Sold out, so it can't be ordered again until it's restocked; then a new sell-out alerts again.
    expect(submit(1, 'cy@example.com').ok).toBe(false);
    stock(env, 'total', '1');
    expect(submit(1, 'cy@example.com').ok).toBe(true);
    expect(soldOutEmails(env)).toHaveLength(2);
  });

  it('names the day for goods with a number per day', async () => {
    const { env, submit } = await shop();
    stock(env, 'per_date', '4');
    expect(submit(4).ok).toBe(true);
    expect(soldOutEmails(env).map((email) => email.subject)).toEqual(['Your shop: Cookies for Saturday, December 5 sold out']);
  });

  it('sends none when the switch is off, and still sends the request alert', async () => {
    const { env, call, submit, ownerSubjects } = await shop();
    call('alerts.save', { emailOn: true, siteUrl: SITE, soldOut: false });
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'notify_sold_out_on')?.value).toBe('FALSE');
    stock(env, 'total', '4');
    expect(submit(4).ok).toBe(true);
    expect(ownerSubjects()).toEqual([expect.stringMatching(/^Your shop: New order request/)]);
  });
});
