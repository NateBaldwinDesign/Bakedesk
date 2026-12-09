/**
 * Messages to order (BK-03, D-083). `message.send` is public: anyone can call it, so it keeps the same spam
 * limits as `order.submit` (honeypot, fill time, one a minute per email or phone, a daily cap for the shop) and
 * stores only what the customer typed plus the good's name from the Goods tab. The baker reads and ticks them off
 * with `messages.list` and `messages.answer`.
 */
import { z } from 'zod';
import {
  messageSendPayload,
  messagesAnswerPayload,
  messagesArchivePayload,
  messagesDeletePayload,
  messagesListDataSchema,
  type MessageSendInput,
  type MessagesListData,
} from '../../src/logic/messageContracts';
import { boolCell, textCell } from '../../src/logic/sheetCells';
import { MIN_FILL_MS, phoneDigits } from '../../src/logic/storefrontContracts';
import { alertOwner } from './Alerts';
import { ShopError, type ShopEnv } from './Env';
import { readGoods } from './Goods';
import { appendRow, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const PER_CONTACT_SECONDS = 60;
const PER_DAY = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const messageRow = z.object({
  message_id: textCell.pipe(z.string().min(1, 'is empty')),
  good_id: textCell,
  good_name: textCell,
  name: textCell,
  email: textCell,
  phone: textCell,
  message: textCell,
  answered: boolCell,
  archived: boolCell,
  created_at: textCell,
});

function readMessages(env: ShopEnv, action: string) {
  const read = readTable(env, 'Messages', messageRow);
  logSkipped(env, action, read);
  return read.rows;
}

function contactKeys(env: ShopEnv, input: MessageSendInput): string[] {
  const keys: string[] = [];
  const email = input.email.toLowerCase();
  const phone = phoneDigits(input.phone);
  if (email !== '') keys.push(`message:e:${env.sha256Hex(email)}`);
  if (phone.length >= 7) keys.push(`message:p:${env.sha256Hex(phone)}`);
  return keys;
}

export function sendMessage(payload: unknown, env: ShopEnv): { sent: boolean } {
  const input = parsePayload(messageSendPayload, payload);
  // Spam is dropped quietly, so a bot can't tell it was caught.
  if (input.website.trim() !== '' || input.elapsedMs < MIN_FILL_MS) return { sent: true };

  const goodName = env.withLock(() => {
    const keys = contactKeys(env, input);
    if (keys.some((key) => env.cache.get(key) !== null)) {
      throw new ShopError('RATE_LIMITED', 'We just got a message from you. Please wait a minute before sending another.');
    }
    const since = env.now().getTime() - DAY_MS;
    if (readMessages(env, 'message.send').filter((row) => Date.parse(row.created_at) >= since).length >= PER_DAY) {
      throw new ShopError('RATE_LIMITED', 'We’ve had a lot of messages today. Please try again tomorrow, or contact us directly.');
    }
    const good = input.goodId === '' ? undefined : readGoods(env, 'message.send').rows.find((row) => row.goodId === input.goodId && row.status === 'Active');
    const now = env.now().toISOString();
    appendRow(env, 'Messages', {
      message_id: newId(env, 'msg'),
      good_id: good?.goodId ?? '',
      good_name: good?.name ?? '',
      name: input.name,
      email: input.email,
      phone: input.phone,
      message: input.message,
      answered: false,
      archived: false,
      created_at: now,
      updated_at: now,
    });
    for (const key of keys) env.cache.put(key, '1', PER_CONTACT_SECONDS);
    logLine(env, 'info', 'message.send', `New message from ${input.name}${good ? ` about ${good.name}` : ''}.`);
    return good?.name ?? '';
  });
  alertOwner(env, { kind: 'message', customerName: input.name, goodName, message: input.message });
  return { sent: true };
}

/** Every message, newest first. */
export function listMessages(env: ShopEnv): MessagesListData {
  const messages = readMessages(env, 'messages.list')
    .map((row) => ({
      messageId: row.message_id,
      goodId: row.good_id,
      goodName: row.good_name,
      name: row.name,
      email: row.email,
      phone: row.phone,
      message: row.message,
      answered: row.answered,
      archived: row.archived,
      createdAt: row.created_at,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return messagesListDataSchema.parse({ messages });
}

export function answerMessage(payload: unknown, env: ShopEnv): MessagesListData {
  const input = parsePayload(messagesAnswerPayload, payload);
  env.withLock(() => {
    const found = updateRow(env, 'Messages', 'message_id', input.messageId, { answered: input.answered, updated_at: env.now().toISOString() });
    if (!found) throw new ShopError('NOT_FOUND', 'That message isn’t in your Sheet anymore.');
  });
  return listMessages(env);
}

export function archiveMessage(payload: unknown, env: ShopEnv): MessagesListData {
  const input = parsePayload(messagesArchivePayload, payload);
  env.withLock(() => {
    const found = updateRow(env, 'Messages', 'message_id', input.messageId, {
      archived: input.archived, updated_at: env.now().toISOString(),
    });
    if (!found) throw new ShopError('NOT_FOUND', 'That message isn’t in your Sheet anymore.');
  });
  return listMessages(env);
}

export function deleteMessage(payload: unknown, env: ShopEnv): MessagesListData {
  const input = parsePayload(messagesDeletePayload, payload);
  env.withLock(() => {
    const message = readMessages(env, 'messages.delete').find((row) => row.message_id === input.messageId);
    if (!message) throw new ShopError('NOT_FOUND', 'That message isn’t in your Sheet anymore.');
    if (!message.archived) throw new ShopError('CONFLICT', 'Archive this message before deleting it.');
    const index = env.tabs.readRows('Messages').findIndex((row) => row.message_id?.trim() === input.messageId);
    env.tabs.deleteRow('Messages', index);
    logLine(env, 'info', 'messages.delete', `Deleted message ${input.messageId}.`);
  });
  return listMessages(env);
}
