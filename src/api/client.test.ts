import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, callShop, friendlyError, ping } from './client';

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

describe('friendlyError', () => {
  it('gives plain-English messages', () => {
    expect(friendlyError(new ApiError('NETWORK'))).toMatch(/check your connection/i);
    expect(friendlyError(new Error('boom'))).toMatch(/try again/i);
  });
});
