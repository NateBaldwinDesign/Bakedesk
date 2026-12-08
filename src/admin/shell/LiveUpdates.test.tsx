import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { notifications } from '@mantine/notifications';
import { AppProviders, createQueryClient } from '../../AppProviders';
import { callShop } from '../../api/client';
import { z } from 'zod';
import { showSaved } from '../../components/savedToast';
import { saveQueue, type EmailProblemNotice } from '../sync/saveQueue';
import { LiveUpdates } from './LiveUpdates';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const OTHER_SHOP = `AKfycb${'b'.repeat(60)}`;

/** Each storefront check waits for the next answer the test hands out. */
const checks: Array<Promise<unknown>> = [];
const storefrontCalls = vi.fn();
const okReply = () =>
  new Response(JSON.stringify({ ok: true, data: {}, version: '0.1.0', serverTime: '2026-11-24T12:00:00Z' }));
const save = (action: string, shopId = SHOP) =>
  act(() => callShop(shopId, action, { schema: z.unknown(), token: 'secret', fetchImpl: vi.fn(async () => okReply()) }));

function deferred() {
  let resolve: (value: unknown) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function stubStorefront(...answers: Array<Promise<unknown>>) {
  checks.push(...answers);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(init.body as string)).toMatchObject({ action: 'storefront.get' });
      storefrontCalls();
      await checks.shift();
      return okReply();
    }),
  );
}

function renderApp(colorScheme: 'light' | 'dark' = 'light') {
  const queryClient = createQueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <AppProviders shopId={SHOP} queryClient={queryClient} forceColorScheme={colorScheme}>
      <LiveUpdates shopId={SHOP} />
    </AppProviders>,
  );
  return { invalidate };
}

beforeEach(() => {
  notifications.clean();
  checks.length = 0;
  storefrontCalls.mockReset();
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LiveUpdates (D-114)', () => {
  it.each(['light', 'dark'] as const)(
    'reloads data after a storefront save and says when the storefront is up to date, in %s mode',
    async (colorScheme) => {
      const check = deferred();
      stubStorefront(check.promise);
      const { invalidate } = renderApp(colorScheme);

      await save('goods.save');
      act(() => showSaved('Lemon tart saved'));
      expect(invalidate).toHaveBeenCalled();
      expect(await screen.findByText('Lemon tart saved')).toBeInTheDocument();
      expect(screen.getByText('Updating your storefront…')).toBeInTheDocument();
      expect(Object.keys(window.localStorage).some((key) => key.endsWith('shop-changed'))).toBe(true);

      await act(async () => check.resolve({}));
      expect(await screen.findByText('Your storefront is up to date.')).toBeInTheDocument();
      expect(screen.getByText('Lemon tart saved')).toBeInTheDocument();
    },
  );

  it('keeps one toast and waits for the newest save when the baker saves again', async () => {
    const first = deferred();
    const second = deferred();
    stubStorefront(first.promise, second.promise);
    renderApp();

    await save('goods.save');
    await save('categories.save');
    expect(await screen.findByText('Updating your storefront…')).toBeInTheDocument();
    await act(async () => first.resolve({}));
    expect(screen.getByText('Updating your storefront…')).toBeInTheDocument();
    expect(screen.queryByText('Your storefront is up to date.')).not.toBeInTheDocument();

    await act(async () => second.resolve({}));
    expect(await screen.findByText('Your storefront is up to date.')).toBeInTheDocument();
    expect(screen.getAllByText('Saved')).toHaveLength(1);
  });

  it('says the storefront will catch up when it can’t check', async () => {
    stubStorefront(Promise.reject(new Error('offline')));
    renderApp();
    await save('drops.save');
    expect(await screen.findByText('Your storefront will show it the next time it loads.')).toBeInTheDocument();
  });

  it('shows only the screen’s message for admin-only saves', async () => {
    const { invalidate } = renderApp();
    await save('orders.setStatus');
    expect(invalidate).toHaveBeenCalled();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    act(() => showSaved('Status saved'));
    expect(await screen.findByText('Status saved')).toBeInTheDocument();
    expect(screen.queryByText(/storefront/)).not.toBeInTheDocument();
    expect(storefrontCalls).not.toHaveBeenCalled();
  });

  it('ignores reads and other shops', async () => {
    const { invalidate } = renderApp();
    await save('goods.list');
    await save('goods.save', OTHER_SHOP);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('reloads data when another tab saves', () => {
    const { invalidate } = renderApp();
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: `bakedesk:shop-changed`,
          newValue: '123',
          storageArea: window.localStorage,
        }),
      );
    });
    expect(invalidate).toHaveBeenCalled();
  });

  it('waits for the save list to finish before it reloads (D-134)', async () => {
    const { invalidate } = renderApp();
    await act(() =>
      callShop(SHOP, 'messages.answer', { schema: z.unknown(), token: 'secret', background: true, fetchImpl: vi.fn(async () => okReply()) }),
    );
    expect(invalidate).not.toHaveBeenCalled();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    expect(Object.keys(window.localStorage).some((key) => key.endsWith('shop-changed'))).toBe(true);
  });
});

describe('email problems on the save list (D-188)', () => {
  it.each(['light', 'dark'] as const)('shows a warning that stays until closed, in %s mode', async (colorScheme) => {
    stubStorefront();
    let hear: (notice: EmailProblemNotice) => void = () => {};
    vi.spyOn(saveQueue, 'onEmailProblem').mockImplementation((listener) => {
      hear = listener;
      return () => {};
    });
    renderApp(colorScheme);

    act(() => hear({ shopId: OTHER_SHOP, emailed: 'the invoice for order 2026-0001', problem: 'failed' }));
    act(() => hear({ shopId: SHOP, emailed: 'a receipt for order 2026-0008', problem: 'limit' }));
    expect(await screen.findByText('Email didn’t go out')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The change saved, but Gmail’s daily email limit is reached, so a receipt for order 2026-0008 wasn’t emailed. Try Text the link instead.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/order 2026-0001/)).not.toBeInTheDocument();
  });
});
