import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AdminShell } from './AdminShell';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';

const { settingsState } = vi.hoisted(() => ({
  settingsState: { data: undefined as unknown, fetchStatus: 'fetching', isSuccess: false },
}));
const logo = vi.hoisted(() => ({ url: '' }));
const viewport = vi.hoisted(() => ({ wide: false }));
const badgeState = vi.hoisted(() => ({ show: false }));

vi.mock('../../config', async (importOriginal) => ({ ...(await importOriginal<object>()), SHOP_ID: 'shop-1' }));
vi.mock('../auth/session', () => ({ useSessionToken: () => 'token-1' }));
vi.mock('../auth/authApi', async (importOriginal) => ({ ...(await importOriginal<object>()), checkSession: () => new Promise(() => {}) }));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), ping: () => new Promise(() => {}) }));
vi.mock('./LiveUpdates', () => ({ LiveUpdates: () => null }));
vi.mock('./usePrefetchAdminData', () => ({ usePrefetchAdminData: () => {} }));
vi.mock('./useIsWideScreen', () => ({ useIsWideScreen: () => viewport.wide }));
vi.mock('./tabBadges', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTabBadges: () => badgeState.show ? {
    '/admin/orders': { count: 3, label: '3 new' },
    '/admin/inbox': { count: 2, label: '2 unanswered' },
  } : {},
}));
vi.mock('../farmstand/FarmstandSwitch', () => ({
  FarmstandSwitch: ({ wide }: { wide: boolean }) => <span data-testid="farmstand-switch">{wide ? 'wide' : 'narrow'}</span>,
}));
vi.mock('../settings/settingsApi', () => ({ useShopSettings: () => settingsState, logoUrl: () => logo.url }));

function renderShell(colorScheme: 'light' | 'dark', pathname = '/admin', accent = '#2255aa') {
  const router = createMemoryRouter([{ path: '/admin', Component: AdminShell, children: [
    { index: true, element: <h1>Orders</h1> },
    { path: '*', element: <h1>Orders</h1> },
  ] }], {
    initialEntries: [pathname],
  });
  renderWithProviders(<RouterProvider router={router} />, { colorScheme, accent });
  return router;
}

beforeEach(() => {
  settingsState.data = undefined;
  settingsState.fetchStatus = 'fetching';
  logo.url = '';
  viewport.wide = false;
  badgeState.show = false;
});

describe('AdminShell navigation badges', () => {
  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    ['dark', true],
  ] as const)('uses solid Rust with a different shop accent (%s, desktop: %s)', async (colorScheme, wide) => {
    settingsState.data = { settings: {}, theme: undefined };
    viewport.wide = wide;
    badgeState.show = true;
    renderShell(colorScheme, '/admin/drops', '#2255aa');
    const rust = buildShopTheme(DEFAULT_ACCENT).roles[colorScheme];
    for (const [label, count] of [['3 new', '3'], ['2 unanswered', '2']]) {
      const badge = await screen.findByLabelText(label);
      expect(badge).toHaveTextContent(count);
      expect(badge).toHaveAttribute('data-variant', 'filled');
      expect(badge).toHaveStyle({ backgroundColor: rust.accent, color: rust.textOnAccent });
    }
  });
});

describe('AdminShell header logo', () => {
  it.each(['light', 'dark'] as const)('shows the shop logo beside the shop name on desktop (%s)', async (colorScheme) => {
    settingsState.data = { settings: {}, theme: undefined };
    logo.url = 'https://example.com/logo.png';
    viewport.wide = true;
    renderShell(colorScheme);
    const banner = await screen.findByRole('banner');
    expect(banner.querySelector('img')).toHaveAttribute('src', 'https://example.com/logo.png');
    expect(banner.querySelector('img')).toHaveAttribute('alt', '');
    expect(banner).toHaveTextContent('Your shop');
  });

  it.each(['light', 'dark'] as const)('shows only the logo on mobile, with the shop name as its accessible text (%s)', async (colorScheme) => {
    settingsState.data = { settings: {}, theme: undefined };
    logo.url = 'https://example.com/logo.png';
    renderShell(colorScheme);
    const banner = await screen.findByRole('banner');
    expect(within(banner).getByRole('img', { name: 'Your shop' })).toHaveAttribute('src', logo.url);
    expect(within(banner).queryByText('Your shop')).not.toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'View storefront' })).toBeInTheDocument();
  });

  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    ['dark', true],
  ] as const)('keeps the name when there is no logo (%s, desktop: %s)', async (colorScheme, wide) => {
    settingsState.data = { settings: {}, theme: undefined };
    viewport.wide = wide;
    renderShell(colorScheme);
    const banner = await screen.findByRole('banner');
    expect(banner.querySelector('img')).toBeNull();
    expect(within(banner).getByText('Your shop')).toBeVisible();
  });
});

