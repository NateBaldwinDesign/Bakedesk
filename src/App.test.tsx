import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { App } from './App';
import { routes } from './routes';
import { fail, ok, PING, sentRequests, SESSION_TOKEN, stubShop } from '../tests/fakeShop';
import { readSessionToken, saveSessionToken } from './admin/auth/session';
import { buildShopTheme } from './logic/theme';
import { resolveShopTheme } from './theme/ShopThemeProvider';

vi.mock('./admin/auth/googleIdentity', () => ({ renderGoogleButton: vi.fn(async () => {}) }));
// Background loading has its own tests; here it would only add shop calls and slow these screens down.
vi.mock('./admin/shell/usePrefetchAdminData', () => ({ usePrefetchAdminData: () => {} }));

const site = vi.hoisted(() => ({ shopId: null as string | null }));
vi.mock('./config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./config')>()),
  get SHOP_ID() {
    return site.shopId;
  },
}));

const SHOP = `AKfycb${'a'.repeat(60)}`;

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  return router;
};

const SIGNED_IN = { ping: PING, 'auth.session': ok({ expiresAt: '2026-12-30T12:00:00.000Z' }) };

beforeEach(() => {
  site.shopId = SHOP;
  stubShop(SIGNED_IN);
});
afterEach(() => vi.unstubAllGlobals());

