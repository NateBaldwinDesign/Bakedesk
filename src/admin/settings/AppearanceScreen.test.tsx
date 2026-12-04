import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { AppProviders } from '../../AppProviders';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT, DEFAULT_TINT } from '../../logic/theme';
import { resolveShopTheme } from '../../theme/ShopThemeProvider';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { AppearanceScreen } from './AppearanceScreen';

const SHOP = `AKfycb${'b'.repeat(60)}`;
const TERRACOTTA = '#B5552F';
const WHEAT = '#C9A66B';

const SAGE = '#638E59';

const settingsFor = (accent: string, accentInvalid = false, tint = ''): SettingsData => ({
  settings: { accent_color: accent, tint_color: tint },
  accentColor: accent,
  accentInvalid,
  theme: buildShopTheme(accent, tint || DEFAULT_TINT),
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
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AppearanceScreen', () => {
  it.each(['light', 'dark'] as const)('shows the saved color with a light and dark preview in %s mode', async (colorScheme) => {
    stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)) });
    renderScreen({ colorScheme, accent: TERRACOTTA });
    expect(screen.getByLabelText('Loading your colors')).toBeInTheDocument();
    expect(await screen.findByLabelText('Accent color')).toHaveValue(TERRACOTTA);
    expect(screen.getByRole('region', { name: 'Light mode preview' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Dark mode preview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toHaveAttribute('href', '/admin/more');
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
    expect(resolveShopTheme(undefined, SHOP).accent).toBe(WHEAT);
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({
        action: 'settings.save',
        token: SESSION_TOKEN,
        payload: { values: { accent_color: WHEAT } },
      }),
    );
  });

  it.each(['light', 'dark'] as const)('picks a background tint apart from the accent and saves both in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'settings.get': ok(settingsFor(TERRACOTTA)),
      'settings.save': ok(settingsFor(TERRACOTTA, false, SAGE)),
    });
    renderScreen({ colorScheme, accent: TERRACOTTA });
    expect(await screen.findByLabelText('Tint color')).toHaveValue(DEFAULT_TINT);
    expect(screen.getByRole('button', { name: 'Use the Warm tint' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Use the Sage tint' }));
    expect(screen.getByLabelText('Tint color')).toHaveValue(SAGE);
    expect(screen.getByLabelText('Accent color')).toHaveValue(TERRACOTTA);
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { accent_color: TERRACOTTA, tint_color: SAGE } } }),
    );
  });

  it.each(['light', 'dark'] as const)('keeps the exact color on light-mode buttons when asked, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(WHEAT)), 'settings.save': ok(settingsFor(WHEAT)) });
    renderScreen({ colorScheme, accent: WHEAT });
    const light = await screen.findByRole('radiogroup', { name: 'Light mode buttons' });
    const dark = screen.getByRole('radiogroup', { name: 'Dark mode buttons' });
    expect(within(light).getByRole('radio', { name: 'Adjusted' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();

    await userEvent.click(within(light).getByRole('radio', { name: 'My color' }));
    expect(within(dark).getByRole('radio', { name: 'Adjusted' })).toBeChecked();
    // Light-mode buttons now use Wheat itself, so there is nothing left to explain.
    expect(screen.queryByText('We adjusted your color slightly so text and buttons stay easy to read.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({
        payload: { values: { accent_color: WHEAT, exact_buttons_light: 'TRUE', exact_buttons_dark: 'FALSE' } },
      }),
    );
  });

  it.each(['light', 'dark'] as const)('picks a secondary color for section labels and saves it in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)), 'settings.save': ok(settingsFor(TERRACOTTA)) });
    renderScreen({ colorScheme, accent: TERRACOTTA });
    expect(await screen.findByLabelText('Secondary color')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Use no secondary color' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Use Plum as the secondary color' }));
    expect(screen.getByLabelText('Secondary color')).toHaveValue('#6E3B5C');
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { accent_color: TERRACOTTA, secondary_color: '#6E3B5C' } } }),
    );
  });

  it('turns the secondary color off with None and refuses colors it can’t read', async () => {
    const saved = { ...settingsFor(DEFAULT_ACCENT), settings: { accent_color: DEFAULT_ACCENT, tint_color: '', secondary_color: '#6E3B5C' } };
    const shop = stubShop({ 'settings.get': ok(saved), 'settings.save': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    const input = await screen.findByLabelText('Secondary color');
    expect(input).toHaveValue('#6E3B5C');
    await userEvent.clear(input);
    await userEvent.type(input, 'plum');
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Use no secondary color' }));
    expect(input).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() => expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { secondary_color: '' } } }));
  });

  it.each(['light', 'dark'] as const)('sets background lightness and card contrast and saves them in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)), 'settings.save': ok(settingsFor(TERRACOTTA)) });
    renderScreen({ colorScheme, accent: TERRACOTTA });
    const contrast = await screen.findByRole('slider', { name: 'Card contrast' });
    expect(contrast).toHaveAttribute('aria-valuenow', '5');
    expect(screen.getByRole('slider', { name: 'Light mode background' })).toHaveAttribute('aria-valuenow', '99');
    expect(screen.getByRole('slider', { name: 'Dark mode background' })).toHaveAttribute('aria-valuenow', '15');
    expect(screen.getByRole('button', { name: 'Use the standard background' })).toBeDisabled();

    contrast.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    screen.getByRole('slider', { name: 'Dark mode background' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({
        payload: { values: { background_light: '', background_dark: '16', card_contrast: '7' } },
      }),
    );
  });

  it('puts a changed background back to standard', async () => {
    const levels = { accent_color: DEFAULT_ACCENT, tint_color: '', background_light: '94', background_dark: '20', card_contrast: '12' };
    const saved = { ...settingsFor(DEFAULT_ACCENT), settings: levels };
    const shop = stubShop({ 'settings.get': ok(saved), 'settings.save': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    expect(await screen.findByRole('slider', { name: 'Card contrast' })).toHaveAttribute('aria-valuenow', '12');
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Use the standard background' }));
    expect(screen.getByRole('slider', { name: 'Light mode background' })).toHaveAttribute('aria-valuenow', '99');
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() =>
      expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { background_light: '', background_dark: '', card_contrast: '' } } }),
    );
  });

  it("explains when the Sheet's secondary color couldn't be read", async () => {
    const saved = { ...settingsFor(DEFAULT_ACCENT), settings: { accent_color: DEFAULT_ACCENT, tint_color: '', secondary_color: 'plum' } };
    stubShop({ 'settings.get': ok(saved) });
    renderScreen();
    expect(await screen.findByText("Your Sheet's secondary color couldn't be read")).toBeInTheDocument();
  });

  it('turns the tint off with None', async () => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)), 'settings.save': ok(settingsFor(DEFAULT_ACCENT, false, 'none')) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Use the None tint' }));
    expect(screen.getByLabelText('Tint color')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    await waitFor(() => expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { tint_color: 'none' } } }));
  });

  it('shows a color picker for any tint only when asked', async () => {
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Pick any color' }));
    expect(screen.getByRole('button', { name: 'Hide color picker' })).toHaveAttribute('aria-expanded', 'true');
    const input = screen.getByLabelText('Tint color');
    await userEvent.clear(input);
    await userEvent.type(input, 'beige');
    expect(screen.getByText(`Use a color like ${DEFAULT_TINT}.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save colors' })).toBeDisabled();
  });

  it("explains when the Sheet's tint couldn't be read", async () => {
    stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT, false, 'beige')) });
    renderScreen();
    expect(await screen.findByText("Your Sheet's tint couldn't be read")).toBeInTheDocument();
    expect(screen.getByLabelText('Tint color')).toHaveValue(DEFAULT_TINT);
  });

  it('resets to the default rust red', async () => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(TERRACOTTA)), 'settings.save': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Reset to rust red' }));
    await waitFor(() => expect(sentRequests(shop).at(-1)).toMatchObject({ payload: { values: { accent_color: DEFAULT_ACCENT } } }));
    expect(await screen.findByRole('button', { name: 'Reset to rust red' })).toBeDisabled();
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

  it('says when the shop script is out of date, with a way to try again', async () => {
    stubShop({ 'settings.get': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.') });
    renderScreen();
    expect(await screen.findByText('This shop does not know that action. The shop script may be out of date.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('saves colors while offline, changes the theme at once and holds the change to send later (D-134)', async () => {
    const shop = stubShop({ 'settings.get': ok(settingsFor(DEFAULT_ACCENT)) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Use Terracotta' }));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(screen.getByRole('button', { name: 'Save colors' }));
    expect(await screen.findByText('Colors saved')).toBeInTheDocument();
    expect(resolveShopTheme(undefined, SHOP).accent).toBe(TERRACOTTA);
    expect(screen.getByRole('button', { name: 'Reset to rust red' })).toBeEnabled();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'settings.save', payload: { values: { accent_color: TERRACOTTA } } });
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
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
