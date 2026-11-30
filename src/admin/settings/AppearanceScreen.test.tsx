import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { AppProviders } from '../../AppProviders';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { resolveShopTheme } from '../../theme/ShopThemeProvider';
import { saveSessionToken } from '../auth/session';
import { AppearanceScreen } from './AppearanceScreen';

const SHOP = `AKfycb${'b'.repeat(60)}`;
const TERRACOTTA = '#B5552F';
const WHEAT = '#C9A66B';

const settingsFor = (accent: string, accentInvalid = false): SettingsData => ({
  settings: { accent_color: accent },
  accentColor: accent,
  accentInvalid,
  theme: buildShopTheme(accent),
});

const screenAtRoute = (
  <MemoryRouter initialEntries={['/admin/more/appearance']}>
    <Routes>
      <Route element={<Outlet context={{ shopId: SHOP }} />}>
        <Route path="/admin/more/appearance" element={<AppearanceScreen />} />
      </Route>
    </Routes>
  </MemoryRouter>
);

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) => renderWithProviders(screenAtRoute, options);

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => vi.unstubAllGlobals());

describe('AppearanceScreen', () => {
  it.each(['light', 'dark'] as const)('shows the saved color with a light and dark preview in %s mode', async (colorScheme) => {
    stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)) });
    renderScreen({ colorScheme, accent: TERRACOTTA });
    expect(screen.getByLabelText('Loading your colors')).toBeInTheDocument();
    expect(await screen.findByLabelText('Accent color')).toHaveValue(TERRACOTTA);
    expect(screen.getByRole('region', { name: 'Light mode preview' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Dark mode preview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to More' })).toHaveAttribute('href', '/admin/more');
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();
  });

  it('previews a ready-made color, says when it was adjusted, and saves it to the Sheet', async () => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)), 'settings.save': ok(settingsFor(WHEAT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Use Wheat' }));
    expect(screen.getByLabelText('Accent color')).toHaveValue(WHEAT);
    expect(await screen.findByText('We adjusted your color slightly so text and buttons stay easy to read.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    expect(await screen.findByText('Colors saved')).toBeInTheDocument();
    expect(sentRequests(shop).at(-1)).toMatchObject({
      action: 'settings.save',
      token: SESSION_TOKEN,
      payload: { values: { accent_color: WHEAT } },
    });
    expect(resolveShopTheme(undefined, SHOP).accent).toBe(WHEAT);
  });

  it('resets to the default olive green', async () => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)), 'settings.save': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Reset to olive green' }));
    await waitFor(() => expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { accent_color: DEFAULT_ACCENT } } }));
    expect(await screen.findByRole('button', { name: 'Reset to olive green' })).toBeDisabled();
  });

  it('refuses to save something that is not a color', async () => {
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    const input = await screen.findByLabelText('Accent color');
    await userEvent.clear(input);
    await userEvent.type(input, 'olive');
    expect(screen.getByText(`Use a color like ${DEFAULT_ACCENT}.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();
  });

  it("explains when the Sheet's color couldn't be read", async () => {
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT, true)) });
    renderScreen();
    expect(await screen.findByText("Your Sheet's color couldn't be read")).toBeInTheDocument();
  });

  it("shows the shop's own message when saving fails", async () => {
    stubShop({
      'settings.get': ok(settingsFor(DEFAULT_ACCENT)),
      'settings.save': fail('BAD_REQUEST', 'accent_color: use a color like #4F5D2F.'),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Use Terracotta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    expect(await screen.findByText('accent_color: use a color like #4F5D2F.')).toBeInTheDocument();
  });

  it('says when the shop script is out of date, with a way to try again', async () => {
    stubShop({ 'settings.get': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.') });
    renderScreen();
    expect(await screen.findByText('This shop does not know that action. The shop script may be out of date.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps saving off while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Use Terracotta' }));
    expect(screen.getByText("You're offline. Connect to the internet to save your colors.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();
    vi.restoreAllMocks();
  });

  it("lets this device choose light, dark or the phone's own setting", async () => {
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)) });
    // Not forced to one scheme here, so the device's own choice is used.
    render(<AppProviders>{screenAtRoute}</AppProviders>);
    expect(screen.getByRole('radio', { name: 'Automatic' })).toBeChecked();
    await userEvent.click(screen.getByText('Dark'));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark');
  });
});