describe('storefront home page', () => {
  it('shows the storefront at the site root, with a Baker sign-in link and no admin tabs', async () => {
    stubShop({
      ...SIGNED_IN,
      'storefront.get': ok({
        shop: {
          name: 'Rise Bakery', tagline: '', announcement: '', paused: false, currency: 'USD', logoUrl: '', coverUrl: '',
          aboutText: '', aboutImageUrl: '', policiesText: '', contactEmail: '', contactPhone: '', socialLinks: [],
        },
        theme: buildShopTheme('#4F5D2F'),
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
        },
      }),
    });
    const router = renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Rise Bakery' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Baker sign-in' }));
    expect(await screen.findByRole('heading', { name: 'Baker sign-in' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin');
  });

  it('tells customers when the shop is not set up, without calling anything', async () => {
    site.shopId = null;
    renderAt('/');
    expect(await screen.findByRole('heading', { name: "This shop isn't set up yet" })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows the invoice page without the admin tabs', async () => {
    renderAt('/#/i/abc123');
    expect(await screen.findByRole('heading', { name: /couldn’t find that order|isn’t set up/ })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});

describe('admin sign-in gate', () => {
  it('asks for sign-in and never calls admin actions without a session', async () => {
    const shop = stubShop(SIGNED_IN);
    renderAt('/admin/more');
    expect(await screen.findByRole('heading', { name: 'Baker sign-in' })).toBeInTheDocument();
    expect(screen.queryByText(/app version/i)).not.toBeInTheDocument();
    expect(shop).not.toHaveBeenCalled();
  });

  it('goes back to sign-in when the shop refuses the stored session', async () => {
    saveSessionToken(SHOP, SESSION_TOKEN);
    stubShop({ ping: PING, 'auth.session': fail('UNAUTHORIZED', 'Your sign-in has ended. Please sign in again.') });
    renderAt('/admin/orders');
    expect(await screen.findByRole('heading', { name: 'Baker sign-in' })).toBeInTheDocument();
    expect(readSessionToken(SHOP)).toBeNull();
  });

  it('keeps the admin open offline with a stored session', async () => {
    saveSessionToken(SHOP, SESSION_TOKEN);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderAt('/admin/orders');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(readSessionToken(SHOP)).toBe(SESSION_TOKEN);
  });

  it('shows the saved shop name and the offline banner when there is no connection', async () => {
    saveSessionToken(SHOP, SESSION_TOKEN);
    const first = renderAt('/admin/orders');
    expect(await screen.findByText('Crumb & Co', {}, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem('bakedesk:query-cache')).toContain('Crumb & Co'), {
      timeout: 2000,
    });
    first.dispose();
    cleanup();

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderAt('/admin/orders');
    expect(await screen.findByText('Crumb & Co', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText("You're offline")).toBeInTheDocument();
    vi.restoreAllMocks();
  }, 20_000);
});

describe('admin', () => {
  beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));

  it('opens the Orders screen with six tabs and the shop name from the shop', async () => {
    renderAt('/admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument();
    expect(await screen.findByText('Crumb & Co')).toBeInTheDocument();
    // The page title is the page's only H1; the shop name in the top bar is not a heading.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((t) => t.textContent)).toEqual(['Orders', 'Farmstand', 'Schedule', 'Goods', 'Print', 'Settings']);
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps the tabs at the bottom on a phone', async () => {
    renderAt('/admin/orders');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(nav.closest('footer')).not.toBeNull();
  });

  describe('on a tablet or wider screen', () => {
    let phoneMatchMedia: typeof window.matchMedia;
    beforeEach(() => {
      phoneMatchMedia = window.matchMedia;
      window.matchMedia = vi.fn((query: string) => ({ ...phoneMatchMedia(query), matches: query.includes('min-width') }));
    });
    afterEach(() => {
      window.matchMedia = phoneMatchMedia;
    });

    it('shows a side navigation instead of bottom tabs', async () => {
      renderAt('/admin/schedule');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      expect(nav.closest('footer')).toBeNull();
      expect(await within(nav).findByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('button', { name: 'Schedule' })).toBeInTheDocument();
      expect(within(nav).getAllByRole('link').map((t) => t.textContent)).toEqual([
        'Requests',
        'Open',
        'Complete',
        'All',
        'Farmstand',
        'Calendar',
        'Drops',
        'All',
        'Active',
        'Hidden',
        'Archived',
        'Print',
        'Settings',
      ]);

      // Drops lives under Schedule (SC-01).
      await userEvent.click(within(nav).getByRole('link', { name: 'Drops' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Drops' })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: 'Drops' })).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('link', { name: 'Calendar' })).not.toHaveAttribute('aria-current');
      expect(screen.queryByRole('radiogroup', { name: 'Schedule pages' })).not.toBeInTheDocument();

      await userEvent.click(within(nav).getByRole('link', { name: 'Settings' }));
      expect(await screen.findByText(/app version/i)).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    });

    it('picks the Orders list from nested links under Orders instead of the segment tabs', async () => {
      const list = { orders: [], requestCount: 2, truncated: false, problems: [] };
      const shop = stubShop({ ...SIGNED_IN, 'orders.list': ok(list) });
      renderAt('/admin/orders');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      expect(await screen.findByRole('heading', { name: 'Open orders' })).toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: 'Which orders' })).not.toBeInTheDocument();
      expect(await within(nav).findByRole('button', { name: 'Orders' })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: 'Open' })).toHaveAttribute('aria-current', 'page');
      expect(await within(nav).findByLabelText('2 new')).toBeInTheDocument();

      await userEvent.click(within(nav).getByRole('link', { name: /Requests/ }));
      expect(await screen.findByRole('heading', { name: 'Order requests' })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: /Requests/ })).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('link', { name: 'Open' })).not.toHaveAttribute('aria-current');
      await waitFor(() =>
        expect(sentRequests(shop).filter((r) => r.action === 'orders.list').map((r) => r.payload)).toContainEqual({
          view: 'requests',
          search: '',
        }),
      );
    });

    it('picks the Goods list from nested links under Goods, and keeps a good’s own tabs', async () => {
      const sourdough = {
        goodId: 'g1', name: 'Sourdough', categoryId: '', status: 'Hidden', sellable: true, priceType: 'none', price: null,
        unitLabel: '', piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, options: [], availableDates: [],
        availableWeekdays: [], stockMode: 'none', stock: null, description: '', allergens: '', internalNotes: '',
        instantInvoice: false, allowInspirationPhotos: false, featured: false, sort: 1, imageUrl: '', imageFileId: '',
        recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '',
      };
      stubShop({ ...SIGNED_IN, 'goods.list': ok({ goods: [sourdough], ingredients: [], categories: [] }) });
      renderAt('/admin/goods');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      expect(await screen.findByRole('heading', { name: 'All goods' })).toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: 'Status' })).not.toBeInTheDocument();
      expect(await within(nav).findByRole('button', { name: 'Goods' })).toBeInTheDocument();

      await userEvent.click(within(nav).getByRole('link', { name: 'Active' }));
      expect(await screen.findByRole('heading', { name: 'Active goods' })).toBeInTheDocument();
      expect(screen.getByText('No goods match these filters.')).toBeInTheDocument();
      await userEvent.click(within(nav).getByRole('link', { name: 'Hidden' }));
      expect(within(nav).getByRole('link', { name: 'Hidden' })).toHaveAttribute('aria-current', 'page');

      await userEvent.click(await screen.findByRole('link', { name: 'Sourdough' }));
      expect(await screen.findByRole('heading', { name: 'Edit Sourdough' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Sale settings' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Recipe' })).toBeInTheDocument();
      expect(within(nav).queryByText('Edit good')).not.toBeInTheDocument();
      expect(within(nav).queryByRole('link', { name: 'Sale settings' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('tab', { name: 'Sale settings' }));
      expect(screen.getByRole('heading', { name: 'Price' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('tab', { name: 'Recipe' }));
      expect(await screen.findByText(/No ingredients yet/)).toBeInTheDocument();
    });
  });

  it('falls back to a plain title when the shop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderAt('/admin/orders');
    expect(await screen.findByText('Your shop')).toBeInTheDocument();
  });

  it('moves between tabs and links back to the storefront from the header', async () => {
    renderAt('/admin/orders');
    expect(within(await screen.findByRole('banner')).getByRole('link', { name: 'View storefront' })).toHaveAttribute('href', '/');
    await userEvent.click(await screen.findByRole('link', { name: 'Settings' }));
    expect(await screen.findByText(/app version/i)).toBeInTheDocument();
    expect(screen.queryByText(/Phase \d/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pair a device' })).toBeInTheDocument();
  });

  it("opens Appearance from Settings, and paints the admin in the Sheet's accent color", async () => {
    const theme = buildShopTheme('#B5552F');
    stubShop({
      ...SIGNED_IN,
      'settings.get': ok({ settings: {}, accentColor: '#B5552F', accentInvalid: false, theme }),
    });
    renderAt('/admin/more');
    await userEvent.click(await screen.findByRole('link', { name: 'Appearance' }));
    expect(await screen.findByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    await waitFor(() => expect(resolveShopTheme(undefined, SHOP)).toEqual(theme));
    await userEvent.click(screen.getByRole('link', { name: 'Back to Settings' }));
    expect(await screen.findByText(/app version/i)).toBeInTheDocument();
  });

  it('explains how to finish setup when the shop link is missing', async () => {
    site.shopId = null;
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: "This site isn't linked to your shop yet" })).toBeInTheDocument();
    expect(screen.getByText(/SHOP_URL/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});

it('shows a not-found page that leads back to the shop', async () => {
  renderAt('/nowhere');
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to the shop' })).toHaveAttribute('href', '/');
});
