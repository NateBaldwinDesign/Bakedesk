import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AdminShell } from './AdminShell';
import { renderWithProviders } from '../../../tests/renderWithProviders';

const { settingsState } = vi.hoisted(() => ({
  settingsState: { data: undefined as unknown, fetchStatus: 'fetching', isSuccess: false },
}));
const logo = vi.hoisted(() => ({ url: '' }));

vi.mock('../../config', async (importOriginal) => ({ ...(await importOriginal<object>()), SHOP_ID: 'shop-1' }));
vi.mock('../auth/session', () => ({ useSessionToken: () => 'token-1' }));
vi.mock('../auth/authApi', async (importOriginal) => ({ ...(await importOriginal<object>()), checkSession: () => new Promise(() => {}) }));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), ping: () => new Promise(() => {}) }));
vi.mock('./LiveUpdates', () => ({ LiveUpdates: () => null }));
vi.mock('./usePrefetchAdminData', () => ({ usePrefetchAdminData: () => {} }));
vi.mock('../farmstand/FarmstandSwitch', () => ({
  FarmstandSwitch: ({ wide }: { wide: boolean }) => <span data-testid="farmstand-switch">{wide ? 'wide' : 'narrow'}</span>,
}));
vi.mock('../settings/settingsApi', () => ({ useShopSettings: () => settingsState, logoUrl: () => logo.url }));

function renderShell(colorScheme: 'light' | 'dark') {
  const router = createMemoryRouter([{ path: '/admin', Component: AdminShell, children: [{ index: true, element: <h1>Orders</h1> }] }], {
    initialEntries: ['/admin'],
  });
  renderWithProviders(<RouterProvider router={router} />, { colorScheme, accent: '#2255aa' });
}

beforeEach(() => {
  settingsState.data = undefined;
  settingsState.fetchStatus = 'fetching';
  logo.url = '';
});

describe('AdminShell header logo', () => {
  it.each(['light', 'dark'] as const)('shows the shop logo beside the shop name (%s)', async (colorScheme) => {
    settingsState.data = { settings: {}, theme: undefined };
    logo.url = 'https://example.com/logo.png';
    renderShell(colorScheme);
    const banner = await screen.findByRole('banner');
    expect(banner.querySelector('img')).toHaveAttribute('src', 'https://example.com/logo.png');
    expect(banner).toHaveTextContent('Your shop');
  });

  it('shows no picture when the shop has no logo', async () => {
    settingsState.data = { settings: {}, theme: undefined };
    renderShell('light');
    const banner = await screen.findByRole('banner');
    expect(banner.querySelector('img')).toBeNull();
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
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Orders', 'Farmstand', 'Schedule', 'Goods', 'Print', 'Settings']);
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
