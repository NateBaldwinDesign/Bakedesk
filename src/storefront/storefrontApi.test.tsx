import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createQueryClient } from '../AppProviders';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { ok } from '../../tests/fakeShop';
import { pastDropSchema, storefrontDataSchema } from '../logic/storefrontContracts';
import { publishedMenuBody } from '../logic/publishedMenu';
import {
  openDropTheme,
  PUBLISHED_CHECK_MS,
  readStorefrontCopy,
  saveStorefrontCopy,
  STOREFRONT_COPY_MAX_AGE,
  STOREFRONT_REFRESH_MS,
  storefrontKey,
  useStorefront,
} from './storefrontApi';
import { captureTestLink, readTestCode, resetTestMode, testCodeFromHash } from './testMode';
import { upgradeHashAddress } from '../legacyAddress';

/** A stand-in for the Firebase listener, so tests never connect: `send` delivers a copy, `fail` reports it can't listen. */
const live = vi.hoisted(() => ({
  send: (() => undefined) as (menu: { publishedAt: number; data: unknown }) => void,
  fail: () => undefined as void,
  stop: () => undefined as void,
}));
vi.mock('../api/publishedMenuLive', () => ({
  listenToPublishedMenu: (_projectId: string, _schema: unknown, onMenu: typeof live.send, onFail: () => void) => {
    live.send = onMenu;
    live.fail = onFail;
    return () => live.stop();
  },
}));

const SHOP = `AKfycb${'s'.repeat(60)}`;

/** A storefront saved on the device by an older version of the site, before the hero words existed. */
const olderSavedCopy = {
  shop: {
    name: 'Crumb & Co',
    tagline: '',
    announcement: '',
    paused: false,
    currency: 'USD',
    logoUrl: '',
    coverUrl: '',
    aboutText: '',
    aboutImageUrl: '',
    policiesText: '',
    contactEmail: '',
    contactPhone: '',
    socialLinks: [],
    businessDetails: '',
  },
  theme: buildShopTheme(DEFAULT_ACCENT),
  categories: [],
  goods: [],
  faq: [],
  ordering: {
    today: '2026-11-30',
    rules: { paused: false, leadTimeDays: 0, maxOrdersPerDay: null, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [],
    questions: [],
    pickupAddress: '',
    deliveryOn: false,
    termsText: '',
    termsRequired: false,
    requestsOn: true,
  },
};

describe('useStorefront', () => {
  it('fills in fields an older saved copy is missing, instead of breaking the page', async () => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } });
    client.setQueryData(storefrontKey(SHOP), olderSavedCopy);
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    const { result } = renderHook(() => useStorefront(SHOP), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.shop).toMatchObject({ heroText: '', ctaTitle: '', ctaText: '', ctaButton: '', ctaOn: true });
    expect(result.current.data?.tags).toEqual([]);
    expect(result.current.data?.farmstand).toBeNull();
    expect(result.current.data?.shop.sections).toEqual({
      upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true,
    });
  });
});

