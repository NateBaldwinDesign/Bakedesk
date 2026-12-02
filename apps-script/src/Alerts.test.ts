import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { settingsDataSchema } from '../../src/logic/contracts';
import { alertsConnectDataSchema, alertsTestDataSchema } from '../../src/logic/alertContracts';
import { BOT_TOKEN, OWNER, signedInShop } from './testEnv';

const TOKEN = 'Abc123'.repeat(5) + 'xy';
const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

/** A message someone sent the bot, as Telegram's getUpdates lists it. */
const chatMessage = (chatId: number, firstName: string, type = 'private') => ({
  update_id: chatId,
  message: { message_id: 1, date: 1, text: '/start', chat: { id: chatId, type, first_name: firstName }, from: { id: chatId, first_name: firstName } },
});
const sentText = (sent: Record<string, unknown> | undefined) => String(sent?.text ?? '');

/** A shop with one good and one sent invoice, and alerts by email and a connected Telegram bot. */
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
  const saved = call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, telegramToken: BOT_TOKEN });
  if (!saved.ok) throw new Error(saved.error.message);
  env.bot.updates.push(chatMessage(7001, 'Nate'));
  const connected = call('alerts.connectTelegram');
  if (!connected.ok) throw new Error(connected.error.message);
  env.bot.sent.length = 0;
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
  return { ...signedIn, visit, submit };
}

describe('alerts.save and alerts.connectTelegram (P6-T01, P6-T03)', () => {
  it('saves the choices, checks the bot token with Telegram and keeps it secret', async () => {
    const { env, call } = await shop();
    const settings = () => Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    expect(settings()).toMatchObject({
      notify_email_on: 'TRUE',
      push_provider: 'telegram',
      site_url: SITE,
      telegram_token: BOT_TOKEN,
      telegram_bot: 'crumb_alerts_bot',
      telegram_chat_id: '7001',
      telegram_chat_name: 'Nate',
    });
    const reply = call('settings.get');
    expect(JSON.stringify(reply)).not.toContain(BOT_TOKEN);
    expect(settingsDataSchema.parse((reply as { data: unknown }).data).settings.telegram_token).toBe('saved');
  });

  it('keeps the bot and its connection when phone alerts are turned off, and forgets both when the token is removed', async () => {
    const { env, call } = await shop();
    const settings = () => Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    expect(settings()).toMatchObject({ push_provider: 'none', telegram_token: BOT_TOKEN, telegram_chat_id: '7001' });
    call('alerts.save', { emailOn: false, push: 'telegram', siteUrl: SITE, telegramToken: BOT_TOKEN });
    expect(settings()).toMatchObject({ telegram_chat_id: '7001' });
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE, telegramToken: '' });
    expect(settings()).toMatchObject({ telegram_token: '', telegram_bot: '', telegram_chat_id: '', telegram_chat_name: '' });
  });

  it('refuses a token Telegram doesn’t know, and a new bot needs connecting again', async () => {
    const { env, call } = await shop();
    const other = `987654321:BBH${'z9Q-'.repeat(8)}`;
    const refused = errorOf(call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, telegramToken: other }));
    expect(refused?.code).toBe('BAD_REQUEST');
    expect(refused?.message).toContain('Telegram didn’t accept that bot token');
    expect(refused?.message).not.toContain(other);
    env.bot.token = other;
    call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, telegramToken: other });
    const settings = Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    expect(settings).toMatchObject({ telegram_token: other, telegram_chat_id: '', telegram_chat_name: '' });
  });

  it('connects to the newest private chat, says hello there, and says when nobody has messaged the bot', async () => {
    const { env, call } = await shop();
    env.bot.updates.length = 0;
    expect(alertsConnectDataSchema.parse((call('alerts.connectTelegram') as { data: unknown }).data)).toEqual({ name: null });
    env.bot.updates.push(chatMessage(8001, 'Old'), chatMessage(-5, 'A group', 'group'), chatMessage(8002, '=Sam'));
    expect(alertsConnectDataSchema.parse((call('alerts.connectTelegram') as { data: unknown }).data)).toEqual({ name: '=Sam' });
    const settings = Object.fromEntries(env.tabs.readRows('Settings').map((row) => [row.key, row.value]));
    expect(settings).toMatchObject({ telegram_chat_id: '8002', telegram_chat_name: "'=Sam" });
    expect(env.bot.sent.at(-1)).toMatchObject({ chat_id: '8002' });
    expect(sentText(env.bot.sent.at(-1))).toContain('BakeDesk is connected');
  });

  it('refuses bad input, connecting with no token, and callers who aren’t signed in', async () => {
    const { call, visit } = await shop();
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'ntfy', siteUrl: SITE }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'none', siteUrl: 'javascript:alert(1)' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, telegramToken: 'not a token' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(visit('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE }))?.code).toBe('UNAUTHORIZED');
    expect(errorOf(visit('alerts.test'))?.code).toBe('UNAUTHORIZED');
    expect(errorOf(visit('alerts.connectTelegram'))?.code).toBe('UNAUTHORIZED');
    call('alerts.save', { emailOn: true, push: 'none', siteUrl: SITE, telegramToken: '' });
    expect(errorOf(call('alerts.connectTelegram'))?.code).toBe('BAD_REQUEST');
  });

  it('keeps the site address and Telegram settings out of settings.save', async () => {
    const { call } = await shop();
    expect(errorOf(call('settings.save', { values: { site_url: 'https://evil.example/' } }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('settings.save', { values: { telegram_chat_id: '1' } }))?.code).toBe('BAD_REQUEST');
  });
});

