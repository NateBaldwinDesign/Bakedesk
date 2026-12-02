import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { FaqRecord } from '../../logic/setupContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { StorefrontContentScreen } from './StorefrontContentScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: {
    about_text: 'Small-batch sourdough from my home kitchen.',
    policies_text: 'Orders need 3 days notice.',
    contact_email: 'hello@crumb.example',
    contact_phone: '',
    social_links_json: '[{"label":"Instagram","url":"https://instagram.com/crumb"}]',
    ...values,
  },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const faq = (faqId: string, question: string, changes: Partial<FaqRecord> = {}): FaqRecord => ({
  faqId,
  question,
  answer: 'Yes.',
  sort: 1,
  active: true,
  ...changes,
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/storefront']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/storefront" element={<StorefrontContentScreen />} />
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StorefrontContentScreen', () => {
  it.each(['light', 'dark'] as const)('shows the saved words and links, and saves changes, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const about = await screen.findByRole('textbox', { name: 'About your shop' });
    expect(about).toHaveValue('Small-batch sourdough from my home kitchen.');
    expect(screen.getByRole('textbox', { name: 'Policies' })).toHaveValue('Orders need 3 days notice.');
    expect(screen.getByRole('textbox', { name: 'Email to show customers' })).toHaveValue('hello@crumb.example');
    expect(screen.getByRole('textbox', { name: 'Link 1 name' })).toHaveValue('Instagram');
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Phone to show customers' }), '555-0100');
    await userEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Link 2 name' }), 'Facebook');
    await userEvent.type(screen.getByRole('textbox', { name: 'Link 2 web address' }), 'facebook.com/crumb');
    await userEvent.type(screen.getByRole('textbox', { name: 'Pickup address' }), '12 Oak St');
    await userEvent.click(screen.getByRole('switch', { name: /Offer delivery/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Terms' }), 'No refunds after baking.');
    await userEvent.click(screen.getByRole('switch', { name: /Ask customers to agree to the terms/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));

    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toEqual({
      default_pickup_address: '12 Oak St',
      delivery_on: 'TRUE',
      terms_text: 'No refunds after baking.',
      terms_required: 'TRUE',
      about_text: 'Small-batch sourdough from my home kitchen.',
      policies_text: 'Orders need 3 days notice.',
      contact_email: 'hello@crumb.example',
      contact_phone: '555-0100',
      social_links_json: JSON.stringify([
        { label: 'Instagram', url: 'https://instagram.com/crumb' },
        { label: 'Facebook', url: 'https://facebook.com/crumb' },
      ]),
      announcement_text: '',
      announcement_on: 'FALSE',
      announcement_from: '',
      announcement_until: '',
    });
  });

  it.each(['light', 'dark'] as const)('edits the news banner in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'settings.get': ok(settings({ announcement_text: 'Closed for Easter.', announcement_on: 'TRUE' })),
      'faq.list': ok({ faq: [] }),
      'settings.save': ok(settings()),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const text = await screen.findByRole('textbox', { name: 'Banner text' });
    expect(text).toHaveValue('Closed for Easter.');
    expect(screen.getByRole('switch', { name: /Show the banner/ })).toBeChecked();

    await userEvent.clear(text);
    await userEvent.type(text, 'Pie preorders open now!');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ announcement_text: 'Pie preorders open now!', announcement_on: 'TRUE' });
  });

  it('sets when the banner shows, and refuses an end before the start (BK-04)', async () => {
    const shop = stubShop({
      'settings.get': ok(settings({ announcement_text: 'Pie week!', announcement_on: 'TRUE', announcement_from: '2026-12-01' })),
      'faq.list': ok({ faq: [] }),
      'settings.save': ok(settings()),
    });
    renderScreen();
    const from = await screen.findByLabelText('Show from');
    expect(from).toHaveValue('2026-12-01');
    const until = screen.getByLabelText('Show until');
    await userEvent.type(until, '2026-11-20');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Pick a day on or after the first day')).toBeInTheDocument();
    await userEvent.clear(until);
    await userEvent.type(until, '2026-12-07');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ announcement_from: '2026-12-01', announcement_until: '2026-12-07' });
  });

  it('asks for banner text before showing the banner', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /Show the banner/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Add the banner text, or turn the banner off')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
  });

  it('asks for https:// links and a real email before saving', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    const url = await screen.findByRole('textbox', { name: 'Link 1 web address' });
    await userEvent.clear(url);
    await userEvent.type(url, 'instagram.com/crumb');
    const email = screen.getByRole('textbox', { name: 'Email to show customers' });
    await userEvent.clear(email);
    await userEvent.type(email, 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Start the web address with https://')).toBeInTheDocument();
    expect(screen.getByText('Use an email address like you@example.com')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
  });

  it('allows up to 8 links and removes one', async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ label: `Site ${i + 1}`, url: `https://example.com/${i}` }));
    stubShop({ 'settings.get': ok(settings({ social_links_json: JSON.stringify(eight) })), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Add a link' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove link 8' }));
    expect(screen.getByRole('button', { name: 'Add a link' })).toBeEnabled();
  });

  it('adds a question from the FAQ sheet', async () => {
    const added = faq('faq_1', 'Do you deliver?', { answer: 'Pickup only.' });
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'faq.save': ok({ faq: [added] }) });
    renderScreen();
    expect(await screen.findByText(/No questions yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Question' }), 'Do you deliver?');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Answer' }), 'Pickup only.');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save question' }));
    expect(await screen.findByText('Question saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'faq.save')?.payload).toEqual({
      faq: { question: 'Do you deliver?', answer: 'Pickup only.', active: true },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Do you deliver?')).toBeInTheDocument();
  });

  it('shows hidden questions, edits one and moves one down', async () => {
    const list = [faq('faq_1', 'Do you deliver?'), faq('faq_2', 'Gluten free?', { sort: 2, active: false })];
    const shop = stubShop({
      'settings.get': ok(settings()),
      'faq.list': ok({ faq: list }),
      'faq.reorder': ok({ faq: [list[1], list[0]] }),
      'faq.save': ok({ faq: list }),
    });
    renderScreen();
    const hidden = (await screen.findByText('Gluten free?')).closest('li')!;
    expect(within(hidden).getByText('Hidden')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move “Do you deliver?” up' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Move “Do you deliver?” down' }));
    expect(await screen.findByText('Order saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'faq.reorder')?.payload).toEqual({ faqIds: ['faq_2', 'faq_1'] });

    await userEvent.click(screen.getByRole('button', { name: 'Edit “Gluten free?”' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('switch', { name: /Show on storefront/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save question' }));
    expect(await screen.findByText('Question saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'faq.save')?.payload).toEqual({
      faq: { faqId: 'faq_2', question: 'Gluten free?', answer: 'Yes.', active: true },
    });
  });

  it("shows the shop's own message and Try again when the FAQ can't load", async () => {
    stubShop({
      'settings.get': ok(settings()),
      'faq.list': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.'),
    });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your questions')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('turns off saving while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [faq('faq_1', 'Do you deliver?')] }) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Save storefront details' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Add a question' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move “Do you deliver?” down' })).toBeDisabled();
    expect(screen.getAllByText(/You’re offline/).length).toBeGreaterThan(0);
  });

  it('links to the storefront', async () => {
    stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    const link = await screen.findByRole('link', { name: /View storefront/ });
    expect(link).toHaveAttribute('href', '/#/');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
