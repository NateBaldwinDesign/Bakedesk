import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { ShopLogo } from './ShopLogo';

const PNG = 'iVBORw0KGgoAAAANSUhEUg==';
vi.mock('../../components/photo', async (original) => ({
  ...(await original<typeof import('../../components/photo')>()),
  prepareLogo: vi.fn(async () => PNG),
}));

const SHOP = `AKfycb${'f'.repeat(60)}`;
const LOGO_ID = 'logo_file_0000000000000';
const data = (logo = ''): SettingsData => ({
  settings: { logo_file_id: logo },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ShopLogo (SF-01)', () => {
  it.each(['light', 'dark'] as const)('uploads a logo and sends it to the shop script in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.uploadLogo': ok(data(LOGO_ID)) });
    renderWithProviders(<ShopLogo shopId={SHOP} data={data()} />, { colorScheme, accent: '#2255aa' });
    expect(screen.getByText('No logo yet.')).toBeInTheDocument();

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe('image/jpeg,image/png,image/svg+xml');
    await userEvent.upload(input, new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));

    expect(await screen.findByText('Logo saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'settings.uploadLogo')?.payload).toEqual({ image: PNG });
  });

  it('uploads and removes the separate header logo (SF-HEADER-01)', async () => {
    const saved: SettingsData = { ...data(), settings: { header_logo_file_id: LOGO_ID } };
    const shop = stubShop({ 'settings.uploadHeaderLogo': ok(saved), 'settings.removeHeaderLogo': ok(data()) });
    const first = renderWithProviders(<ShopLogo shopId={SHOP} data={data()} kind="header" />);
    expect(screen.getByRole('heading', { name: 'Header logo' })).toBeInTheDocument();
    expect(screen.getByText('No header logo yet.')).toBeInTheDocument();
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['png'], 'wide.png', { type: 'image/png' }));
    expect(await screen.findByText('Header logo saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'settings.uploadHeaderLogo')?.payload).toEqual({ image: PNG });

    first.unmount();
    renderWithProviders(<ShopLogo shopId={SHOP} data={saved} kind="header" />);
    expect(screen.getByRole('img', { name: 'Your header logo' })).toHaveAttribute('src', expect.stringContaining(LOGO_ID));
    await userEvent.click(screen.getByRole('button', { name: 'Remove header logo' }));
    expect(await screen.findByText('Header logo removed')).toBeInTheDocument();
  });

  it('shows the saved logo, removes it, and explains a failure', async () => {
    const shop = stubShop({ 'settings.removeLogo': fail('SERVER', 'Drive is busy. Try again.') });
    renderWithProviders(<ShopLogo shopId={SHOP} data={data(LOGO_ID)} />);
    expect(screen.getByRole('img', { name: 'Your logo' })).toHaveAttribute('src', expect.stringContaining(LOGO_ID));
    expect(screen.getByRole('button', { name: 'Replace logo' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove logo' }));
    expect(await screen.findByText('Drive is busy. Try again.')).toBeInTheDocument();
    expect(sentRequests(shop).map((r) => r.action)).toContain('settings.removeLogo');
  });
});
