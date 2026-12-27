import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import { readSessionToken, saveSessionToken } from '../auth/session';
import { createSaveQueue, RETRY_DELAYS_MS, type QueueDeps } from './saveQueue';

const SHOP = 'shop-1';

interface Sent {
  action: string;
  payload: unknown;
  seenAt?: string;
}

function setup(overrides: Partial<QueueDeps> = {}) {
  const sent: Sent[] = [];
  const answers: Array<() => Promise<{ serverTime: string; data?: unknown }>> = [];
  const sleeps: number[] = [];
  let online = true;
  let ids = 0;
  const queue = createSaveQueue({
    send: (_shop, action, { payload, seenAt }) => {
      sent.push({ action, payload, ...(seenAt ? { seenAt } : {}) });
      const next = answers.shift();
      return next ? next() : Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z' });
    },
    isOnline: () => online,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    now: () => Date.parse('2026-05-01T10:00:00.000Z'),
    randomId: () => `id${(ids += 1)}`,
    ...overrides,
  });
  return {
    queue,
    sent,
    answers,
    sleeps,
    setOnline: (value: boolean) => {
      online = value;
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const change = (label: string, items = ['tags:t1']) => ({ action: 'tags.save', payload: { label }, label, items });

beforeEach(() => {
  localStorage.clear();
  saveSessionToken(SHOP, 'token-123');
});
afterEach(() => localStorage.clear());

describe('the save list', () => {
  it('says when a change saved but its customer email didn’t go out, and keeps what it emails on the device (D-188)', async () => {
    const { queue, answers, setOnline } = setup();
    const notices: unknown[] = [];
    queue.onEmailProblem((notice) => notices.push(notice));
    setOnline(false);
    queue.add(SHOP, { ...change('pay'), emailed: 'a receipt for order 2026-0008' });
    queue.add(SHOP, change('no email'));
    await flush();
    const reopened = setup();
    expect(reopened.queue.status(SHOP).pending[0]?.emailed).toBe('a receipt for order 2026-0008');

    setOnline(true);
    answers.push(
      () => Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z', data: { saved: true, email: 'limit' } }),
      () => Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z', data: { email: 'failed' } }),
    );
    queue.resume(SHOP);
    await flush();
    // Only a change that emails says so; the second one has no `emailed`.
    expect(notices).toEqual([{ shopId: SHOP, emailed: 'a receipt for order 2026-0008', problem: 'limit' }]);
  });

  it('stays quiet when the email went out or was off', async () => {
    const { queue, answers } = setup();
    const notices: unknown[] = [];
    queue.onEmailProblem((notice) => notices.push(notice));
    answers.push(
      () => Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z', data: { email: 'sent' } }),
      () => Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z', data: { email: 'off' } }),
    );
    queue.add(SHOP, { ...change('a'), emailed: 'the invoice for order 1' });
    queue.add(SHOP, { ...change('b'), emailed: 'the invoice for order 2' });
    await flush();
    expect(notices).toEqual([]);
  });

  it('sends changes one at a time, in order, and empties when done', async () => {
    const { queue, sent } = setup();
    const settled: string[] = [];
    queue.onSettled((shop) => settled.push(shop));
    queue.add(SHOP, change('first'));
    queue.add(SHOP, change('second'));
    await flush();
    expect(sent.map((s) => (s.payload as { label: string }).label)).toEqual(['first', 'second']);
    expect(queue.status(SHOP)).toMatchObject({ phase: 'idle', pending: [], failed: [] });
    expect(settled).toEqual([SHOP]);
  });

  it('keeps changes on the device while offline and sends them when back online', async () => {
    const { queue, sent, setOnline } = setup();
    setOnline(false);
    queue.add(SHOP, change('offline edit'));
    await flush();
    expect(sent).toEqual([]);
    expect(queue.status(SHOP).phase).toBe('offline');

    // A fresh copy of the app (closing and reopening) still finds the change.
    const reopened = setup();
    expect(reopened.queue.status(SHOP).pending.map((c) => c.label)).toEqual(['offline edit']);
    reopened.queue.resume(SHOP);
    await flush();
    expect(reopened.sent).toHaveLength(1);
    expect(reopened.queue.status(SHOP).pending).toEqual([]);
  });

  it('tries again after a passing problem, then lists the change as not saved', async () => {
    const { queue, sent, answers, sleeps } = setup();
    for (let i = 0; i <= RETRY_DELAYS_MS.length; i += 1) answers.push(() => Promise.reject(new ApiError('SERVER')));
    queue.add(SHOP, change('Rename tag'));
    queue.add(SHOP, change('Next change', ['tags:t2']));
    await flush();
    expect(sleeps).toEqual([...RETRY_DELAYS_MS]);
    expect(sent).toHaveLength(RETRY_DELAYS_MS.length + 2);
    const { failed, pending } = queue.status(SHOP);
    expect(pending).toEqual([]);
    expect(failed).toMatchObject([{ label: 'Rename tag', canRetry: true }]);

    queue.retry(SHOP, failed[0]?.id ?? '');
    await flush();
    expect(queue.status(SHOP).failed).toEqual([]);
  });

  it('does not retry a refused change, and keeps the script’s explanation', async () => {
    const { queue, sent, answers } = setup();
    answers.push(() => Promise.reject(new ApiError('CONFLICT', 'This was changed somewhere else after you opened it.')));
    queue.add(SHOP, change('Rename tag'));
    await flush();
    expect(sent).toHaveLength(1);
    expect(queue.status(SHOP).failed).toMatchObject([
      { label: 'Rename tag', canRetry: false, message: 'This was changed somewhere else after you opened it.' },
    ]);
    queue.discard(SHOP, queue.status(SHOP).failed[0]?.id ?? '');
    expect(queue.status(SHOP).failed).toEqual([]);
  });

  it('lists a change the shop answered with warnings instead of saving', async () => {
    const { queue, answers } = setup();
    answers.push(() => Promise.resolve({ serverTime: '2026-05-01T10:00:00.000Z', data: { saved: false, warnings: ['Sourdough is sold out that day.'] } }));
    queue.add(SHOP, change('Edit order 12'));
    await flush();
    expect(queue.status(SHOP).failed).toMatchObject([{ label: 'Edit order 12', canRetry: false, message: 'Sourdough is sold out that day.' }]);
  });

  it('stops and keeps the changes when the sign-in has ended', async () => {
    const { queue, answers } = setup();
    answers.push(() => Promise.reject(new ApiError('UNAUTHORIZED')));
    queue.add(SHOP, change('Rename tag'));
    await flush();
    expect(queue.status(SHOP).phase).toBe('paused');
    expect(queue.status(SHOP).pending).toHaveLength(1);
    expect(readSessionToken(SHOP)).toBeNull();
  });

  it('sends when the item was read, moved forward by this device’s own saved changes', async () => {
    const { queue, sent, answers } = setup();
    answers.push(() => Promise.resolve({ serverTime: '2026-05-01T10:05:00.000Z' }));
    queue.add(SHOP, { ...change('first'), readAt: Date.parse('2026-05-01T09:00:00.000Z') });
    queue.add(SHOP, { ...change('second'), readAt: Date.parse('2026-05-01T09:00:00.000Z') });
    queue.add(SHOP, { ...change('other item', ['tags:t9']), readAt: Date.parse('2026-05-01T09:00:00.000Z') });
    await flush();
    expect(sent.map((s) => s.seenAt)).toEqual([
      '2026-05-01T09:00:00.000Z',
      '2026-05-01T10:05:00.000Z',
      '2026-05-01T09:00:00.000Z',
    ]);
  });

  it('lets only one open tab send', async () => {
    const tabA = setup({ randomId: () => `a${Math.random()}` });
    let checkAgain: () => void = () => {};
    const tabB = setup({ randomId: () => `b${Math.random()}`, sleep: () => new Promise((resolve) => (checkAgain = () => resolve())) });
    let release: () => void = () => {};
    tabA.answers.push(() => new Promise((resolve) => (release = () => resolve({ serverTime: '2026-05-01T10:00:00.000Z' }))));
    tabA.queue.add(SHOP, change('from tab A'));
    tabB.queue.add(SHOP, change('from tab B'));
    await flush();
    expect(tabB.queue.status(SHOP).phase).toBe('elsewhere');
    release();
    await flush();
    checkAgain();
    await flush();
    expect(tabA.sent).toHaveLength(2);
    expect(tabB.sent).toHaveLength(0);
    expect(tabB.queue.status(SHOP).pending).toEqual([]);
  });

  it('lets a screen wait until its changes are sent before it reloads', async () => {
    const { queue, answers } = setup();
    let release: () => void = () => {};
    answers.push(() => new Promise((resolve) => (release = () => resolve({ serverTime: '2026-05-01T10:00:00.000Z' }))));
    queue.add(SHOP, change('slow'));
    let waited = false;
    const wait = queue.waitUntilSent(SHOP).then(() => (waited = true));
    await flush();
    expect(waited).toBe(false);
    release();
    await wait;
    expect(waited).toBe(true);
  });

  it('sends a waiting photo in place of its key, and lets it go only once it saved (D-215)', async () => {
    const kept = new Map([['p1', '/9j/one'], ['p2', '/9j/two']]);
    const photos = { read: (key: string) => Promise.resolve(kept.get(key) ?? null), remove: (key: string) => Promise.resolve(void kept.delete(key)) };
    const { queue, sent, answers } = setup({ photos });
    answers.push(() => Promise.reject(new ApiError('BAD_REQUEST', 'That good was deleted.')));
    queue.add(SHOP, { action: 'goods.addImage', payload: { goodId: 'g1', photoKey: 'p1' }, label: 'Add a photo', items: ['goods:g1'] });
    queue.add(SHOP, { action: 'goods.addImage', payload: { goodId: 'g1', photoKey: 'p2' }, label: 'Add a photo', items: ['goods:g1'] });
    await flush();
    await flush();
    expect(sent.map((item) => item.payload)).toEqual([{ goodId: 'g1', image: '/9j/one' }, { goodId: 'g1', image: '/9j/two' }]);
    expect([...kept.keys()]).toEqual(['p1']);
    queue.discard(SHOP, queue.status(SHOP).failed[0]?.id ?? '');
    await flush();
    expect(kept.size).toBe(0);
  });

  it('says so when a waiting photo is no longer on the device, without sending it', async () => {
    const photos = { read: () => Promise.resolve(null), remove: () => Promise.resolve() };
    const { queue, sent } = setup({ photos });
    queue.add(SHOP, { action: 'drops.uploadPhoto', payload: { dropId: 'd1', photoKey: 'gone' }, label: 'Add the drop photo', items: ['drops:d1'] });
    await flush();
    expect(sent).toEqual([]);
    expect(queue.status(SHOP).failed).toMatchObject([{ message: 'This photo is no longer on this device. Add it again.', canRetry: false }]);
  });

  it('forgets everything on sign-out', () => {
    const { queue, setOnline } = setup();
    setOnline(false);
    queue.add(SHOP, change('unsent'));
    queue.clear(SHOP);
    expect(queue.status(SHOP).pending).toEqual([]);
  });
});
