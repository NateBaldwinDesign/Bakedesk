import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { App } from './App';
import { routes } from './routes';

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

const pingReply = () =>
  Response.json({
    ok: true,
    data: { shopName: 'Crumb & Co', scriptVersion: '0.1.0', setupComplete: true },
    version: '0.1.0',
    serverTime: '2026-11-30T12:00:00Z',
  });

beforeEach(() => {
  site.shopId = SHOP;
  vi.stubGlobal('fetch', vi.fn(async () => pingReply()));
});
afterEach(() => vi.unstubAllGlobals());

describe('storefront home page', () => {
  it('shows the storefront at the site root, with a Baker sign-in link and no admin tabs', async () => {
    const router = renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Storefront' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Baker sign-in' }));
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/orders');
  });

  it('tells customers when the shop is not set up, without calling anything', async () => {
    site.shopId = null;
    renderAt('/');
    expect(await screen.findByRole('heading', { name: "This shop isn't set up yet" })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows the invoice page without the admin tabs', async () => {
    renderAt('/i/abc123');
    expect(await screen.findByRole('heading', { name: 'Invoice' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});

describe('admin', () => {
  it('opens an empty Orders screen with five tabs and the shop name from the shop', async () => {
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByText(/no orders yet/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Crumb & Co' })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((t) => t.textContent)).toEqual(['Orders', 'Schedule', 'Goods', 'Print', 'More']);
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
  });

  it('falls back to a plain title when the shop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderAt('/admin/orders');
    expect(await screen.findByRole('heading', { name: 'Your shop' })).toBeInTheDocument();
  });

  it('moves between tabs and links back to the storefront', async () => {
    renderAt('/admin/orders');
    await userEvent.click(await screen.findByRole('link', { name: 'More' }));
    expect(await screen.findByText(/app version/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View storefront' })).toHaveAttribute('href', '/');
  });

  it('explains how to finish setup when the shop link is missing', async () => {
    site.shopId = null;
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Shop not set up yet' })).toBeInTheDocument();
    expect(screen.getByText(/SHOP_URL/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});

it('shows a not-found page that leads back to the shop', async () => {
  renderAt('/nowhere');
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to the shop' })).toHaveAttribute('href', '/');
});
