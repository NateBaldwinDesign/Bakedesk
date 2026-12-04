import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { AlertsScreen } from './AlertsScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { notify_email_on: 'TRUE', site_url: '', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/alerts']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/alerts" element={<AlertsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const payloadOf = (shop: ReturnType<typeof stubShop>, action: string) => sentRequests(shop).find((r) => r.action === action)?.payload;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AlertsScreen', () => {
  it.each(['light', 'dark'] as const)('saves the alert choices with this site’s address, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'alerts.save': ok(settings({ notify_email_on: 'FALSE' })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const email = await screen.findByRole('switch', { name: /^Email me/ });
    expect(email).toBeChecked();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    expect(screen.queryByText(/Telegram/)).not.toBeInTheDocument();
    await userEvent.click(email);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText('Alerts saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save alerts' })).toBeDisabled();
    await waitFor(() =>
      expect(payloadOf(shop, 'alerts.save')).toEqual({
        emailOn: false,
        siteUrl: `${window.location.origin}${window.location.pathname}`,
        reminderBalance: true,
        reminderPickup: true,
        soldOut: true,
      }),
    );
  });

  it('shows the saved sold-out choice and saves a change (BK-06)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ notify_sold_out_on: 'FALSE' })), 'alerts.save': ok(settings()) });
    renderScreen();
    const soldOut = await screen.findByRole('switch', { name: /^Sold-out alerts/ });
    expect(soldOut).not.toBeChecked();
    await userEvent.click(soldOut);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    await waitFor(() => expect(payloadOf(shop, 'alerts.save')).toMatchObject({ soldOut: true }));
  });

  it('shows the saved reminder choices and saves a change', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ reminder_pickup_on: 'FALSE' })), 'alerts.save': ok(settings()) });
    renderScreen();
    const balance = await screen.findByRole('switch', { name: /^Balance reminders/ });
    expect(balance).toBeChecked();
    expect(screen.getByRole('switch', { name: /^Pickup and delivery reminders/ })).not.toBeChecked();
    await userEvent.click(balance);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    await waitFor(() => expect(payloadOf(shop, 'alerts.save')).toMatchObject({ reminderBalance: false, reminderPickup: false }));
  });

  it('sends a test alert and says what happened', async () => {
    const shop = stubShop({
      'settings.get': ok(settings()),
      'alerts.test': ok({ email: 'limit' }),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send a test alert' }));
    expect(await screen.findByText(/Gmail’s daily email limit is reached/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.test')).toEqual({});
  });

  it('asks for a shop script update when the script doesn’t know alerts yet', async () => {
    stubShop({ 'settings.get': ok(settings()), 'alerts.test': fail('NOT_FOUND', 'Unknown action: alerts.test') });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send a test alert' }));
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('shows Try again when the settings can’t load', async () => {
    stubShop({ 'settings.get': fail('SERVER', 'The shop had a problem.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your alert settings', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('saves while offline and holds the change, but waits to send a test alert (D-134)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const soldOut = await screen.findByRole('switch', { name: /^Sold-out alerts/ });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('button', { name: 'Send a test alert' })).toBeDisabled();
    await userEvent.click(soldOut);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText('Alerts saved')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /^Sold-out alerts/ })).not.toBeChecked();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'alerts.save', payload: { soldOut: false } });
    expect(payloadOf(shop, 'alerts.save')).toBeUndefined();
  });
});
