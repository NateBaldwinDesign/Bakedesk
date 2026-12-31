import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { DEFAULT_THANK_YOU } from '../../logic/thankYouTemplate';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { EmailsScreen } from './EmailsScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const theme = buildShopTheme(DEFAULT_ACCENT);

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { business_name: 'Annathan Farms', email_header_style: 'band', email_header_color: 'soft', email_button_color: 'accent', email_signoff: 'Thank you', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme,
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/emails']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/emails" element={<EmailsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const previewHtml = () => screen.getByTitle('Email preview').getAttribute('srcdoc') ?? '';
const payloadOf = (shop: ReturnType<typeof stubShop>, action: string) => sentRequests(shop).find((r) => r.action === action)?.payload;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.dispatchEvent(new Event('online'));
});

describe('EmailsScreen (EM-01)', () => {
  it.each(['light', 'dark'] as const)('chooses, previews and saves a Brand logo as the heading in %s mode', async (colorScheme) => {
    const fileId = 'b'.repeat(30);
    const values = { logo_file_id: 'a'.repeat(30), header_logo_file_id: fileId };
    const shop = stubShop({ 'settings.get': ok(settings(values)), 'settings.save': ok(settings({ ...values, email_header_logo: 'header' })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const choices = await screen.findByRole('radiogroup', { name: 'Email heading' });
    expect(screen.getByRole('radio', { name: 'Shop name' })).toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Logo height (pixels)' })).not.toBeInTheDocument();
    expect(choices.querySelector('input[value="header2"]')).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'Header logo' }));
    const height = screen.getByRole('textbox', { name: 'Logo height (pixels)' });
    expect(height).toHaveValue('96');
    expect(screen.getByRole('radio', { name: 'Left' })).toBeChecked();
    await userEvent.clear(height);
    await userEvent.type(height, '144');
    await userEvent.click(screen.getByRole('radio', { name: 'Center' }));
    expect(previewHtml()).toContain(`id=${fileId}&amp;sz=w1000" alt="Annathan Farms"`);
    expect(previewHtml()).toContain('height="144"');
    expect(previewHtml()).toContain('align="center" class="bd-pad bd-header"');
    await userEvent.click(screen.getByText('Alert to you'));
    expect(previewHtml()).toContain(`id=${fileId}&amp;sz=w1000" alt="Annathan Farms"`);
    await userEvent.click(screen.getByText('Dark'));
    expect(previewHtml()).toContain(`id=${fileId}&amp;sz=w1000" alt="Annathan Farms"`);
    expect(previewHtml()).toContain('height="144"');
    expect(previewHtml()).toContain('align="center" class="bd-pad bd-header"');
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toMatchObject({
      values: { email_header_logo: 'header', email_header_logo_height: '144', email_header_logo_align: 'center' },
    }));
  });

  it('loads the saved size and position, and refuses an empty height', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({
      email_header_logo: 'logo', logo_file_id: 'a'.repeat(30),
      email_header_logo_height: '160', email_header_logo_align: 'center',
    })), 'settings.save': ok(settings({ email_header_logo: '' })) });
    renderScreen();
    const height = await screen.findByRole('textbox', { name: 'Logo height (pixels)' });
    expect(height).toHaveValue('160');
    expect(screen.getByRole('radio', { name: 'Center' })).toBeChecked();
    await userEvent.clear(height);
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText('Use a whole number from 32 to 192.')).toBeInTheDocument();
    expect(payloadOf(shop, 'settings.save')).toBeUndefined();
    await userEvent.click(screen.getByRole('radio', { name: 'Shop name' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toMatchObject({ values: { email_header_logo: '' } }));
    expect(payloadOf(shop, 'settings.save')).not.toHaveProperty('values.email_header_logo_height');
  });

  it('opens a saved logo choice and allows returning to the shop name when the logo is removed', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ email_header_logo: 'header' })), 'settings.save': ok(settings({ email_header_logo: '' })) });
    renderScreen();
    await screen.findByRole('radiogroup', { name: 'Email heading' });
    expect(screen.getByRole('radio', { name: /Header logo/ })).toBeChecked();
    expect(previewHtml().split('<tr><td class="bd-pad bd-text"')[0]).not.toContain('<img');
    await userEvent.click(screen.getByRole('radio', { name: 'Shop name' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toMatchObject({ values: { email_header_logo: '' } }));
  });

  it.each(['light', 'dark'] as const)('shows the saved choices and a preview with the shop name, in %s mode', async (colorScheme) => {
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const headerColors = await screen.findByRole('radiogroup', { name: /Header color/ });
    expect(headerColors.querySelector('input[value="soft"]')).toBeChecked();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Sign-off/ })).toHaveValue('Thank you');
    expect(previewHtml()).toContain('Annathan Farms');
    expect(previewHtml()).toContain(theme.roles.light.accentTint);
  });

  it('updates the preview as the baker picks, and shows the dark colors when asked', async () => {
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const headerColors = await screen.findByRole('radiogroup', { name: /Header color/ });
    await userEvent.click(headerColors.querySelector('input[value="contrast"]') as HTMLElement);
    expect(previewHtml()).toContain(theme.roles.light.text);
    await userEvent.click(screen.getByText('Dark'));
    expect(previewHtml()).toContain(theme.roles.dark.background);
    await userEvent.click(screen.getByText('Plain'));
    expect(screen.queryByRole('radiogroup', { name: /Header color/ })).not.toBeInTheDocument();
  });

  it('saves the choices and then lets the baker send a test email', async () => {
    const shop = stubShop({
      'settings.get': ok(settings()),
      'settings.save': ok(settings({ email_button_color: 'contrast', email_signoff: 'Warmly, Anna' })),
      'emails.test': ok({ email: 'sent' }),
    });
    renderScreen();
    const signoff = await screen.findByRole('textbox', { name: /Sign-off/ });
    await userEvent.clear(signoff);
    await userEvent.type(signoff, 'Warmly, Anna');
    const buttonColors = screen.getByRole('radiogroup', { name: /Button color/ });
    await userEvent.click(buttonColors.querySelector('input[value="contrast"]') as HTMLElement);
    expect(screen.getByRole('button', { name: 'Send me a test email' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText('Emails saved')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send me a test email' }));
    expect(await screen.findByText('Test email sent. Check your inbox.')).toBeInTheDocument();
    expect(payloadOf(shop, 'settings.save')).toEqual({
      values: { email_header_style: 'band', email_header_logo: '', email_header_color: 'soft', email_button_color: 'contrast', email_signoff: 'Warmly, Anna', email_background: 'page' },
    });
    // The test email goes out only after the saved look reaches the Sheet.
    const actions = sentRequests(shop).map((r) => r.action);
    expect(actions.indexOf('settings.save')).toBeLessThan(actions.indexOf('emails.test'));
  });

  it('lets the baker pick a theme background or type a custom one, and saves it', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings({ email_background: '#C8E0F0' })) });
    renderScreen();
    const backgrounds = await screen.findByRole('radiogroup', { name: /Background/ });
    expect(backgrounds.querySelector('input[value="page"]')).toBeChecked();
    await userEvent.click(backgrounds.querySelector('input[value="accent"]') as HTMLElement);
    expect(previewHtml()).toContain(`<body class="bd-page" style="margin:0;padding:0;background-color:${theme.roles.light.accent}">`);
    await userEvent.click(backgrounds.querySelector('input[value="custom"]') as HTMLElement);
    const code = screen.getByRole('textbox', { name: /Background color/ });
    expect(code).toHaveValue(theme.roles.light.background);
    await userEvent.clear(code);
    await userEvent.type(code, 'blue');
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText('Use # and six letters or numbers.')).toBeInTheDocument();
    await userEvent.clear(code);
    await userEvent.type(code, '#c8e0f0');
    expect(previewHtml()).toContain('background-color:#C8E0F0');
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText('Emails saved')).toBeInTheDocument();
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toMatchObject({ values: { email_background: '#C8E0F0' } }));
  });

  it('opens a saved custom background on Custom color', async () => {
    stubShop({ 'settings.get': ok(settings({ email_background: '#C8E0F0' })) });
    renderScreen();
    const backgrounds = await screen.findByRole('radiogroup', { name: /Background/ });
    expect(backgrounds.querySelector('input[value="custom"]')).toBeChecked();
    expect(screen.getByRole('textbox', { name: /Background color/ })).toHaveValue('#C8E0F0');
  });

  it('explains when Gmail’s daily limit stops the test', async () => {
    stubShop({ 'settings.get': ok(settings()), 'emails.test': ok({ email: 'limit' }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send me a test email' }));
    expect(await screen.findByText(/daily email limit is reached/)).toBeInTheDocument();
  });

  it('asks for a script update when the shop script is too old for test emails', async () => {
    stubShop({ 'settings.get': ok(settings()), 'emails.test': fail('NOT_FOUND', 'Unknown action') });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Send me a test email' }));
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('shows an error with Try again when settings don’t load', async () => {
    stubShop({ 'settings.get': fail('NOT_FOUND', 'Unknown action') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your email settings')).toBeInTheDocument();
    expect(screen.getByText(/Update your shop script/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps a very long shop name inside the preview', async () => {
    stubShop({ 'settings.get': ok(settings({ business_name: 'Annathan '.repeat(20).trim() })) });
    renderScreen();
    await screen.findByTitle('Email preview');
    expect(previewHtml()).toContain('word-break');
  });

  it('saves while offline and holds the change, but waits to send a test email (D-134)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const signoff = await screen.findByRole('textbox', { name: /Sign-off/ });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.clear(signoff);
    await userEvent.type(signoff, 'Warmly');
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText('Emails saved')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'settings.save', payload: { values: { email_signoff: 'Warmly' } } });
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('button', { name: 'Send me a test email' })).toBeDisabled();
  });
});

describe('Thank-you email (DELIVERY-01)', () => {
  it.each(['light', 'dark'] as const)('is off at first, and previews and saves the baker’s own words in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const on = await screen.findByRole('switch', { name: 'Send the thank-you email' });
    expect(on).not.toBeChecked();
    await userEvent.click(screen.getByText('Thank-you'));
    expect(previewHtml()).toContain('Leave a review');
    const message = screen.getByRole('textbox', { name: 'Message' });
    await userEvent.clear(message);
    await userEvent.type(message, 'Hi ');
    await userEvent.click(screen.getByRole('button', { name: 'Add first name' }));
    expect(message).toHaveValue('Hi {customerFirstName}');
    await userEvent.click(on);
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toMatchObject({ values: { thank_you_on: 'TRUE', thank_you_message: 'Hi {customerFirstName}' } }));
  });

  it('stops an unknown fill-in, and can go back to the original wording', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const message = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.clear(message);
    await userEvent.type(message, 'Hi {{nobody}');
    await userEvent.click(screen.getByRole('button', { name: 'Save emails' }));
    expect(await screen.findByText(/\{nobody\}/, { selector: 'p' })).toBeInTheDocument();
    expect(payloadOf(shop, 'settings.save')).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: 'Use the original wording' }));
    expect(message).toHaveValue(DEFAULT_THANK_YOU.message);
  });
});