describe('AdminShell farmstand (FS-02)', () => {
  it.each(['light', 'dark'] as const)('has a Farmstand tab and the open / close control in the top bar (%s)', async (colorScheme) => {
    settingsState.data = { settings: {}, theme: undefined };
    renderShell(colorScheme);
    const banner = await screen.findByRole('banner');
    expect(await within(banner).findByTestId('farmstand-switch')).toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'View storefront' })).toHaveAttribute('href', '/');
    const tabs = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Orders', 'Drops', 'Farmstand', 'Goods', 'Inbox', 'Settings']);
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Farmstand' })).toHaveAttribute(
      'href',
      '/admin/farmstand',
    );
  });
});

describe('AdminShell start-up loader', () => {
  it.each(['light', 'dark'] as const)('shows the bakery loader over the first screen when nothing is saved yet (%s)', async (colorScheme) => {
    renderShell(colorScheme);
    expect(await screen.findByRole('status')).toHaveTextContent('Getting your shop ready…');
    // The first screen still loads underneath, so it is ready when the loader goes.
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument();
  });

  it('skips the loader when the shop settings are already saved on the device', async () => {
    settingsState.data = { settings: {}, theme: undefined };
    settingsState.fetchStatus = 'fetching';
    renderShell('light');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.queryByText('Getting your shop ready…')).not.toBeInTheDocument();
  });

  it('skips the loader when offline with nothing saved, so the offline notice shows instead', async () => {
    settingsState.fetchStatus = 'paused';
    renderShell('light');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.queryByText('Getting your shop ready…')).not.toBeInTheDocument();
  });
});

describe('AdminShell mobile selection', () => {
  it('gives the whole selected tab the secondary-button accent background and matching text', () => {
    const css = readFileSync('src/admin/shell/AdminShell.module.css', 'utf8');
    const selectedRule = css.match(/\.tab\[aria-current='page'\]\s*\{([^}]+)\}/)?.[1];
    expect(selectedRule).toBeDefined();
    const style = document.createElement('div').style;
    style.cssText = selectedRule ?? '';
    expect(style.backgroundColor).toBe('var(--mantine-color-accent-light)');
    expect(style.color).toBe('var(--mantine-color-accent-light-color)');
  });

  it.each(['light', 'dark'] as const)('moves selection between tabs with a muted accent (%s)', async (colorScheme) => {
    settingsState.data = { settings: {}, theme: undefined };
    const router = renderShell(colorScheme, '/admin/goods/archived', '#808080');
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent('Goods');
    await act(() => router.navigate('/admin/inbox/reviews'));
    expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent('Inbox');
    expect(nav.getByRole('link', { name: 'Goods' })).not.toHaveAttribute('aria-current');
  });
});

describe('AdminShell mobile safe area', () => {
  it('uses the configured footer height without adding the iPhone safe area a second time', () => {
    const css = readFileSync('src/admin/shell/AdminShell.module.css', 'utf8');
    const footerRule = css.match(/footer\.footer\s*\{([^}]+)\}/)?.[1];
    expect(footerRule).toBeDefined();
    const style = document.createElement('div').style;
    style.cssText = footerRule ?? '';
    // The configured height already includes the home-bar inset; Save and toasts use its offset.
    expect(style.height).toBe('var(--app-shell-footer-height)');
  });
});
