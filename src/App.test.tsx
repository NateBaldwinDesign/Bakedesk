import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { App } from './App';
import { connectShop } from './api/shops';
import { routes } from './routes';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const LINK = `https://script.google.com/macros/s/${SHOP}/exec`;

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  return router;
};

afterEach(() => vi.unstubAllGlobals());

describe('routing', () => {
  it('sends a device with no shop to the Connect screen', async () => {
    const router = renderAt('/');
    expect(await screen.findByLabelText('Shop link')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/connect');
  });

  it('opens the active shop on an empty Orders screen with five tabs', async () => {
    connectShop(SHOP, 'Crumb & Co');
    renderAt('/admin');

    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Crumb & Co' })).toBeInTheDocument();
    expect(screen.getByText(/no orders yet/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Main' });
    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((t) => t.textContent)).toEqual(['Orders', 'Schedule', 'Goods', 'Print', 'More']);
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
  });

  it('moves between tabs', async () => {
    connectShop(SHOP, 'Crumb & Co');
    renderAt('/admin/orders');
    await userEvent.click(await screen.findByRole('link', { name: 'More' }));
    expect(await screen.findByText(/app version/i)).toBeInTheDocument();
  });

  it('shows the storefront and invoice routes without the admin tabs', async () => {
    renderAt(`/s/${SHOP}`);
    expect(await screen.findByRole('heading', { name: 'Storefront' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('tells a customer when a storefront link is wrong', async () => {
    renderAt('/s/not-a-shop');
    expect(await screen.findByRole('heading', { name: 'Shop not found' })).toBeInTheDocument();
  });

  it('shows a not-found page for unknown links', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('Connect screen', () => {
  it('explains a bad link without calling anything', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderAt('/admin/connect');

    await userEvent.type(await screen.findByLabelText('Shop link'), 'https://example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(/paste the full web app link/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('checks the shop, saves it and opens Orders', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ok: true,
          data: { shopName: 'Crumb & Co', scriptVersion: '0.1.0', setupComplete: true },
          version: '0.1.0',
          serverTime: '2026-11-24T12:00:00Z',
        }),
      ),
    );
    const router = renderAt('/admin/connect');

    await userEvent.type(await screen.findByLabelText('Shop link'), LINK);
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('heading', { name: 'Crumb & Co' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/orders');
  });

  it('shows a plain-English message when the shop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderAt('/admin/connect');

    await userEvent.type(await screen.findByLabelText('Shop link'), LINK);
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(/could not reach the shop/i)).toBeInTheDocument();
  });

  it('removes a shop from this device only after confirming', async () => {
    connectShop(SHOP, 'Crumb & Co');
    renderAt('/admin/connect');

    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/nothing is deleted/i)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByText('Your shops')).not.toBeInTheDocument());
  });
});
