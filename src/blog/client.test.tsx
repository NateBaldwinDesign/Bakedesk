import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SHOP_THEME } from '../theme/generated/defaultTheme';
import { BLOG_HEADER_DATA_ID, BLOG_HEADER_ID } from './BlogHeader';

const shop = {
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
};

const menu = {
  pages: [
    { label: 'Shop', href: 'https://shop.example.com/' },
    { label: 'Blog', href: '/blog/', current: 'true' },
  ],
  categories: [
    { label: 'Recipes', href: '/blog/category/recipes/', current: 'page' },
    { label: 'Homesteading', href: '/blog/category/homesteading/' },
  ],
};

function pageWith(data: unknown) {
  document.body.innerHTML = `<div id="${BLOG_HEADER_ID}"><header>Built header</header></div>
    <script type="application/json" id="${BLOG_HEADER_DATA_ID}">${JSON.stringify(data)}</script>`;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.resetModules();
});

describe('blog header script (D-228)', () => {
  it("takes over the built header so the shop's display switches work", async () => {
    pageWith({ shop, menu, theme: DEFAULT_SHOP_THEME });
    await act(() => import('./client'));
    const dark = await screen.findByRole('button', { name: 'Dark mode' });
    expect(within(screen.getByRole('navigation', { name: 'Pages' })).getByRole('link', { name: 'Shop' })).toHaveAttribute('href', 'https://shop.example.com/');
    await userEvent.click(dark);
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark'));
    expect(screen.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'High contrast' })).toBeInTheDocument();
  });

  it('opens the site menu: categories first, then the pages, and closes with Escape (NAV-01)', async () => {
    pageWith({ shop, menu, theme: DEFAULT_SHOP_THEME });
    await act(() => import('./client'));
    const button = await screen.findByRole('button', { name: 'Open menu' });
    await userEvent.click(button);
    const drawer = await screen.findByRole('dialog', { name: 'Crumb & Co' });
    expect(within(drawer).getAllByRole('link').map((link) => link.textContent)).toEqual(['Recipes', 'Homesteading', 'Shop', 'Blog']);
    expect(within(within(drawer).getByRole('navigation', { name: 'Categories' })).getByRole('link', { name: 'Recipes' })).toHaveAttribute('aria-current', 'page');
    expect(within(drawer).getByRole('link', { name: 'Blog' })).toHaveAttribute('aria-current', 'true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves the built header alone when its data is missing or wrong', async () => {
    pageWith({ shop: { name: 1 } });
    await act(() => import('./client'));
    expect(screen.getByText('Built header')).toBeInTheDocument();
  });
});
