import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ok, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { saveQueue } from '../sync/saveQueue';
import { adminCall } from './authApi';
import { clearSessionToken, saveSessionToken } from './session';

const SHOP = 'AKfycbTEST_SHOP_ID_1234567890';

afterEach(() => {
  vi.restoreAllMocks();
  clearSessionToken(SHOP);
});

describe('adminCall and the save list (D-215)', () => {
  it('sends a change, like a photo for a good added a moment ago, only after the save list has sent what came first', async () => {
    saveSessionToken(SHOP, SESSION_TOKEN);
    stubShop({ 'goods.addImage': ok({}), 'auth.logout': ok({}) });
    const wait = vi.spyOn(saveQueue, 'waitUntilSent').mockResolvedValue();
    await adminCall(SHOP, 'goods.addImage', { schema: z.unknown(), payload: {} });
    expect(wait).toHaveBeenCalledWith(SHOP);
    wait.mockClear();
    // Signing out doesn't wait behind changes that can't be sent.
    await adminCall(SHOP, 'auth.logout', { schema: z.unknown() });
    expect(wait).not.toHaveBeenCalled();
  });
});
