import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { settingsDataSchema } from '../../src/logic/contracts';
import { alertsTestDataSchema } from '../../src/logic/alertContracts';
import { OWNER, signedInShop } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

/** A shop with one good and one sent invoice, and alerts by email and ntfy. */
async function shop() {
  const signedIn = await signedInShop();
  const { env, call } = signedIn;
  const { handleRequest } = await import('./Main');
  const visit = (action: string, payload?: unknown) => handleRequest(JSON.stringify({ action, payload }), env);
  env.tabs.appendRows('Goods', [{ good_id: 'g1', name: 'Cookies', price: '3', sort: '1' }]);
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
  const saved = call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE });
  if (!saved.ok) throw new Error(saved.error.message);
  const topic = settingsDataSchema.parse(saved.data).settings.ntfy_topic ?? '';
  const submit = () =>
    visit('order.submit', {
      customer: { name: 'Ada Baker', email: 'ada@example.com', phone: '' },
      dueDate: '2026-12-05',
      fulfillment: 'pickup',
      address: '',
      lines: [{ goodId: 'g1', choices: {}, qty: 4, note: '' }],
      answers: [],
      notes: '',
      termsAccepted: false,
      photos: [],
      website: '',
      elapsedMs: 20_000,
    });
  return { ...signedIn, visit, topic, submit };
}

describe('alerts.save (P6-T01)', () => {
  it('saves the choices and the site address, and makes a private ntfy topic once', async () => {
    const { env, call, topic } = await shop();
    expect(topic).toMatch(/^bakedesk-[a-z0-9]{24}$/);
    const settings = () => Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    expect(settings()).toMatchObject({ notify_email_on: 'TRUE', push_provider: 'ntfy', site_url: SITE });
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    call('alerts.save', { emailOn: false, push: 'ntfy', siteUrl: SITE });
    expect(settings()).toMatchObject({ notify_email_on: 'FALSE', push_provider: 'ntfy', ntfy_topic: topic });
  });

  it('refuses bad input and callers who aren’t signed in', async () => {
    const { call, visit } = await shop();
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'onesignal', siteUrl: SITE }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'none', siteUrl: 'javascript:alert(1)' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(visit('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE }))?.code).toBe('UNAUTHORIZED');
    expect(errorOf(visit('alerts.test'))?.code).toBe('UNAUTHORIZED');
  });

  it('keeps an ntfy access token secret, uses it to send, and keeps it when none is pasted', async () => {
    const { env, call } = await shop();
    const token = 'tk_' + 'a1B2c3'.repeat(5).slice(0, 29);
    const saved = call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE, ntfyToken: token });
    if (!saved.ok) throw new Error(saved.error.message);
    expect(JSON.stringify(saved.data)).not.toContain(token);
    expect(settingsDataSchema.parse(saved.data).settings.ntfy_token).toBe('saved');
    call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE });
    call('alerts.test');
    expect(env.pushes.at(-1)?.accessToken).toBe(token);
    expect(JSON.stringify(call('settings.get'))).not.toContain(token);
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE, ntfyToken: 'not a token' }))?.code).toBe('BAD_REQUEST');
    call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE, ntfyToken: '' });
    call('alerts.test');
    expect(env.pushes.at(-1)?.accessToken).toBe('');
  });

  it('keeps the site address and topic out of settings.save', async () => {
    const { call } = await shop();
    expect(errorOf(call('settings.save', { values: { site_url: 'https://evil.example/' } }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('settings.save', { values: { ntfy_token: 'tk_x' } }))?.code).toBe('BAD_REQUEST');
  });
});

describe('owner alerts (P6-T01)', () => {
  it('emails the owner and sends a phone alert without the customer’s name for a new request', async () => {
    const { env, submit, topic } = await shop();
    expect(submit().ok).toBe(true);
    const email = env.mailbox.at(-1);
    expect(email?.to).toBe(OWNER);
    expect(email?.subject).toBe('New order request 2026-0001 for Saturday, December 5');
    expect(email?.body).toContain('Ada Baker');
    expect(email?.body).toContain('4 × Cookies');
    expect(email?.body).toContain(`${SITE}#/admin/orders/`);
    expect(env.pushes).toHaveLength(1);
    const push = env.pushes[0];
    expect(push).toMatchObject({ topic, title: 'New order request 2026-0001', message: 'For Saturday, December 5. 4 items.', priority: 4 });
    expect(push?.click).toMatch(/^https:\/\/baker\.example\/Bakedesk\/#\/admin\/orders\/ord_/);
    expect(JSON.stringify(push)).not.toContain('Ada');
  });

  it('alerts once when the customer first opens the invoice, and when they say they sent payment', async () => {
    const { env, visit } = await shop();
    visit('invoice.get', { token: TOKEN });
    visit('invoice.get', { token: TOKEN });
    expect(env.pushes.map((push) => push.title)).toEqual(['Order 2026-0001: invoice opened']);
    expect(env.mailbox.at(-1)?.subject).toBe('Order 2026-0001: Ada Baker opened the invoice');
    visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'Sent!' });
    expect(env.pushes.at(-1)).toMatchObject({ title: 'Order 2026-0001: payment sent', message: 'The customer says they paid by Venmo. Check it arrived.', priority: 4 });
    expect(env.mailbox.at(-1)?.body).toContain('Sent!');
  });

  it('sends nothing when both are off', async () => {
    const { env, call, submit } = await shop();
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    submit();
    expect(env.mailbox).toHaveLength(0);
    expect(env.pushes).toHaveLength(0);
  });

  it('never stops the customer when an alert fails', async () => {
    const { env, submit, visit } = await shop();
    const problems: string[] = [];
    env.logError = (line) => void problems.push(line);
    env.push.ntfy = () => {
      throw new Error('ntfy is down');
    };
    env.mail.send = () => {
      throw new Error('Mail is down');
    };
    expect(submit().ok).toBe(true);
    expect(visit('invoice.get', { token: TOKEN }).ok).toBe(true);
    expect(problems.join(' ')).toContain('ntfy is down');
    expect(problems.join(' ')).toContain('Mail is down');
  });

  it('skips the email when Gmail’s daily limit is reached', async () => {
    const { env, submit } = await shop();
    env.mailQuota = 0;
    expect(submit().ok).toBe(true);
    expect(env.mailbox).toHaveLength(0);
    expect(env.pushes).toHaveLength(1);
  });

  it('sends a test alert and says what happened', async () => {
    const { env, call } = await shop();
    const reply = call('alerts.test');
    if (!reply.ok) throw new Error(reply.error.message);
    expect(alertsTestDataSchema.parse(reply.data)).toEqual({ email: 'sent', push: 'sent' });
    expect(env.pushes.at(-1)).toMatchObject({ title: 'Test alert from BakeDesk', click: `${SITE}#/admin` });
    env.mailQuota = 0;
    env.push.ntfy = () => {
      throw new Error('down');
    };
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'limit', push: 'failed', pushProblem: 'down' });
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'off', push: 'off' });
  });
});
