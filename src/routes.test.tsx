import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { OldDropLink, OldGoodLink, RouteError } from './routes';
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
    renderBrokenAt('/admin/orders/x', colorScheme);
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByText(/reading "label"/)).toBeInTheDocument();
  });

  it('offers a way out of a broken admin screen, since Reload reopens the same screen', async () => {
    renderBrokenAt('/admin/orders/x');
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

function Where() {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
}

describe('OldGoodLink (SF-R09)', () => {
  it.each([
    ['/good/g1', '/?good=g1'],
    ['/good/p1?drop=d1', '/?good=p1&drop=d1'],
  ])('opens %s as the good’s panel on the storefront', async (path, expected) => {
    const router = createMemoryRouter(
      [
        { path: '/', Component: Where },
        { path: '/good/:goodId', Component: OldGoodLink },
      ],
      { initialEntries: [path] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});

describe('OldDropLink (SC-01)', () => {
  it.each([
    ['/admin/more/drops', '/admin/schedule/drops'],
    ['/admin/more/drops/d1', '/admin/schedule/drops/d1'],
    ['/admin/more/drops/new', '/admin/schedule/drops/new'],
  ])('sends %s to the drop under Schedule', async (path, expected) => {
    const router = createMemoryRouter(
      [
        { path: '/admin/schedule/drops', Component: Where },
        { path: '/admin/schedule/drops/:dropId', Component: Where },
        { path: '/admin/more/drops', Component: OldDropLink },
        { path: '/admin/more/drops/:dropId', Component: OldDropLink },
      ],
      { initialEntries: [path] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});