describe('owner alerts (P6-T01)', () => {
  it('emails the owner and sends a phone alert without the customer’s name for a new request', async () => {
    const { env, submit } = await shop();
    expect(submit().ok).toBe(true);
    const email = env.mailbox.at(-1);
    expect(email?.to).toBe(OWNER);
    expect(email?.subject).toBe('New order request 2026-0001 for Saturday, December 5');
    expect(email?.body).toContain('Ada Baker');
    expect(email?.body).toContain('4 × Cookies');
    expect(email?.body).toContain(`${SITE}#/admin/orders/`);
    expect(env.bot.sent).toHaveLength(1);
    const push = env.bot.sent[0];
    expect(push).toMatchObject({ chat_id: '7001', text: 'New order request 2026-0001\nFor Saturday, December 5. 4 items.', disable_notification: false });
    expect(JSON.stringify(push?.reply_markup)).toMatch(/"text":"Open in BakeDesk","url":"https:\/\/baker\.example\/Bakedesk\/#\/admin\/orders\/ord_/);
    expect(JSON.stringify(push)).not.toContain('Ada');
  });

  it('alerts once when the customer first opens the invoice, and when they say they sent payment', async () => {
    const { env, visit } = await shop();
    visit('invoice.get', { token: TOKEN });
    visit('invoice.get', { token: TOKEN });
    expect(env.bot.sent.map(sentText)).toEqual(['Order 2026-0001: invoice opened\nThe customer opened their invoice.']);
    expect(env.bot.sent[0]).toMatchObject({ disable_notification: true });
    expect(env.mailbox.at(-1)?.subject).toBe('Order 2026-0001: Ada Baker opened the invoice');
    visit('invoice.markSent', { token: TOKEN, method: 'venmo', note: 'Sent!' });
    expect(sentText(env.bot.sent.at(-1))).toBe('Order 2026-0001: payment sent\nThe customer says they paid by Venmo. Check it arrived.');
    expect(env.mailbox.at(-1)?.body).toContain('Sent!');
  });

  it('sends nothing when both are off', async () => {
    const { env, call, submit } = await shop();
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    submit();
    expect(env.mailbox).toHaveLength(0);
    expect(env.bot.sent).toHaveLength(0);
  });

  it('never stops the customer when an alert fails', async () => {
    const { env, submit, visit } = await shop();
    const problems: string[] = [];
    env.logError = (line) => void problems.push(line);
    env.telegram = () => {
      throw new Error('Telegram is down');
    };
    env.mail.send = () => {
      throw new Error('Mail is down');
    };
    expect(submit().ok).toBe(true);
    expect(visit('invoice.get', { token: TOKEN }).ok).toBe(true);
    expect(problems.join(' ')).toContain('Telegram is down');
    expect(problems.join(' ')).toContain('Mail is down');
  });

  it('skips the email when Gmail’s daily limit is reached', async () => {
    const { env, submit } = await shop();
    env.mailQuota = 0;
    expect(submit().ok).toBe(true);
    expect(env.mailbox).toHaveLength(0);
    expect(env.bot.sent).toHaveLength(1);
  });

  it('sends a test alert and says what happened', async () => {
    const { env, call } = await shop();
    const reply = call('alerts.test');
    if (!reply.ok) throw new Error(reply.error.message);
    expect(alertsTestDataSchema.parse(reply.data)).toEqual({ email: 'sent', push: 'sent' });
    expect(sentText(env.bot.sent.at(-1))).toBe('Test alert from BakeDesk\nAlerts are working.');
    expect(JSON.stringify(env.bot.sent.at(-1)?.reply_markup)).toContain(`"url":"${SITE}#/admin/more/alerts"`);
    env.mailQuota = 0;
    env.telegram = () => {
      throw new Error('down');
    };
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'limit', push: 'failed', pushProblem: 'down' });
    call('alerts.save', { emailOn: false, push: 'none', siteUrl: SITE });
    expect(alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data)).toEqual({ email: 'off', push: 'off' });
  });

  it('says Telegram isn’t connected yet instead of failing quietly', async () => {
    const { env, call } = await shop();
    env.bot.token = `987654321:BBH${'z9Q-'.repeat(8)}`;
    call('alerts.save', { emailOn: false, push: 'telegram', siteUrl: SITE, telegramToken: env.bot.token });
    const reply = alertsTestDataSchema.parse((call('alerts.test') as { data: unknown }).data);
    expect(reply).toMatchObject({ push: 'failed' });
    expect(reply.pushProblem).toContain('Connect');
    expect(env.bot.sent).toHaveLength(0);
  });
});

