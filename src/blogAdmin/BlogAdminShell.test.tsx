import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { landingRoutes } from '../routes';

const logo = vi.hoisted(() => ({ url: '' }));
const viewport = vi.hoisted(() => ({ wide: false }));

vi.mock('../config', async (importOriginal) => ({ ...(await importOriginal<object>()), SHOP_ID: 'shop-1' }));
vi.mock('../admin/auth/session', async (importOriginal) => ({ ...(await importOriginal<object>()), useSessionToken: () => 'token-1' }));
vi.mock('../admin/auth/authApi', async (importOriginal) => ({ ...(await importOriginal<object>()), checkSession: () => new Promise(() => {}) }));
vi.mock('../api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), ping: () => new Promise(() => {}) }));
vi.mock('../admin/shell/useIsWideScreen', () => ({ useIsWideScreen: () => viewport.wide }));
vi.mock('../admin/settings/settingsApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useShopSettings: () => ({ data: { settings: {}, theme: undefined } }),
  logoUrl: () => logo.url,
}));
vi.mock('./BlogSaveStatus', () => ({ BlogSaveStatus: () => null }));
vi.mock('./PostsScreen', () => ({ PostsScreen: () => <h1>Posts</h1> }));
vi.mock('./CategoriesScreen', () => ({ CategoriesScreen: () => <h1>Categories</h1> }));
vi.mock('./AuthorScreen', () => ({ AuthorScreen: () => <h1>About the author</h1> }));

/** The real blog admin routes on the landing address, from /admin down (BLOG-16). */
const adminRoute = landingRoutes[0]!.children!.find((route): route is RouteObject => route.path === 'admin')!;

function renderBlogAdmin(path: string, colorScheme: 'light' | 'dark' = 'light') {
  const router = createMemoryRouter([adminRoute], { initialEntries: [path] });
  renderWithProviders(<RouterProvider router={router} />, { colorScheme, accent: '#2255aa' });
  return router;
}

const mainLinks = async () => within(await screen.findByRole('navigation', { name: 'Main' })).findAllByRole('link');

beforeEach(() => {
  logo.url = '';
  viewport.wide = false;
});

describe('Blog admin navigation (BLOG-16)', () => {
  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    ['dark', true],
  ] as const)('has Posts, Pages, Categories and Settings as main pages (%s, desktop: %s)', async (colorScheme, wide) => {
    viewport.wide = wide;
    renderBlogAdmin('/admin/post?id=p1', colorScheme);
    const links = await mainLinks();
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Posts', '/admin'],
      ['Pages', '/admin/pages'],
      ['Categories', '/admin/categories'],
      ['Settings', '/admin/settings'],
    ]);
    // Writing a post belongs to Posts, not Pages.
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).not.toHaveAttribute('aria-current');
  });

  it.each(['light', 'dark'] as const)('shows the uploaded logo like the shop admin, with the blog’s name for screen readers on phones (%s)', async (colorScheme) => {
    logo.url = 'https://example.com/logo.png';
    renderBlogAdmin('/admin/categories', colorScheme);
    const banner = await screen.findByRole('banner');
    expect(within(banner).getByRole('img', { name: 'Your shop Blog' })).toHaveAttribute('src', logo.url);
    expect(within(banner).getByRole('link', { name: 'View blog' })).toHaveAttribute('href', '/blog/');
    expect((await mainLinks())[2]).toHaveAttribute('aria-current', 'page');
  });

  it.each(['light', 'dark'] as const)('has a Settings page with Home page, About the author, Brand, Appearance and Ads (%s)', async (colorScheme) => {
    renderBlogAdmin('/admin/settings', colorScheme);
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const cards = within(screen.getByRole('navigation', { name: 'Settings' }));
    expect(cards.getAllByRole('link').map((card) => card.getAttribute('href'))).toEqual([
      '/admin/settings/home',
      '/admin/settings/author',
      '/admin/settings/brand',
      '/admin/settings/appearance',
      '/admin/settings/ads',
    ]);
    expect(cards.getByRole('link', { name: 'About the author' })).toHaveAccessibleDescription(/under each post/);
    expect(cards.getByRole('link', { name: 'Home page' })).toHaveAccessibleDescription(/front page/);
    expect(cards.getByRole('link', { name: 'Brand' })).toHaveAttribute('href', '/admin/settings/brand');
    expect((await mainLinks())[3]).toHaveAttribute('aria-current', 'page');
  });

  it.each(['brand', 'appearance'] as const)('opens the shop’s own %s screen, with its back control going to the blog’s Settings', async (page) => {
    renderBlogAdmin(`/admin/settings/${page}`);
    expect(await screen.findByRole('link', { name: 'Back to Settings' }, { timeout: 4000 })).toHaveAttribute('href', '/admin/settings');
  });

  it('sends the old About the author address to its place under Settings', async () => {
    const router = renderBlogAdmin('/admin/author');
    expect(await screen.findByRole('heading', { name: 'About the author' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/settings/author');
  });
});
