import { describe, expect, it } from 'vitest';
import { apiResponseSchema, pingDataSchema } from '../../src/logic/contracts';
import { SCRIPT_VERSION, ShopError, handleGet, handleRequest, type ShopEnv } from './Main';

const env: ShopEnv = {
  shopName: () => 'Crumb & Co',
  setupComplete: () => false,
  now: () => new Date('2026-11-24T12:00:00Z'),
};

describe('handleRequest', () => {
  it('answers ping with the script version and shop name', () => {
    const reply = handleRequest(JSON.stringify({ action: 'ping' }), env);
    expect(reply).toEqual({
      ok: true,
      data: { scriptVersion: SCRIPT_VERSION, shopName: 'Crumb & Co', setupComplete: false },
      version: SCRIPT_VERSION,
      serverTime: '2026-11-24T12:00:00.000Z',
    });
    expect(apiResponseSchema.parse(reply)).toBeTruthy();
    expect(pingDataSchema.parse(reply.ok && reply.data)).toBeTruthy();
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
    const broken = (error: Error): ShopEnv => ({ ...env, shopName: () => { throw error; } });
    const ping = JSON.stringify({ action: 'ping' });
    expect(handleRequest(ping, broken(new ShopError('FORBIDDEN', 'Not yours')))).toMatchObject({
      error: { code: 'FORBIDDEN', message: 'Not yours' },
    });
    expect(handleRequest(ping, broken(new Error('Sheet id 123 missing')))).toMatchObject({
      error: { code: 'SERVER', message: 'Something went wrong in the shop script.' },
    });
  });
});

describe('handleGet', () => {
  it('allows only ping', () => {
    expect(handleGet('ping', env)).toMatchObject({ ok: true });
    expect(handleGet('orders.list', env)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(handleGet(undefined, env)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });
});
