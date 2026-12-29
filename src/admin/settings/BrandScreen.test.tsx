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
import { saveQueue } from '../sync/saveQueue';
import { BrandScreen } from './BrandScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: {
    business_name: 'Crumb & Co',
    about_text: 'Small-batch sourdough from my home kitchen.',
    contact_email: 'hello@crumb.example',
    contact_phone: '',
    social_links_json: '[{"label":"Instagram","url":"https://instagram.com/crumb"}]',
    ...values,
  },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/brand']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/brand" element={<BrandScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const savedValues = (shop: ReturnType<typeof stubShop>) =>
  (sentRequests(shop).find((r) => r.action === 'settings.save')?.payload as { values: Record<string, string> }).values;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('BrandScreen', () => {
  it.each(['light', 'dark'] as const)('shows the logo, name, story, contact and links, and saves only those, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('textbox', { name: 'Shop name' })).toHaveValue('Crumb & Co');
    expect(screen.getByRole('heading', { name: 'Brand' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Logo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Header logo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Second header logo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our story photo' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Our story' })).toHaveValue('Small-batch sourdough from my home kitchen.');
    expect(screen.getByRole('textbox', { name: 'Email to show customers' })).toHaveValue('hello@crumb.example');
    expect(screen.getByRole('textbox', { name: 'Link 1 name' })).toHaveValue('Instagram');

    await userEvent.type(screen.getByRole('textbox', { name: 'Phone to show customers' }), '555-0100');
    await userEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Link 2 name' }), 'Facebook');
    await userEvent.type(screen.getByRole('textbox', { name: 'Link 2 web address' }), 'facebook.com/crumb');
    await userEvent.type(
      screen.getByRole('textbox', { name: 'License and business details' }),
      '  Cottage food license #12345{Enter}Crumb & Co LLC  ',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));

    expect(await screen.findByText('Brand saved')).toBeInTheDocument();
    expect(savedValues(shop)).toEqual({
      business_details: 'Cottage food license #12345\nCrumb & Co LLC',
      business_name: 'Crumb & Co',
      about_text: 'Small-batch sourdough from my home kitchen.',
      contact_email: 'hello@crumb.example',
      contact_phone: '555-0100',
      social_links_json: JSON.stringify([
        { label: 'Instagram', url: 'https://instagram.com/crumb' },
        { label: 'Facebook', url: 'https://facebook.com/crumb' },
      ]),
    });
  });

  it('shows or hides the About section from Our story, saving at once (VIS-01)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen();
    const toggle = await screen.findByRole('switch', { name: /Show on storefront/ });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    await waitFor(() => expect(savedValues(shop)).toEqual({ section_about_on: 'FALSE' }));
  });

  it('renames the shop everywhere, and won’t save a blank name', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen();
    const name = await screen.findByRole('textbox', { name: 'Shop name' });
    await userEvent.clear(name);
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Add your shop name')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);

    await userEvent.type(name, '  Sunday Crumb ');
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Brand saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ business_name: 'Sunday Crumb' });
    // Unchanged business details aren't sent, so Brand still saves on older scripts (D-170).
    expect(savedValues(shop)).not.toHaveProperty('business_details');
  });

  it('asks for https:// links and a real email before saving', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const url = await screen.findByRole('textbox', { name: 'Link 1 web address' });
    await userEvent.clear(url);
    await userEvent.type(url, 'instagram.com/crumb');
    const email = screen.getByRole('textbox', { name: 'Email to show customers' });
    await userEvent.clear(email);
    await userEvent.type(email, 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Start the web address with https://')).toBeInTheDocument();
    expect(screen.getByText('Use an email address like you@example.com')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
  });

  it.each(['light', 'dark'] as const)('saves a Full story link only when changed, and asks for https:// (BLOG-26, %s mode)', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const link = await screen.findByRole('textbox', { name: 'Full story link' });
    expect(link).toHaveValue('');
    await userEvent.type(link, 'http://annathanfarms.com/about');
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Use a full web address that starts with https://')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);

    await userEvent.clear(link);
    await userEvent.type(link, ' https://annathanfarms.com/about ');
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Brand saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ about_link_url: 'https://annathanfarms.com/about' });
  });

  it('allows up to 8 links and removes one', async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ label: `Site ${i + 1}`, url: `https://example.com/${i}` }));
    stubShop({ 'settings.get': ok(settings({ social_links_json: JSON.stringify(eight) })) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Add a link' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove link 8' }));
    expect(screen.getByRole('button', { name: 'Add a link' })).toBeEnabled();
  });

  it('wraps a very long story and shop name without losing them', async () => {
    const long = 'Sourdough '.repeat(200).trim();
    stubShop({ 'settings.get': ok(settings({ business_name: 'B'.repeat(80), about_text: long })) });
    renderScreen();
    expect(await screen.findByRole('textbox', { name: 'Our story' })).toHaveValue(long);
    expect(screen.getByRole('textbox', { name: 'Shop name' })).toHaveValue('B'.repeat(80));
  });

  it("shows the shop's own message and Try again when settings can't load", async () => {
    stubShop({ 'settings.get': fail('NOT_FOUND', 'The shop is resting.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your brand')).toBeInTheDocument();
    expect(screen.getByText('The shop is resting.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('saves while offline and holds the change to send later (D-134)', async () => {
    const mock = stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    const name = await screen.findByLabelText(/Shop name/);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.clear(name);
    await userEvent.type(name, 'Crumb Two');
    await userEvent.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(await screen.findByText('Brand saved')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'settings.save', payload: { values: { business_name: 'Crumb Two' } } });
    expect(sentRequests(mock).some((request) => request.action === 'settings.save')).toBe(false);
  });
});
