import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { messageSendDataSchema, messagesListDataSchema, type MessageSendInput } from '../../src/logic/messageContracts';
import { handleRequest } from './Main';
import { signedInShop } from './testEnv';

const SITE = 'https://baker.example/Bakedesk/';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function shop() {
  const { env, call } = await signedInShop();
  env.tabs.appendRows('Goods', [
    { good_id: 'g1', name: 'Sourdough', price: '8', sort: '1' },
    { good_id: 'g2', name: 'Old Pie', price: '8', sort: '2', status: 'Archived' },
  ]);
  const saved = call('alerts.save', { emailOn: true, siteUrl: SITE });
  if (!saved.ok) throw new Error(saved.error.message);
  env.mailbox.length = 0;
  const send = (changes: Partial<MessageSendInput> = {}) =>
    handleRequest(
      JSON.stringify({
        action: 'message.send',
        payload: { goodId: 'g1', name: 'Ada Baker', email: 'ada@example.com', phone: '', message: 'Can I get two loaves Friday?', website: '', elapsedMs: 20_000, ...changes },
      }),
      env,
    );
  const list = () => messagesListDataSchema.parse((call('messages.list') as { data: unknown }).data).messages;
  return { env, call, send, list };
}

describe('message.send (BK-03)', () => {
  it('saves a special request without a good and alerts the baker', async () => {
    const { env, send, list } = await shop();
    expect(send({ goodId: '', phone: '5551234567', message: 'A cake for our celebration' }).ok).toBe(true);
    expect(list()).toEqual([
      expect.objectContaining({
        goodId: '', goodName: '', name: 'Ada Baker', email: 'ada@example.com',
        phone: '5551234567', message: 'A cake for our celebration', answered: false,
      }),
    ]);
    expect(env.mailbox.at(-1)?.subject).toContain('New message from Ada Baker');
  });

  it('still accepts a phone-only message about a good', async () => {
    const { send, list } = await shop();
    expect(send({ email: '', phone: '5551234567' }).ok).toBe(true);
    expect(list()[0]).toMatchObject({ goodId: 'g1', goodName: 'Sourdough', email: '', phone: '5551234567' });
  });

  it('saves the message with the good’s name and emails the baker', async () => {
    const { env, send, list } = await shop();
    const reply = send();
    if (!reply.ok) throw new Error(reply.error.message);
    expect(messageSendDataSchema.parse(reply.data)).toEqual({ sent: true });
    expect(list()).toEqual([
      expect.objectContaining({ goodId: 'g1', goodName: 'Sourdough', name: 'Ada Baker', email: 'ada@example.com', message: 'Can I get two loaves Friday?', answered: false }),
    ]);
    expect(env.mailbox.at(-1)?.subject).toBe('Your shop: New message about Sourdough from Ada Baker');
  });

  it('keeps no good name for an unknown or archived good, and escapes formulas', async () => {
    const { env, send } = await shop();
    send({ goodId: 'g2', message: '=HYPERLINK("x")' });
    expect(env.tabs.readRows('Messages')[0]).toMatchObject({ good_id: '', good_name: '', message: '\'=HYPERLINK("x")' });
  });

  it('drops spam quietly', async () => {
    const { send, list } = await shop();
    expect(send({ website: 'http://spam' }).ok).toBe(true);
    expect(send({ elapsedMs: 500 }).ok).toBe(true);
    expect(list()).toHaveLength(0);
  });

  it('refuses a missing message or contact, and a second message within a minute', async () => {
    const { send } = await shop();
    expect(errorOf(send({ message: '  ' }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(send({ email: '', phone: '12' }))?.message).toContain('email or a phone');
    expect(send().ok).toBe(true);
    expect(errorOf(send({ email: 'ADA@example.com' }))?.code).toBe('RATE_LIMITED');
  });

  it('caps the shop at 30 messages a day', async () => {
    const { env, send } = await shop();
    const now = env.clock.now.toISOString();
    env.tabs.appendRows('Messages', Array.from({ length: 30 }, (_, i) => ({ message_id: `m${i}`, name: 'X', message: 'hi', created_at: now })));
    expect(errorOf(send())?.message).toContain('a lot of messages today');
  });
});

describe('messages.list and messages.answer (BK-03)', () => {
  it('lists newest first and ticks a message answered', async () => {
    const { env, call, list } = await shop();
    env.tabs.appendRows('Messages', [
      { message_id: 'm1', name: 'A', message: 'first', created_at: '2026-11-28T10:00:00Z' },
      { message_id: 'm2', name: 'B', message: 'second', created_at: '2026-11-29T10:00:00Z' },
    ]);
    expect(list().map((m) => m.messageId)).toEqual(['m2', 'm1']);
    const reply = call('messages.answer', { messageId: 'm1', answered: true });
    if (!reply.ok) throw new Error(reply.error.message);
    expect(messagesListDataSchema.parse(reply.data).messages.find((m) => m.messageId === 'm1')?.answered).toBe(true);
    expect(env.tabs.readRows('Messages')[0]).toMatchObject({ answered: 'TRUE' });
    expect(errorOf(call('messages.answer', { messageId: 'nope', answered: true }))?.code).toBe('NOT_FOUND');
  });

  it('archives and restores a message without losing its contents or answered status, then only deletes from the archive', async () => {
    const { env, call, send, list } = await shop();
    send();
    const original = list()[0];
    expect(original).toMatchObject({ archived: false });
    const messageId = original?.messageId;
    expect(errorOf(call('messages.delete', { messageId }))?.code).toBe('CONFLICT');
    expect(call('messages.archive', { messageId, archived: true }).ok).toBe(true);
    expect(list()[0]).toEqual({ ...original, archived: true });
    expect(call('messages.archive', { messageId, archived: false }).ok).toBe(true);
    expect(list()[0]).toEqual(original);
    expect(call('messages.archive', { messageId, archived: true }).ok).toBe(true);
    expect(call('messages.delete', { messageId }).ok).toBe(true);
    expect(list()).toEqual([]);
    expect(env.tabs.readRows('Messages')).toEqual([]);
    expect(errorOf(call('messages.delete', { messageId }))?.code).toBe('NOT_FOUND');
    expect(errorOf(call('messages.archive', { messageId, archived: true }))?.code).toBe('NOT_FOUND');
  });

  it.each(['messages.archive', 'messages.delete'])('validates %s and requires a valid admin session', async (action) => {
    const { env, call } = await shop();
    for (const token of [undefined, 'wrong']) {
      expect(errorOf(handleRequest(JSON.stringify({ action, token, payload: { messageId: 'm1', archived: true } }), env))?.code).toBe('UNAUTHORIZED');
    }
    for (const payload of [{}, { messageId: 'x'.repeat(65), archived: true }, { messageId: 'm1', archived: 'yes' }]) {
      if (action === 'messages.delete' && 'archived' in payload && payload.messageId === 'm1') continue;
      expect(errorOf(call(action, payload))?.code).toBe('BAD_REQUEST');
    }
  });
});
