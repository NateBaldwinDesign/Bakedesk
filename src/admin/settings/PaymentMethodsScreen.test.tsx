import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { PaymentMethodsScreen } from './PaymentMethodsScreen';

const SHOP = `AKfycb${'p'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: {
    deposit_mode: 'percent',
    deposit_value: '50',
    venmo_handle: '@crumbco',
    cashapp_cashtag: '',
    paypal_handle: '',
    zelle_contact: '',
    payment_notes: '',
    ...values,
  },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/payments']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/payments" element={<PaymentMethodsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const savedValues = (shop: ReturnType<typeof stubShop>) =>
  (sentRequests(shop).find((r) => r.action === 'settings.save')?.payload as { values: Record<string, string> } | undefined)?.values;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PaymentMethodsScreen', () => {
  it.each(['light', 'dark'] as const)('shows the saved settings and saves changes, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('textbox', { name: 'Venmo username' })).toHaveValue('@crumbco');
    expect(screen.getByRole('radio', { name: 'Percent of the total' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Deposit percent' })).toHaveValue('50');
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Flat amount' }));
    const amount = screen.getByRole('textbox', { name: 'Deposit amount' });
    await userEvent.clear(amount);
    await userEvent.type(amount, '20');
    await userEvent.type(screen.getByRole('textbox', { name: 'Cash App $cashtag' }), '$crumbco');
    await userEvent.type(screen.getByRole('textbox', { name: 'Zelle email or phone' }), 'pay@crumb.test');
    await userEvent.type(screen.getByRole('textbox', { name: 'Payment notes' }), 'Deposits are non-refundable.');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment settings' }));

    expect(await screen.findByText('Payment settings saved')).toBeInTheDocument();
    expect(savedValues(shop)).toEqual({
      deposit_mode: 'flat',
      deposit_value: '20',
      venmo_handle: '@crumbco',
      cashapp_cashtag: '$crumbco',
      paypal_handle: '',
      zelle_contact: 'pay@crumb.test',
      payment_notes: 'Deposits are non-refundable.',
    });
  });

  it('hides the amount when there is no deposit', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen();
    await userEvent.click(await screen.findByRole('radio', { name: 'No deposit' }));
    expect(screen.queryByRole('textbox', { name: /Deposit percent|Deposit amount/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save payment settings' }));
    expect(await screen.findByText('Payment settings saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ deposit_mode: 'none', deposit_value: '50' });
  });

  it('warns when a username won’t make a Pay button, but still saves', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ paypal_handle: 'my paypal' })), 'settings.save': ok(settings()) });
    renderScreen();
    expect(await screen.findByText(/won’t get a PayPal button/)).toBeInTheDocument();
    expect(screen.queryByText(/won’t get a Venmo button/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Payment notes' }), 'Thanks!');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment settings' }));
    expect(await screen.findByText('Payment settings saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ paypal_handle: 'my paypal' });
  });

  it('asks for a sensible deposit before saving', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ deposit_value: '' })) });
    renderScreen();
    const percent = await screen.findByRole('textbox', { name: 'Deposit percent' });
    await userEvent.type(percent, '150');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment settings' }));
    expect(await screen.findByText('Use a percent from 0 to 100.')).toBeInTheDocument();
    expect(savedValues(shop)).toBeUndefined();
  });

  it("shows the shop's message when saving fails", async () => {
    stubShop({
      'settings.get': ok(settings()),
      'settings.save': fail('BAD_REQUEST', 'deposit_value: use a number.'),
    });
    renderScreen();
    await userEvent.type(await screen.findByRole('textbox', { name: 'Payment notes' }), 'Thanks!');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment settings' }));
    expect(await screen.findByText('Couldn’t save your payment settings')).toBeInTheDocument();
    expect(screen.getByText('deposit_value: use a number.')).toBeInTheDocument();
  });

  it('shows Try again when the settings can’t load', async () => {
    stubShop({ 'settings.get': fail('SERVER', 'The shop had a problem.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your payment settings', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps Save greyed out until something changes', async () => {
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Save payment settings' })).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Payment notes' }), 'Thanks!');
    expect(screen.getByRole('button', { name: 'Save payment settings' })).toBeEnabled();
  });

  it('turns off saving while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Save payment settings' })).toBeDisabled();
    expect(screen.getByText(/You’re offline/)).toBeInTheDocument();
  });
});
