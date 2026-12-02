import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryClient } from '../AppProviders';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { storefrontKey, useStorefront } from './storefrontApi';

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
  });
});
