import { describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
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

  it('offers Drops when Settings itself is the broken screen', async () => {
    renderBrokenAt('/admin/more/alerts');
    expect(await screen.findByRole('link', { name: 'Go to Drops' })).toHaveAttribute('href', '/admin/drops');
  });

  it('reloads once by itself when a site update replaced a piece of the app, then shows the error if it happens again', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const missing = () => {
      throw new TypeError('Failed to fetch dynamically imported module: https://x.test/assets/BlogAdminShell-old.js');
    };
    const renderMissing = () =>
      renderWithProviders(<RouterProvider router={createMemoryRouter([{ path: '*', Component: missing, ErrorBoundary: RouteError }])} />);
    window.sessionStorage.clear();
    const first = renderMissing();
    expect(await screen.findByRole('status', { name: 'Loading the latest version' })).toBeInTheDocument();
    // This file isn't the site's own, so it waits a moment for an update to finish arriving instead (LOAD-02).
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(reload).not.toHaveBeenCalled();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 4000 });
    first.unmount();
    renderMissing();
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
  });

  it('fetches the site’s own missing file again before reloading, from the screen and from Reload (FIX-LOAD-01)', async () => {
    const reload = vi.fn();
    const origin = window.location.origin;
    vi.stubGlobal('location', { ...window.location, origin, reload });
    const fetchImpl = vi.fn(async () => new Response(''));
    vi.stubGlobal('fetch', fetchImpl);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const file = `${origin}/assets/StorefrontScreen-CsqpAtBY.js`;
    const missing = () => {
      throw new TypeError(`Failed to fetch dynamically imported module: ${file}`);
    };
    const renderMissing = () =>
      renderWithProviders(<RouterProvider router={createMemoryRouter([{ path: '*', Component: missing, ErrorBoundary: RouteError }])} />);
    window.sessionStorage.clear();
    const first = renderMissing();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(fetchImpl).toHaveBeenCalledWith(file, { cache: 'reload', credentials: 'same-origin' });
    first.unmount();
    renderMissing();
    await act(async () => (await screen.findByRole('button', { name: 'Reload' })).click());
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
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
  // Drop pages are served by Cloudflare Pages only, which answers any address with the app (SITE-02, D-224).
  const CLOUDFLARE_ONLY = ['drops/:slug'];
  const found = [...new Set(addresses(routes))].filter((path) => path !== '' && path !== '*' && !CLOUDFLARE_ONLY.includes(path));

  it('lists every address, so a reload never hits the web host’s “not found” page', () => {
    expect([...ROUTE_PATHS].sort()).toEqual(found.sort());
  });

  it('has no :param addresses, since GitHub Pages serves only fixed ones (IDs go after ?)', () => {
    expect(found.filter((path) => path.includes(':'))).toEqual([]);
  });
});

describe('Old admin addresses (NAV-DROPS-01)', () => {
  /** The route table's element for an old admin address. */
  const oldRoute = (path: string) => routes[0]?.children?.find((route) => route.path === 'admin')?.children?.find((route) => route.path === path);

  it.each([
    ['/admin/drops/none?view=requests', 'drops/none', '/admin/orders?view=requests&drop=none'],
    ['/admin/schedule', 'schedule', '/admin/drops'],
    ['/admin/schedule/drops', 'schedule/drops', '/admin/drops'],
    ['/admin/schedule/drops/new', 'schedule/drops/new', '/admin/drops/new'],
    ['/admin/schedule/drop?id=d1', 'schedule/drop', '/admin/drop?id=d1&tab=details'],
    ['/admin/more/messages', 'more/messages', '/admin/inbox'],
    ['/admin/more/reviews', 'more/reviews', '/admin/inbox/reviews'],
    ['/admin/more/pickup-delivery', 'more/pickup-delivery', '/admin/more/ordering'],
  ])('sends %s to %s', async (from, path, to) => {
    const element = oldRoute(path)?.element;
    expect(element).toBeDefined();
    const router = createMemoryRouter(
      [
        { path: `/admin/${path}`, element },
        { path: '*', Component: () => null },
      ],
      { initialEntries: [from] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    await act(async () => {});
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(to);
  });
});

describe('HomeScreen', () => {
  it('shows the customer’s order page for #/i/CODE', async () => {
    const router = createMemoryRouter([{ path: '/', Component: HomeScreen }], { initialEntries: ['/#/i/short'] });
    renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByText(/not set up|couldn’t find|not found/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  describe('first page loading', () => {
    it.each([
      ['/', 'Feeding the chickens…'],
      ['/?good=g1', 'Feeding the chickens…'],
      ['/#/i/private-order', 'Just a moment…'],
      ['/request', 'Just a moment…'],
      ['/admin/orders', 'Just a moment…'],
    ])('uses the right loading copy before %s loads', (path, message) => {
      const router = createMemoryRouter(
        [{
          ...routes[0],
          index: false,
          children: [{
            path: '*',
            lazy: async () => {
              await new Promise(() => {});
              return { Component: () => null };
            },
          }],
        }],
        { initialEntries: [path] },
      );
      renderWithProviders(<RouterProvider router={router} />);
      expect(screen.getByRole('status')).toHaveTextContent(message);
      router.dispose();
    });
  });
});
