import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkForUpdate, rememberRegistration } from './updateCheck';

const registration = (changes: { update?: () => Promise<unknown>; found?: boolean } = {}) => {
  const fake = { installing: null as object | null, waiting: null as object | null, update: vi.fn() };
  fake.update.mockImplementation(async () => {
    await changes.update?.();
    if (changes.found) fake.installing = {};
  });
  return fake as unknown as ServiceWorkerRegistration;
};

afterEach(() => {
  rememberRegistration(undefined);
  vi.restoreAllMocks();
});

describe('checkForUpdate', () => {
  it('says so when the app has no service worker (for example in a plain browser tab during development)', async () => {
    expect(await checkForUpdate()).toBe('unavailable');
  });

  it('asks for the newest version and reports whether one is on its way', async () => {
    const none = registration();
    rememberRegistration(none);
    expect(await checkForUpdate()).toBe('latest');
    expect(none.update).toHaveBeenCalled();

    rememberRegistration(registration({ found: true }));
    expect(await checkForUpdate()).toBe('updating');
  });

  it('reports offline when the check can’t reach the site', async () => {
    rememberRegistration(registration({ update: () => Promise.reject(new TypeError('Failed to fetch')) }));
    expect(await checkForUpdate()).toBe('offline');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await checkForUpdate()).toBe('offline');
  });

  it('finishes an in-flight check safely if the app unmounts', async () => {
    let finish = () => {};
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    rememberRegistration(registration({ update: () => pending }));
    const result = checkForUpdate();
    rememberRegistration(undefined);
    finish();
    expect(await result).toBe('latest');
  });
});