describe('sold-out alerts (BK-06)', () => {
  const stock = (env: Awaited<ReturnType<typeof shop>>['env'], mode: string, count: string) =>
    env.tabs.updateCells('Goods', 0, { stock_mode: mode, stock: count });

  it('alerts once, by name and without the customer, when an order takes the last one', async () => {
    const { env, submit } = await shop();
    stock(env, 'total', '6');
    expect(submit(2).ok).toBe(true);
    expect(env.bot.sent.map(sentText).some((text) => text.startsWith('Sold out'))).toBe(false);

    expect(submit(4, 'bo@example.com').ok).toBe(true);
    const soldOut = env.bot.sent.filter((sent) => sentText(sent).startsWith('Sold out'));
    expect(soldOut.map(sentText)).toEqual(['Sold out: Cookies\nAdd more in Goods if you can make more.']);
    expect(JSON.stringify(soldOut[0]?.reply_markup)).toContain(`${SITE}#/admin/goods`);
    expect(JSON.stringify(soldOut)).not.toContain('Ada');
    expect(env.mailbox.at(-1)?.subject).toBe('Sold out: Cookies');
    expect(env.mailbox.at(-1)?.body).not.toContain('Ada');

    // Sold out, so it can't be ordered again until it's restocked; then a new sell-out alerts again.
    expect(submit(1, 'cy@example.com').ok).toBe(false);
    stock(env, 'total', '1');
    expect(submit(1, 'cy@example.com').ok).toBe(true);
    expect(env.bot.sent.filter((sent) => sentText(sent).startsWith('Sold out'))).toHaveLength(2);
  });

  it('names the day for goods with a number per day', async () => {
    const { env, submit } = await shop();
    stock(env, 'per_date', '4');
    expect(submit(4).ok).toBe(true);
    expect(sentText(env.bot.sent.at(-1))).toBe('Sold out: Cookies for Saturday, December 5\nAdd more in Goods if you can make more.');
  });

  it('sends none when the switch is off, and still sends the request alert', async () => {
    const { env, call, submit } = await shop();
    call('alerts.save', { emailOn: true, push: 'telegram', siteUrl: SITE, soldOut: false });
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'notify_sold_out_on')?.value).toBe('FALSE');
    stock(env, 'total', '4');
    expect(submit(4).ok).toBe(true);
    expect(env.bot.sent.map(sentText)).toEqual([expect.stringMatching(/^New order request/)]);
    expect(env.mailbox.map((email) => email.subject)).not.toContain('Sold out: Cookies');
  });
});
