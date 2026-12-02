import { describe, expect, it } from 'vitest';
import { apiResponseSchema, pingDataSchema } from '../../src/logic/contracts';
import { SCRIPT_VERSION, ShopError, handleGet, handleRequest, type ShopEnv } from './Main';
import { makeTestEnv, signedInShop } from './testEnv';

const env: ShopEnv = makeTestEnv({ now: () => new Date('2026-11-24T12:00:00Z') });

describe('handleRequest', () => {
  it('answers ping with the script version and shop name', () => {
    const reply = handleRequest(JSON.stringify({ action: 'ping' }), env);
    expect(reply).toEqual({
      ok: true,
      data: { scriptVersion: SCRIPT_VERSION, shopName: 'Your shop', setupComplete: false },
      version: SCRIPT_VERSION,
      serverTime: '2026-11-24T12:00:00.000Z',
    });
    expect(apiResponseSchema.parse(reply)).toBeTruthy();
    expect(pingDataSchema.parse(reply.ok && reply.data)).toBeTruthy();
  });

  it('answers ping with the shop name the baker saved, not the spreadsheet file name', async () => {
    const { env: shopEnv, call } = await signedInShop();
    const shopName = () => {
      const reply = handleRequest(JSON.stringify({ action: 'ping' }), shopEnv);
      return reply.ok ? pingDataSchema.parse(reply.data).shopName : reply.error.message;
    };
    expect(call('settings.save', { values: { business_name: 'Sunday Crumb' } }).ok).toBe(true);
    expect(shopName()).toBe('Sunday Crumb');
    const index = shopEnv.tabs.readRows('Settings').findIndex((row) => row.key === 'business_name');
    shopEnv.tabs.updateCells('Settings', index, { value: '  ' });
    expect(shopName()).toBe('Your shop');
  });

  it.each([
    ['a body that is not JSON', 'nope', 'BAD_REQUEST'],
    ['a body with no action', '{}', 'BAD_REQUEST'],
    ['an unknown action', JSON.stringify({ action: 'orders.deleteAll' }), 'NOT_FOUND'],
    ['an inherited object key', JSON.stringify({ action: 'toString' }), 'NOT_FOUND'],
  ])('rejects %s', (_name, body, code) => {
    const reply = handleRequest(body, env);
    expect(reply).toMatchObject({ ok: false, error: { code }, version: SCRIPT_VERSION });
    expect(apiResponseSchema.parse(reply)).toBeTruthy();
  });

  it('turns failures into envelopes without leaking details', () => {
    const broken = (error: Error): ShopEnv => ({ ...env, setupComplete: () => { throw error; } });
    const ping = JSON.stringify({ action: 'ping' });
    expect(handleRequest(ping, broken(new ShopError('FORBIDDEN', 'Not yours')))).toMatchObject({
      error: { code: 'FORBIDDEN', message: 'Not yours' },
    });
    const reply = handleRequest(ping, broken(new Error('Sheet id 123 missing')));
    expect(reply).toMatchObject({ ok: false, error: { code: 'SERVER' } });
    expect(JSON.stringify(reply)).not.toContain('Sheet id 123');
  });

  it('logs an unexpected error under a reference the owner can look up', () => {
    const logged: string[] = [];
    const broken = makeTestEnv({
      setupComplete: () => {
        throw new Error('Lock timeout');
      },
      logError: (line) => void logged.push(line),
    });
    const reply = handleRequest(JSON.stringify({ action: 'ping' }), broken);
    const message = reply.ok ? '' : reply.error.message;
    const reference = /reference ([A-Z0-9]{6})/.exec(message)?.[1];
    expect(reference).toBeDefined();
    expect(message).toContain('running showProblems in Apps Script');
    expect(logged).toEqual([expect.stringContaining(`${reference} ping: Lock timeout`)]);
  });

  it('still answers when logging itself fails', () => {
    const broken = makeTestEnv({
      setupComplete: () => {
        throw new Error('boom');
      },
      logError: () => {
        throw new Error('no logs');
      },
    });
    expect(handleRequest(JSON.stringify({ action: 'ping' }), broken)).toMatchObject({ error: { code: 'SERVER' } });
  });
});

describe('handleGet', () => {
  it('allows only ping', () => {
    expect(handleGet('ping', env)).toMatchObject({ ok: true });
    expect(handleGet('orders.list', env)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(handleGet(undefined, env)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });
});
