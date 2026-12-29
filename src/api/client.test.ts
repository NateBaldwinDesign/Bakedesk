import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, callShop, fetchPublishedMenu, firebaseRenew, firebaseSignUp, firestoreChangedSince, firestoreGet, friendlyError, onShopAnswer, ping, refreshAppFile } from './client';
import { publishedMenuBody } from '../logic/publishedMenu';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const okEnvelope = (data: unknown) => ({ ok: true, data, version: '0.1.0', serverTime: '2026-11-24T12:00:00Z' });

describe('callShop', () => {
  it('posts the envelope as plain text to the shop URL and returns validated data', async () => {
    const fetchImpl = vi.fn(async () => json(okEnvelope({ shopName: 'Crumb & Co', scriptVersion: '0.1.0', setupComplete: true })));
    const result = await ping(SHOP, { fetchImpl, token: 'secret' });

    expect(result).toEqual({
      data: { shopName: 'Crumb & Co', scriptVersion: '0.1.0', setupComplete: true },
      version: '0.1.0',
      serverTime: '2026-11-24T12:00:00Z',
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://script.google.com/macros/s/${SHOP}/exec`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain;charset=utf-8' });
    expect(JSON.parse(init.body as string)).toEqual({ action: 'ping', token: 'secret' });
  });

  it('asks the browser to finish sending only when told to (D-188)', async () => {
    const fetchImpl = vi.fn(async () => json(okEnvelope({})));
    await callShop(SHOP, 'invoice.markSent', { schema: z.unknown(), fetchImpl, keepalive: true });
    await callShop(SHOP, 'invoice.get', { schema: z.unknown(), fetchImpl });
    const inits = fetchImpl.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1]);
    expect(inits[0]?.keepalive).toBe(true);
    expect(inits[1]).not.toHaveProperty('keepalive');
  });

  it('turns a shop error into an ApiError with its code', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Session expired' }, version: '0.1.0' }),
    );
    const error = await callShop(SHOP, 'orders.list', { schema: z.unknown(), fetchImpl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'UNAUTHORIZED', message: 'Session expired', friendly: 'Please sign in again.' });
  });

  it.each([
    ['the network fails', async () => Promise.reject(new TypeError('Failed to fetch')), 'NETWORK'],
    ['the reply is not JSON', async () => new Response('<html>Sign in</html>'), 'BAD_RESPONSE'],
    ['the reply is an error page', async () => new Response('oops', { status: 500 }), 'SERVER'],
    ['the reply is not an envelope', async () => json({ hello: 'world' }), 'BAD_RESPONSE'],
    ['the data has the wrong shape', async () => json(okEnvelope({ shopName: 42 })), 'BAD_RESPONSE'],
  ])('reports %s', async (_name, fetchImpl, code) => {
    const error = await ping(SHOP, { fetchImpl: vi.fn(fetchImpl) as typeof fetch }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code });
  });

  it('never calls a URL that is not a shop', async () => {
    const fetchImpl = vi.fn();
    await expect(ping('https://example.com', { fetchImpl })).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('onShopAnswer (D-114)', () => {
  const call = (action: string, reply: unknown, token?: string) =>
    callShop(SHOP, action, { schema: z.unknown(), token, fetchImpl: vi.fn(async () => json(reply)) }).catch(() => undefined);

  it('hears signed-in calls before the caller gets the answer', async () => {
    const heard: string[] = [];
    const stop = onShopAnswer((answer) => heard.push(answer.action));
    const seenWhenAnswered = await callShop(SHOP, 'goods.save', {
      schema: z.unknown(),
      token: 'secret',
      fetchImpl: vi.fn(async () => json(okEnvelope({}))),
    }).then(() => heard.length);
    await call('orders.setStatus', okEnvelope({}), 'secret');
    stop();
    await call('goods.save', okEnvelope({}), 'secret');
    expect(seenWhenAnswered).toBe(1);
    expect(heard).toEqual(['goods.save', 'orders.setStatus']);
  });

  it('stays quiet for failed calls and calls without a session', async () => {
    const listener = vi.fn();
    const stop = onShopAnswer(listener);
    await call('goods.save', { ok: false, error: { code: 'CONFLICT', message: 'x' }, version: '0.1.0' }, 'secret');
    await call('order.submit', okEnvelope({}));
    stop();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('friendlyError', () => {
  it('gives plain-English messages', () => {
    expect(friendlyError(new ApiError('NETWORK'))).toMatch(/check your connection/i);
    expect(friendlyError(new Error('boom'))).toMatch(/try again/i);
  });
});

describe('fetchPublishedMenu (STORE-FAST-01)', () => {
  const schema = z.object({ name: z.string() });
  const answer = (body: string, status = 200) => vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
  const at = new Date('2026-12-04T17:00:00Z');

  it('reads the published copy from the one Firestore address, without cookies', async () => {
    const fetchImpl = answer(JSON.stringify({ name: 'x', ...JSON.parse(publishedMenuBody('{"name":"Annathan"}', at)) }));
    await expect(fetchPublishedMenu('bakedesk-374e2', schema, { fetchImpl })).resolves.toEqual({
      publishedAt: at.getTime(),
      data: { name: 'Annathan' },
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/bakedesk-374e2/databases/(default)/documents/storefront/current',
      expect.objectContaining({ credentials: 'omit' }),
    );
  });

  it.each([
    ['a missing copy', answer('{"error":{}}', 404)],
    ['a copy in the wrong shape', answer(publishedMenuBody('{"name":5}', at))],
    ['broken JSON inside', answer(publishedMenuBody('{', at))],
    ['no connection', vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch],
  ])('gives null for %s', async (_name, fetchImpl) => {
    await expect(fetchPublishedMenu('bakedesk-374e2', schema, { fetchImpl })).resolves.toBeNull();
  });

  it('never calls anything for a bad project ID', async () => {
    const fetchImpl = answer('{}');
    await expect(fetchPublishedMenu('evil.example/x', schema, { fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('firebaseSignUp (FB-04)', () => {
  const KEY = `AIza${'B'.repeat(35)}`;

  it('makes an anonymous Firebase sign-in at Google’s address and keeps only the ID and renewal key', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ localId: 'uidA1', refreshToken: 'renew-me', idToken: 'short-lived', expiresIn: '3600' }),
    ) as unknown as typeof fetch;
    await expect(firebaseSignUp(KEY, { fetchImpl })).resolves.toEqual({ uid: 'uidA1', refreshToken: 'renew-me' });
    expect(fetchImpl).toHaveBeenCalledWith(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`,
      expect.objectContaining({ method: 'POST', credentials: 'omit', body: '{"returnSecureToken":true}' }),
    );
  });

  it.each([
    ['a refusal', json({ error: { message: 'ADMIN_ONLY_OPERATION' } }, 400), 'BAD_RESPONSE'],
    ['an answer in the wrong shape', json({ localId: 'a.b', refreshToken: 'x' }), 'BAD_RESPONSE'],
  ])('throws for %s', async (_name, response, code) => {
    const fetchImpl = vi.fn(async () => response) as unknown as typeof fetch;
    await expect(firebaseSignUp(KEY, { fetchImpl })).rejects.toMatchObject({ code });
  });

  it('never calls anything for a bad key', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    await expect(firebaseSignUp('AIza&x=y', { fetchImpl })).rejects.toBeInstanceOf(ApiError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('firebaseRenew (FB-05)', () => {
  const KEY = `AIza${'B'.repeat(35)}`;

  it('trades the renewal key for a short pass at Google’s address', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ id_token: 'pass', refresh_token: 'renew-2', expires_in: '3600', user_id: 'uidA1' }),
    ) as unknown as typeof fetch;
    await expect(firebaseRenew(KEY, 'renew-1', { fetchImpl })).resolves.toEqual({
      uid: 'uidA1',
      idToken: 'pass',
      refreshToken: 'renew-2',
      expiresInSeconds: 3600,
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      `https://securetoken.googleapis.com/v1/token?key=${KEY}`,
      expect.objectContaining({ method: 'POST', credentials: 'omit', body: 'grant_type=refresh_token&refresh_token=renew-1' }),
    );
  });

  it.each([
    ['a refused key', json({ error: { message: 'TOKEN_EXPIRED' } }, 400), 'FORBIDDEN'],
    ['an answer in the wrong shape', json({ id_token: 'pass' }), 'BAD_RESPONSE'],
  ])('throws for %s', async (_name, response, code) => {
    const fetchImpl = vi.fn(async () => response) as unknown as typeof fetch;
    await expect(firebaseRenew(KEY, 'renew-1', { fetchImpl })).rejects.toMatchObject({ code });
  });
});

describe('firestoreGet (FB-05)', () => {
  const DOCS = 'projects/bakedesk-test/databases/(default)/documents/';

  it('reads with the pass and answers in the order asked, null for a missing document', async () => {
    const fetchImpl = vi.fn(async () =>
      json([
        { missing: `${DOCS}shops/main/tabs/Goods` },
        { found: { name: `${DOCS}shops/main/meta/changes`, fields: { Orders: { integerValue: '3' } }, updateTime: 't1' } },
      ]),
    ) as unknown as typeof fetch;
    const docs = await firestoreGet('bakedesk-test', 'pass', ['shops/main/meta/changes', 'shops/main/tabs/Goods'], { fetchImpl });
    expect(docs).toEqual([{ fields: { Orders: { integerValue: '3' } }, updateTime: 't1' }, null]);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/bakedesk-test/databases/(default)/documents:batchGet',
      expect.objectContaining({ credentials: 'omit', headers: expect.objectContaining({ Authorization: 'Bearer pass' }) }),
    );
  });

  it.each([
    [403, 'FORBIDDEN'],
    [429, 'RATE_LIMITED'],
    [500, 'SERVER'],
  ])('turns HTTP %i into %s', async (status, code) => {
    const fetchImpl = vi.fn(async () => json({}, status)) as unknown as typeof fetch;
    await expect(firestoreGet('bakedesk-test', 'pass', ['shops/main/meta/changes'], { fetchImpl })).rejects.toMatchObject({ code });
  });
});

describe('firestoreChangedSince (FB-08 step 3)', () => {
  const DOCS = 'projects/bakedesk-test/databases/(default)/documents/';
  const doc = (id: string, at: string) => ({
    document: { name: `${DOCS}shops/main/orders/${id}`, fields: { changedAt: { timestampValue: at } }, updateTime: at },
    readTime: at,
  });

  it('asks read-only for records changed after a time, page by page, oldest first', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json([doc('ord_a', '2026-12-27T10:00:00Z'), doc('ord_b', '2026-12-27T11:00:00Z')]))
      .mockResolvedValueOnce(json([{ readTime: 'x' }])) as unknown as typeof fetch;
    const docs = await firestoreChangedSince('bakedesk-test', 'pass', 'shops/main', 'orders', '2026-12-27T09:00:00Z', { fetchImpl, pageSize: 2 });
    expect(docs.map((found) => found.id)).toEqual(['ord_a', 'ord_b']);
    const calls = (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls;
    expect(calls[0]?.[0]).toBe('https://firestore.googleapis.com/v1/projects/bakedesk-test/databases/(default)/documents/shops/main:runQuery');
    expect(calls[0]?.[1]).toMatchObject({ method: 'POST', credentials: 'omit', headers: expect.objectContaining({ Authorization: 'Bearer pass' }) });
    const first = JSON.parse(calls[0]?.[1].body as string) as { structuredQuery: Record<string, unknown> };
    expect(first.structuredQuery).toMatchObject({
      from: [{ collectionId: 'orders' }],
      where: { fieldFilter: { field: { fieldPath: 'changedAt' }, op: 'GREATER_THAN', value: { timestampValue: '2026-12-27T09:00:00Z' } } },
      limit: 2,
    });
    const second = JSON.parse(calls[1]?.[1].body as string) as { structuredQuery: { startAt: unknown } };
    expect(second.structuredQuery.startAt).toEqual({
      values: [{ timestampValue: '2026-12-27T11:00:00Z' }, { referenceValue: `${DOCS}shops/main/orders/ord_b` }],
      before: false,
    });
  });

  it('refuses anything but a plain collection name and turns refusals into FORBIDDEN', async () => {
    const fetchImpl = vi.fn(async () => json({}, 403)) as unknown as typeof fetch;
    await expect(firestoreChangedSince('bakedesk-test', 'pass', 'shops/main', '../x', '1970-01-01T00:00:00Z', { fetchImpl })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(firestoreChangedSince('bakedesk-test', 'pass', 'shops/main', 'orders', '1970-01-01T00:00:00Z', { fetchImpl })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('refreshAppFile (FIX-LOAD-01)', () => {
  const url = 'https://shop.example.com/assets/StorefrontScreen-abc.js';

  it('drops the service worker’s copies and fetches the file past the browser’s copy', async () => {
    const deleted: string[] = [];
    const cacheStorage = {
      keys: async () => ['workbox-precache', 'app-files'],
      open: async (name: string) => ({ delete: async (key: string) => (deleted.push(`${name} ${key}`), true) }),
    } as unknown as CacheStorage;
    const fetchImpl = vi.fn(async () => new Response('ok', { headers: { 'content-type': 'application/javascript' } }));
    await expect(refreshAppFile(url, { fetchImpl, cacheStorage, waits: [] })).resolves.toBe(true);
    expect(deleted).toEqual([`workbox-precache ${url}`, `app-files ${url}`]);
    expect(fetchImpl).toHaveBeenCalledWith(url, { cache: 'reload', credentials: 'same-origin' });
  });

  it('never fails, even offline', async () => {
    const cacheStorage = { keys: async () => { throw new Error('no'); } } as unknown as CacheStorage;
    const fetchImpl = vi.fn(async () => { throw new TypeError('offline'); });
    await expect(refreshAppFile(url, { fetchImpl, cacheStorage, waits: [] })).resolves.toBe(false);
  });

  it('waits and tries again while a just-updated site hasn’t got the file everywhere yet (LOAD-02)', async () => {
    const replies = [
      new Response('missing', { status: 404 }),
      new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }),
      new Response('ok', { headers: { 'content-type': 'application/javascript' } }),
    ];
    const fetchImpl = vi.fn(async () => replies.shift()!);
    const slept: number[] = [];
    const sleep = async (ms: number) => void slept.push(ms);
    await expect(refreshAppFile(url, { fetchImpl, cacheStorage: undefined, waits: [1, 2, 3], sleep })).resolves.toBe(true);
    expect(slept).toEqual([1, 2]);
  });

  it('gives up after the last wait', async () => {
    const fetchImpl = vi.fn(async () => new Response('missing', { status: 404 }));
    const sleep = async () => undefined;
    await expect(refreshAppFile(url, { fetchImpl, cacheStorage: undefined, waits: [1, 2], sleep })).resolves.toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