describe('the menu saved on the device (STORE-FAST-01)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const saved = () => storefrontDataSchema.parse(olderSavedCopy);
  const wrapper = ({ children }: { children: ReactNode }) => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

  it('shows the saved menu at once, then swaps in the live one and saves it', async () => {
    saveStorefrontCopy(SHOP, saved(), Date.now() - 60_000);
    let answer: (reply: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const { result } = renderHook(() => useStorefront(SHOP), { wrapper });

    expect(result.current.isPending).toBe(false);
    expect(result.current.data?.shop.name).toBe('Crumb & Co');
    expect(result.current.liveChecked).toBe(false);

    const live = { ...olderSavedCopy, shop: { ...olderSavedCopy.shop, name: 'Crumb & Co Bakery' } };
    answer(Response.json({ ...ok(live), version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' }));
    await waitFor(() => expect(result.current.liveChecked).toBe(true));
    expect(result.current.data?.shop.name).toBe('Crumb & Co Bakery');
    expect(readStorefrontCopy(SHOP, Date.now())?.data.shop.name).toBe('Crumb & Co Bakery');
  });

  const named = (name: string) => ({ ...olderSavedCopy, shop: { ...olderSavedCopy.shop, name } });
  /** Firestore answers at once; the live shop waits until `answer` is called. */
  const stubBoth = (publishedName: string, publishedAt: number) => {
    let answer: (reply: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url.startsWith('https://firestore.googleapis.com/')
          ? Promise.resolve(new Response(publishedMenuBody(JSON.stringify(named(publishedName)), new Date(publishedAt))))
          : new Promise<Response>((resolve) => (answer = resolve)),
      ),
    );
    return (name: string) => answer(Response.json({ ...ok(named(name)), version: '0.2.0', serverTime: new Date().toISOString() }));
  };
  const menu = (name: string, publishedAt: number) => ({ publishedAt, data: storefrontDataSchema.parse(named(name)) });

  it('shows the published copy on a first visit, then the live menu', async () => {
    const answerLive = stubBoth('Published', Date.now() - 60_000);
    const { result } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
    await waitFor(() => expect(result.current.data?.shop.name).toBe('Published'));
    expect(result.current.isPending).toBe(false);
    expect(result.current.liveChecked).toBe(false);

    answerLive('Live');
    await waitFor(() => expect(result.current.data?.shop.name).toBe('Live'));
    expect(result.current.liveChecked).toBe(true);
  });

  it('keeps the saved menu when the published copy is older', async () => {
    saveStorefrontCopy(SHOP, storefrontDataSchema.parse(named('On this phone')), Date.now() - 60_000);
    stubBoth('Published', Date.now() - 600_000);
    const { result } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(result.current.data?.shop.name).toBe('On this phone');
  });

  it('prefers a newer published copy over the saved menu', async () => {
    saveStorefrontCopy(SHOP, storefrontDataSchema.parse(named('On this phone')), Date.now() - 600_000);
    stubBoth('Published', Date.now() - 60_000);
    const { result } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
    await waitFor(() => expect(result.current.data?.shop.name).toBe('Published'));
  });

  it('swaps in each newer copy the listener brings, even after the live shop answered, and saves it', async () => {
    const answerLive = stubBoth('Published', Date.now() - 600_000);
    const { result, unmount } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
    answerLive('Live');
    await waitFor(() => expect(result.current.data?.shop.name).toBe('Live'));

    act(() => live.send(menu('Older', Date.now() - 300_000)));
    expect(result.current.data?.shop.name).toBe('Live');

    const publishedAt = Date.now() + 1_000;
    act(() => live.send(menu('Just saved', publishedAt)));
    expect(result.current.data?.shop.name).toBe('Just saved');
    await waitFor(() => expect(readStorefrontCopy(SHOP, Date.now())?.data.shop.name).toBe('Just saved'));
    // Saved at its publish time (give or take the clock check), not now, so a newer copy still wins next visit.
    expect(Math.abs((readStorefrontCopy(SHOP, Date.now())?.savedAt ?? 0) - publishedAt)).toBeLessThan(100);

    const stop = vi.fn();
    live.stop = stop;
    unmount();
    expect(stop).toHaveBeenCalled();
  });

  describe('checking again while the page is open', () => {
    afterEach(() => vi.useRealTimers());

    const calls = (host: string) => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith(host)).length;

    it('reads the published copy every 10 seconds when the listener fails', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      stubBoth('Published', Date.now() - 60_000);
      const { result } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
      await waitFor(() => expect(result.current.data?.shop.name).toBe('Published'));
      act(() => live.fail());

      vi.mocked(fetch).mockImplementation((url) =>
        String(url).startsWith('https://firestore.googleapis.com/')
          ? Promise.resolve(new Response(publishedMenuBody(JSON.stringify(named('Saved later')), new Date(Date.now()))))
          : new Promise<Response>(() => undefined),
      );
      await act(() => vi.advanceTimersByTimeAsync(PUBLISHED_CHECK_MS));
      await waitFor(() => expect(result.current.data?.shop.name).toBe('Saved later'));
    });

    it('asks the slow shop only every 5 minutes with a published copy, every 30 seconds without', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      // Both answer at once here, so each check finishes before the next.
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string) =>
          Promise.resolve(
            url.startsWith('https://firestore.googleapis.com/')
              ? new Response(publishedMenuBody(JSON.stringify(named('Published')), new Date(Date.now() - 60_000)))
              : Response.json({ ...ok(named('Live')), version: '0.2.0', serverTime: new Date().toISOString() }),
          ),
        ),
      );
      const shop = 'https://script.google.com/';
      const withCopy = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
      await waitFor(() => expect(calls(shop)).toBe(1));
      await act(() => vi.advanceTimersByTimeAsync(STOREFRONT_REFRESH_MS * 2));
      expect(calls(shop)).toBe(1);
      withCopy.unmount();

      vi.mocked(fetch).mockClear();
      renderHook(() => useStorefront(SHOP, null), { wrapper });
      await waitFor(() => expect(calls(shop)).toBe(1));
      await act(() => vi.advanceTimersByTimeAsync(STOREFRONT_REFRESH_MS));
      await waitFor(() => expect(calls(shop)).toBe(2));
    });
  });

  it('ignores a copy older than a week and one in a shape the site no longer reads', () => {
    const now = Date.now();
    saveStorefrontCopy(SHOP, saved(), now - STOREFRONT_COPY_MAX_AGE - 1);
    expect(readStorefrontCopy(SHOP, now)).toBeNull();

    window.localStorage.setItem(`bakedesk:storefront-copy:${SHOP}`, JSON.stringify({ savedAt: now, data: { shop: 'broken' } }));
    expect(readStorefrontCopy(SHOP, now)).toBeNull();
  });
});

