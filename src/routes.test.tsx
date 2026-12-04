import { describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { HomeScreen, RootLayout, RouteError, routes } from './routes';
import { ROUTE_PATHS } from './routePaths';
import { renderWithProviders } from '../tests/renderWithProviders';

function Broken(): never {
  throw new Error('Cannot read properties of undefined (reading "label")');
}

const renderBrokenAt = (path: string, colorScheme: 'light' | 'dark' = 'light') => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Home</p> },
      { path: '/admin/more', element: <p>More</p> },
      { path: '*', Component: Broken, ErrorBoundary: RouteError },
    ],
    { initialEntries: [path] },
  );
  renderWithProviders(<RouterProvider router={router} />, { colorScheme });
};

describe('RouteError', () => {
  it.each(['light', 'dark'] as const)('shows what went wrong so the owner can report it (%s)', async (colorScheme) => {
    renderBrokenAt('/admin/order?id=x', colorScheme);
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByText(/reading "label"/)).toBeInTheDocument();
  });

  it('offers a way out of a broken admin screen, since Reload reopens the same screen', async () => {
    renderBrokenAt('/admin/order?id=x');
    expect(await screen.findByRole('link', { name: 'Go to More' })).toHaveAttribute('href', '/admin/more');
  });

  it('offers Orders when Settings itself is the broken screen', async () => {
    renderBrokenAt('/admin/more/alerts');
    expect(await screen.findByRole('link', { name: 'Go to Orders' })).toHaveAttribute('href', '/admin/orders');
  });

  it('sends customers back to the shop', async () => {
    renderBrokenAt('/request');
    expect(await screen.findByRole('link', { name: 'Go to the shop' })).toHaveAttribute('href', '/');
  });
});

describe('RootLayout', () => {
  it('names the tab for the shop on customer pages and for the admin on admin pages', async () => {
    const router = createMemoryRouter(
      [{ Component: RootLayout, children: [{ path: '/', element: <p>Shop</p> }, { path: '/admin/orders', element: <p>Orders</p> }] }],
      { initialEntries: ['/'] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByText('Shop')).toBeInTheDocument();
    expect(document.title).toBe('Shop Annathan Farms');
    await act(() => router.navigate('/admin/orders'));
    expect(document.title).toBe('Annathan Farms - Admin');
    await act(() => router.navigate('/'));
    expect(document.title).toBe('Shop Annathan Farms');
  });
});

/** Every address in the route table, without the leading slash; `*` is the not-found page. */
const addresses = (list: readonly RouteObject[], parent = ''): string[] =>
  list.flatMap((route) => {
    const own = route.index === true ? parent : route.path === undefined ? parent : [parent, route.path].filter(Boolean).join('/');
    const here = route.index === true || route.path !== undefined ? [own] : [];
    return [...here, ...addresses(route.children ?? [], own)];
  });

describe('ROUTE_PATHS (D-136)', () => {
  const found = [...new Set(addresses(routes))].filter((path) => path !== '' && path !== '*');

  it('lists every address, so a reload never hits the web host’s “not found” page', () => {
    expect([...ROUTE_PATHS].sort()).toEqual(found.sort());
  });

  it('has no :param addresses, since GitHub Pages serves only fixed ones (IDs go after ?)', () => {
    expect(found.filter((path) => path.includes(':'))).toEqual([]);
  });
});

describe('HomeScreen', () => {
  it('shows the customer’s order page for #/i/CODE', async () => {
    const router = createMemoryRouter([{ path: '/', Component: HomeScreen }], { initialEntries: ['/#/i/short'] });
    renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByText(/not set up|couldn’t find|not found/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
