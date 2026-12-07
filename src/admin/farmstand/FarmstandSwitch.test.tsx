import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { FarmstandSwitch } from './FarmstandSwitch';

const SHOP = `AKfycb${'s'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { timezone: 'America/Denver', farmstand_close_time: '18:00', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});
const inAnHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('FarmstandSwitch (FS-02)', () => {
  it.each(['light', 'dark'] as const)('opens the farmstand from the phone pill in one tap, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'farmstand.setOpen': ok(settings()) });
    renderWithProviders(<FarmstandSwitch shopId={SHOP} wide={false} />, { colorScheme, accent: '#2255aa' });
    await userEvent.click(await screen.findByRole('button', { name: 'Farmstand is closed. Tap to open it.' }));
    expect(await screen.findByRole('button', { name: /^Farmstand is open until .+\. Tap to close it\.$/ })).toHaveTextContent('Open');
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'farmstand.setOpen')?.payload).toEqual({ open: true }));
  });

  it.each(['light', 'dark'] as const)('keeps the desktop label compact and closes the farmstand in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings({ farmstand_open_until: inAnHour() })), 'farmstand.setOpen': ok(settings()) });
    renderWithProviders(<FarmstandSwitch shopId={SHOP} wide />, { colorScheme, accent: '#2255aa' });
    const toggle = await screen.findByRole('switch', { name: /^Farmstand open/ });
    expect(toggle).toBeChecked();
    expect(screen.getByText('Farmstand open')).toHaveStyle({ minHeight: 'fit-content' });
    expect(screen.getByText(/^Until /)).toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByRole('switch', { name: /^Farmstand open/ })).not.toBeChecked();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'farmstand.setOpen')?.payload).toEqual({ open: false }));
  });

  it('shows closed once the closing time has passed', async () => {
    stubShop({ 'settings.get': ok(settings({ farmstand_open_until: new Date(Date.now() - 1000).toISOString() })) });
    renderWithProviders(<FarmstandSwitch shopId={SHOP} wide={false} />);
    expect(await screen.findByRole('button', { name: 'Farmstand is closed. Tap to open it.' })).toBeInTheDocument();
  });

  it('shows nothing when the farmstand is turned off on the storefront', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ section_farmstand_on: 'FALSE' })) });
    renderWithProviders(<FarmstandSwitch shopId={SHOP} wide={false} />);
    await waitFor(() => expect(sentRequests(shop).some((r) => r.action === 'settings.get')).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