describe('test mode (TEST-01)', () => {
  const CODE = 'T'.repeat(32);
  afterEach(() => {
    vi.unstubAllGlobals();
    window.location.hash = '';
    resetTestMode();
  });
  const wrapper = ({ children }: { children: ReactNode }) => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
  const answer = (testMode: boolean) =>
    vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(Response.json({ ...ok({ ...olderSavedCopy, testMode }), version: '0.78.0', serverTime: new Date().toISOString() })),
    );

  it('reads the code from the test link', () => {
    expect(testCodeFromHash(`#/?test=${CODE}`)).toBe(CODE);
    expect(testCodeFromHash(`#/menu?good=g1&test=${CODE}`)).toBe(CODE);
    expect(testCodeFromHash('#/?test=short')).toBeNull();
    expect(testCodeFromHash('#/')).toBeNull();
  });

  it('keeps the code, and shows it in the address, when the site tidies the test link into a clean address (D-136, TEST-02)', () => {
    window.history.replaceState(null, '', `/#/?test=${CODE}`);
    captureTestLink();
    const next = upgradeHashAddress(window.location.hash);
    if (next !== null) window.history.replaceState(null, '', next);
    expect(readTestCode()).toBe(CODE);
    expect(window.location.search).toBe(`?test=${CODE}`);
    window.history.replaceState(null, '', '/');
  });

  it('reads a code that was already moved into the page address', () => {
    window.history.replaceState(null, '', `/?good=g1&test=${CODE}`);
    captureTestLink();
    expect(readTestCode()).toBe(CODE);
    expect(window.location.search).toBe(`?good=g1&test=${CODE}`);
    window.history.replaceState(null, '', '/');
  });

  it('sends the code, skips the copies customers see and doesn’t save the test menu', async () => {
    window.location.hash = `#/?test=${CODE}`;
    saveStorefrontCopy(SHOP, storefrontDataSchema.parse(olderSavedCopy), Date.now());
    const fetch = answer(true);
    vi.stubGlobal('fetch', fetch);
    const { result } = renderHook(() => useStorefront(SHOP, 'bakedesk-374e2'), { wrapper });
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data?.testMode).toBe(true));
    expect(fetch.mock.calls.map(([url]) => url).some((url) => url.includes('firestore'))).toBe(false);
    expect(String(fetch.mock.calls[0]?.[1]?.body)).toContain(CODE);
    expect(readTestCode()).toBe(CODE);
    expect(readStorefrontCopy(SHOP, Date.now())?.data.testMode).not.toBe(true);
  });

  it('leaves test mode when the shop turns the code down', async () => {
    window.location.hash = `#/?test=${CODE}`;
    vi.stubGlobal('fetch', answer(false));
    renderHook(() => useStorefront(SHOP, null), { wrapper });
    await waitFor(() => expect(readTestCode()).toBeNull());
  });
});

describe('openDropTheme (SITE-02)', () => {
  it('uses an ended drop’s colors on its own page, and never on other pages', () => {
    const theme = buildShopTheme(DEFAULT_ACCENT);
    const data = storefrontDataSchema.parse({
      ...olderSavedCopy,
      pastDrops: [pastDropSchema.parse({ slug: 'fall-pies-2026', name: 'Fall pies', pickupDate: '2026-10-01', closesOn: '2026-09-30', photoUrl: '', theme })],
    });
    expect(openDropTheme(data, 'fall-pies-2026')).toEqual({ theme, closesOn: '2026-09-30' });
    expect(openDropTheme(data)).toBeNull();
  });
});
