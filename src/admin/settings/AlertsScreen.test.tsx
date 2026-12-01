import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { AlertsScreen } from './AlertsScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const TOPIC = 'bakedesk-abcdefghijkmnpqrstuvwx';

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { notify_email_on: 'TRUE', push_provider: 'none', ntfy_topic: '', site_url: '', ...values },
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AlertsScreen', () => {
  it.each(['light', 'dark'] as const)('saves the alert choices with this site’s address, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'alerts.save': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('switch', { name: /^Email me/ })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Back to More' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /^Phone alerts with the ntfy app/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText('Alerts saved')).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toEqual({
      emailOn: true,
      push: 'ntfy',
      siteUrl: `${window.location.origin}${window.location.pathname}`,
      reminderBalance: true,
      reminderPickup: true,
    });
    expect(screen.getByText(TOPIC)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy topic' })).toBeInTheDocument();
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

  it('shows the ntfy steps only once phone alerts are saved', async () => {
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /^Phone alerts with the ntfy app/ }));
    expect(screen.queryByText(TOPIC)).not.toBeInTheDocument();
    expect(screen.getByText(/Save to get your private topic/)).toBeInTheDocument();
  });

  it('sends a pasted ntfy access token once, and says when one is saved', async () => {
    const token = 'tk_abcdefghijklmnopqrstuvwxyz123';
    const shop = stubShop({
      'settings.get': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC })),
      'alerts.save': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC, ntfy_token: 'saved' })),
    });
    renderScreen();
    await userEvent.type(await screen.findByLabelText(/ntfy access token/), token);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText(/A token is saved/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toMatchObject({ ntfyToken: token });
    expect(screen.getByLabelText(/ntfy access token/)).toHaveValue('');
  });

  it('removes the saved token when phone alerts are turned off', async () => {
    const shop = stubShop({
      'settings.get': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC, ntfy_token: 'saved' })),
      'alerts.save': ok(settings()),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /^Phone alerts/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    await waitFor(() => expect(payloadOf(shop, 'alerts.save')).toMatchObject({ push: 'none', ntfyToken: '' }));
  });

  it('checks the token looks right before saving', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC })) });
    renderScreen();
    await userEvent.type(await screen.findByLabelText(/ntfy access token/), 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText(/starts with tk_/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toBeUndefined();
  });

  it('sends a test alert and says what happened', async () => {
    const shop = stubShop({
      'settings.get': ok(settings({ push_provider: 'ntfy', ntfy_topic: TOPIC })),
      'alerts.test': ok({ email: 'sent', push: 'failed', pushProblem: 'ntfy.sh answered 429: limit reached.' }),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send a test alert' }));
    expect(await screen.findByText('Email: sent. Check your inbox.')).toBeInTheDocument();
    expect(screen.getByText(/Phone alert: didn’t send/)).toBeInTheDocument();
    expect(screen.getByText(/ntfy.sh answered 429: limit reached/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.test')).toEqual({});
  });

  it('asks for a shop script update when the script doesn’t know alerts yet', async () => {
    stubShop({ 'settings.get': ok(settings()), 'alerts.save': fail('NOT_FOUND', 'Unknown action: alerts.save') });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('shows Try again when the settings can’t load', async () => {
    stubShop({ 'settings.get': fail('SERVER', 'The shop had a problem.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your alert settings', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('turns off saving and testing while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Save alerts' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send a test alert' })).toBeDisabled();
    expect(screen.getByText(/You’re offline/)).toBeInTheDocument();
  });
});
