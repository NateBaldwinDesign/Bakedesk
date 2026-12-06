import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { saveFirebaseDevice } from '../auth/session';
import { sha256Hex } from '../auth/sha256';

const SHOP = `AKfycb${'g'.repeat(60)}`;
const { readOnDevice } = vi.hoisted(() => ({
  readOnDevice: vi.fn(async () => ({ data: 'from device', version: 'firestore', serverTime: '' })),
}));

vi.mock('./deviceReads', () => ({ readOnDevice }));

async function gate(configured: boolean) {
  vi.resetModules();
  vi.doMock('../../config', async (actual) => ({
    ...(await actual<typeof import('../../config')>()),
    FIREBASE_PROJECT_ID: configured ? 'bakedesk-test' : '',
    FIREBASE_API_KEY: configured ? `AIza${'B'.repeat(35)}` : '',
  }));
  const { tryLocalRead } = await import('./localGate');
  return (action = 'goods.list') => tryLocalRead({ shopId: SHOP, token: 'session-token', action, schema: z.unknown() });
}

afterEach(() => {
  vi.doUnmock('../../config');
  readOnDevice.mockClear();
  localStorage.clear();
});

describe('tryLocalRead (FB-05)', () => {
  it('reads on the device only when Firebase is set up and the device is listed for this sign-in', async () => {
    saveFirebaseDevice(SHOP, { uid: 'uidA1', refreshToken: 'r', linkedFor: await sha256Hex('session-token') });
    expect(await (await gate(false))()).toBeNull();
    const read = await gate(true);
    expect(await read('settings.get')).toBeNull();
    expect(readOnDevice).not.toHaveBeenCalled();
    expect(await read()).toMatchObject({ data: 'from device' });
  });

  it('leaves it to the script for a device listed for another sign-in, or not listed', async () => {
    const read = await gate(true);
    saveFirebaseDevice(SHOP, { uid: 'uidA1', refreshToken: 'r', linkedFor: await sha256Hex('older-token') });
    expect(await read()).toBeNull();
    saveFirebaseDevice(SHOP, { uid: 'uidA1', refreshToken: 'r' });
    expect(await read()).toBeNull();
    expect(readOnDevice).not.toHaveBeenCalled();
  });
});
