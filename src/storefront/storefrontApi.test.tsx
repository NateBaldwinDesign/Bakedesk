import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryClient } from '../AppProviders';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { ok } from '../../tests/fakeShop';
import { storefrontDataSchema } from '../logic/storefrontContracts';
import { publishedMenuBody } from '../logic/publishedMenu';
import { readStorefrontCopy, saveStorefrontCopy, STOREFRONT_COPY_MAX_AGE, storefrontKey, useStorefront } from './storefrontApi';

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
    return (name: string) => answer(Response.json({ ...ok(named(name)), version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' }));
  };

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

  it('ignores a copy older than a week and one in a shape the site no longer reads', () => {
    const now = Date.now();
    saveStorefrontCopy(SHOP, saved(), now - STOREFRONT_COPY_MAX_AGE - 1);
    expect(readStorefrontCopy(SHOP, now)).toBeNull();

    window.localStorage.setItem(`bakedesk:storefront-copy:${SHOP}`, JSON.stringify({ savedAt: now, data: { shop: 'broken' } }));
    expect(readStorefrontCopy(SHOP, now)).toBeNull();
  });
});
