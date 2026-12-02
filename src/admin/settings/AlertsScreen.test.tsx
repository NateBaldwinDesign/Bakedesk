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
const BOT_TOKEN = `123456789:AAH${'x1Y_'.repeat(8)}`;
const BOT = { push_provider: 'telegram', telegram_token: 'saved', telegram_bot: 'crumb_alerts_bot' };

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { notify_email_on: 'TRUE', push_provider: 'none', site_url: '', ...values },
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
    const shop = stubShop({ 'settings.get': ok(settings()), 'alerts.save': ok(settings({ push_provider: 'telegram' })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('switch', { name: /^Email me/ })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /^Phone alerts with Telegram/ }));
    expect(screen.getByText(/send \/newbot/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText('Alerts saved')).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toEqual({
      emailOn: true,
      push: 'telegram',
      siteUrl: `${window.location.origin}${window.location.pathname}`,
      reminderBalance: true,
      reminderPickup: true,
      soldOut: true,
    });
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

  it('sends a pasted bot token once, then shows how to connect the bot', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ push_provider: 'telegram' })), 'alerts.save': ok(settings(BOT)) });
    renderScreen();
    await userEvent.type(await screen.findByLabelText(/Bot token/), BOT_TOKEN);
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText(/@crumb_alerts_bot is saved/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toMatchObject({ telegramToken: BOT_TOKEN });
    expect(screen.getByLabelText(/Bot token/)).toHaveValue('');
    expect(screen.getByRole('link', { name: 'Open @crumb_alerts_bot in Telegram' })).toHaveAttribute('href', 'https://t.me/crumb_alerts_bot');
    expect(screen.getByRole('button', { name: 'Connect' })).toBeInTheDocument();
  });

  it('connects the bot and shows who it’s connected to', async () => {
    let connected = false;
    const shop = stubShop({
      'settings.get': () => ok(settings(connected ? { ...BOT, telegram_chat_id: '7001', telegram_chat_name: 'Nate' } : BOT)),
      'alerts.connectTelegram': () => {
        connected = true;
        return ok({ name: 'Nate' });
      },
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(/Connected to Nate/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect again' })).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.connectTelegram')).toEqual({});
  });

  it('says to message the bot first when nobody has', async () => {
    stubShop({ 'settings.get': ok(settings(BOT)), 'alerts.connectTelegram': ok({ name: null }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(/hasn’t had a message yet/)).toBeInTheDocument();
  });

  it('keeps the bot when phone alerts are turned off', async () => {
    const shop = stubShop({ 'settings.get': ok(settings(BOT)), 'alerts.save': ok(settings()) });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /^Phone alerts/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    await waitFor(() => expect(payloadOf(shop, 'alerts.save')).toMatchObject({ push: 'none' }));
    expect(payloadOf(shop, 'alerts.save')).not.toHaveProperty('telegramToken');
  });

  it('checks the token looks right before saving', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ push_provider: 'telegram' })) });
    renderScreen();
    await userEvent.type(await screen.findByLabelText(/Bot token/), 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
    expect(await screen.findByText(/doesn’t look like a Telegram bot token/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.save')).toBeUndefined();
  });

  it('sends a test alert and says what happened', async () => {
    const shop = stubShop({
      'settings.get': ok(settings(BOT)),
      'alerts.test': ok({ email: 'sent', push: 'failed', pushProblem: 'Telegram answered 403: Forbidden: bot was blocked by the user.' }),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send a test alert' }));
    expect(await screen.findByText('Email: sent. Check your inbox.')).toBeInTheDocument();
    expect(screen.getByText(/Phone alert: didn’t send/)).toBeInTheDocument();
    expect(screen.getByText(/Telegram answered 403: Forbidden/)).toBeInTheDocument();
    expect(payloadOf(shop, 'alerts.test')).toEqual({});
  });

  it('asks for a shop script update when the script doesn’t know alerts yet', async () => {
    stubShop({ 'settings.get': ok(settings()), 'alerts.save': fail('NOT_FOUND', 'Unknown action: alerts.save') });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /Sold-out alerts/ }));
    expect(screen.getByRole('button', { name: 'Save alerts' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save alerts' }));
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
