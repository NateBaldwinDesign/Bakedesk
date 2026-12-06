import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkThisDevice } from './firebaseDevice';
import { clearSessionToken, readFirebaseDevice, saveSessionToken } from './session';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const TOKEN = 't'.repeat(43);

function deps(linked = true) {
  return {
    signUp: vi.fn(async () => ({ uid: 'uidA1', refreshToken: 'renew-me' })),
    link: vi.fn<(uid: string) => Promise<{ linked: boolean }>>(async () => ({ linked })),
  };
}

describe('linkThisDevice (FB-04)', () => {
  beforeEach(() => saveSessionToken(SHOP, TOKEN));
  afterEach(() => clearSessionToken(SHOP));

  it('signs in to Firebase once, asks the shop to list it, and remembers that for this session', async () => {
    const first = deps();
    await expect(linkThisDevice(SHOP, TOKEN, first)).resolves.toBe('linked');
    expect(first.link).toHaveBeenCalledWith('uidA1');
    expect(readFirebaseDevice(SHOP)).toMatchObject({ uid: 'uidA1', refreshToken: 'renew-me' });

    const again = deps();
    await expect(linkThisDevice(SHOP, TOKEN, again)).resolves.toBe('already');
    expect(again.signUp).not.toHaveBeenCalled();
    expect(again.link).not.toHaveBeenCalled();
  });

  it('keeps the same Firebase sign-in for a new session, and lists it again', async () => {
    await linkThisDevice(SHOP, TOKEN, deps());
    const next = 'n'.repeat(43);
    saveSessionToken(SHOP, next);
    const later = deps();
    await expect(linkThisDevice(SHOP, next, later)).resolves.toBe('linked');
    expect(later.signUp).not.toHaveBeenCalled();
    expect(later.link).toHaveBeenCalledWith('uidA1');
  });

  it('asks again next time when the shop hasn’t set up Firebase', async () => {
    await expect(linkThisDevice(SHOP, TOKEN, deps(false))).resolves.toBe('off');
    expect(readFirebaseDevice(SHOP)?.linkedFor).toBeUndefined();
  });

  it('signing out forgets the Firebase sign-in', async () => {
    await linkThisDevice(SHOP, TOKEN, deps());
    clearSessionToken(SHOP);
    expect(readFirebaseDevice(SHOP)).toBeNull();
  });

  it('saves nothing if the device signed out while it was asking', async () => {
    const slow = deps();
    slow.link.mockImplementation(async () => {
      clearSessionToken(SHOP);
      return { linked: true };
    });
    await linkThisDevice(SHOP, TOKEN, slow);
    expect(readFirebaseDevice(SHOP)).toBeNull();
  });
});
