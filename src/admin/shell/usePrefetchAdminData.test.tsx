import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { usePrefetchAdminData } from './usePrefetchAdminData';

const { adminCall } = vi.hoisted(() => ({ adminCall: vi.fn() }));
vi.mock('../auth/authApi', async (importOriginal) => ({ ...(await importOriginal<object>()), adminCall }));

const setOnline = (online: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);

function renderPrefetch(ready: boolean) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...renderHook(({ on }) => usePrefetchAdminData('shop-1', on), { wrapper, initialProps: { on: ready } }) };
}

beforeEach(() => {
  adminCall.mockImplementation(async () => ({ data: {} }));
  vi.stubGlobal('requestIdleCallback', (run: () => void) => window.setTimeout(run, 0));
  vi.stubGlobal('cancelIdleCallback', (handle: number) => window.clearTimeout(handle));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  adminCall.mockReset();
});

const actions = () => adminCall.mock.calls.map(([, action]) => action as string);

describe('usePrefetchAdminData', () => {
  it('loads each main list once, in order, after the first data arrives', async () => {
    setOnline(true);
    const { rerender } = renderPrefetch(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(adminCall).not.toHaveBeenCalled();

    rerender({ on: true });
    await waitFor(() => expect(actions()).toHaveLength(5), { timeout: 5000 });
    // The main tabs changed to Drops, Farmstand, Goods, Inbox and Settings (NAV-DROPS-01).
    expect(actions()).toEqual(['drops.list', 'orders.list', 'goods.list', 'messages.list', 'faq.list']);
    expect(adminCall.mock.calls[1]?.[2]).toMatchObject({ payload: { view: 'requests', search: '' } });
  });

  it('skips a list that is already loaded and fresh', async () => {
    setOnline(true);
    const { queryClient, rerender } = renderPrefetch(false);
    queryClient.setQueryData(['goods', 'shop-1'], { goods: [], ingredients: [], categories: [] });
    rerender({ on: true });
    await waitFor(() => expect(actions()).toHaveLength(4), { timeout: 5000 });
    expect(actions()).not.toContain('goods.list');
  });

  it('does nothing while offline', async () => {
    setOnline(false);
    renderPrefetch(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(adminCall).not.toHaveBeenCalled();
  });
});

describe('SCREEN_CODE', () => {
  it('covers every admin screen except Appearance, so new screens are not forgotten', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
    const routed = [...read('../../routes.tsx').matchAll(/import\('\.\/admin\/([^']+)'\)/g)].map((match) => match[1]);
    const loaded = [...read('./usePrefetchAdminData.ts').matchAll(/import\('\.\.\/([^']+)'\)/g)].map((match) => match[1]);
    const missing = routed.filter((path) => path !== 'shell/AdminShell' && path !== 'settings/AppearanceScreen' && !loaded.includes(path));
    expect(missing).toEqual([]);
    expect(loaded).not.toContain('settings/AppearanceScreen');
  });
});
