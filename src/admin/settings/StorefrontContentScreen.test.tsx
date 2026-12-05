import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { FaqRecord } from '../../logic/setupContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { StorefrontContentScreen } from './StorefrontContentScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: {
    business_name: 'Crumb & Co',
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
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StorefrontContentScreen', () => {
  it.each(['light', 'dark'] as const)('shows the saved words and saves changes, leaving brand details to Brand, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('textbox', { name: 'Policies' })).toHaveValue('Orders need 3 days notice.');
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    for (const moved of ['Shop name', 'Our story', 'About your shop', 'Email to show customers', 'Link 1 name']) {
      expect(screen.queryByRole('textbox', { name: moved })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { name: 'Logo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Our story photo' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Pickup address' }), '12 Oak St');
    await userEvent.click(screen.getByRole('switch', { name: /Offer delivery/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Terms' }), 'No refunds after baking.');
    await userEvent.click(screen.getByRole('switch', { name: /Ask customers to agree to the terms/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));

    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toEqual({
      header_name_on: 'TRUE',
      header_logo: 'logo',
      header_logo_dark: '',
      header_logo_color: '',
      header_logo_color_dark: '',
      default_pickup_address: '12 Oak St',
      delivery_on: 'TRUE',
      terms_text: 'No refunds after baking.',
      terms_required: 'TRUE',
      policies_text: 'Orders need 3 days notice.',
      hero_eyebrow: '',
      hero_icons: '',
      tagline: '',
      hero_text: '',
      hero_show_lead_time: 'TRUE',
      hero_show_handoff: 'TRUE',
      hero_show_location: 'FALSE',
      hero_location: '',
      hero_logo_on: 'FALSE',
      hero_logo_shape: 'circle',
      lead_time_days: '3',
      cta_title: '',
      cta_text: '',
      cta_button: '',
    });
  }, 20_000);

  it.each(['light', 'dark'] as const)(
    'edits the top of the storefront, the days ahead and the special request panel in %s mode (SF-R06)',
    async (colorScheme) => {
      const shop = stubShop({
        'settings.get': ok(settings({ tagline: 'Small-batch bakes', lead_time_days: '3', delivery_on: 'FALSE', cta_on: 'TRUE' })),
        'faq.list': ok({ faq: [] }),
        'settings.save': ok(settings()),
      });
      renderScreen({ colorScheme, accent: '#2255aa' });
      const headline = await screen.findByRole('textbox', { name: 'Headline' });
      expect(headline).toHaveValue('Small-batch bakes');
      expect(screen.getByRole('switch', { name: /Show “Order 3 days ahead”/ })).toBeChecked();
      expect(screen.getByRole('switch', { name: /Show “Pickup only”/ })).toBeChecked();

      await userEvent.click(screen.getByRole('switch', { name: /Offer delivery/ }));
      expect(screen.getByRole('switch', { name: /Show “Pickup or delivery”/ })).toBeInTheDocument();
      const days = screen.getByRole('textbox', { name: 'Days ahead to order' });
      await userEvent.clear(days);
      await userEvent.type(days, '1');
      expect(screen.getByRole('switch', { name: /Show “Order 1 day ahead”/ })).toBeInTheDocument();

      const eyebrow = screen.getByRole('textbox', { name: 'Eyebrow' });
      expect(eyebrow).toHaveAttribute('placeholder', 'Crumb & Co');
      await userEvent.type(eyebrow, 'Fresh from Maple Grove');
      await userEvent.clear(headline);
      await userEvent.type(headline, 'Pies worth the wait');
      await userEvent.type(screen.getByRole('textbox', { name: 'Description' }), 'Baked to order in Maple Grove.');
      await userEvent.click(screen.getByRole('switch', { name: /Show “Order 1 day ahead”/ }));
      await userEvent.type(screen.getByRole('textbox', { name: 'Panel heading' }), 'Planning a party?');
      await userEvent.type(screen.getByRole('textbox', { name: 'Panel text' }), 'Ask about trays.');
      await userEvent.type(screen.getByRole('textbox', { name: 'Button words' }), 'Ask me');
      await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));

      expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
      expect(savedValues(shop)).toMatchObject({
        hero_eyebrow: 'Fresh from Maple Grove',
        tagline: 'Pies worth the wait',
        hero_text: 'Baked to order in Maple Grove.',
        hero_show_lead_time: 'FALSE',
        hero_show_handoff: 'TRUE',
        lead_time_days: '1',
        delivery_on: 'TRUE',
        cta_title: 'Planning a party?',
        cta_text: 'Ask about trays.',
        cta_button: 'Ask me',
      });
    },
    20_000,
  );

  it('shows the saved hero icons and saves the baker’s picks, blank for the usual three (SF-HEROICONS-01)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ hero_icons: 'cake,cookie,lemon' })), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen();
    const left = await screen.findByRole('combobox', { name: 'Left icon' });
    expect(left).toHaveValue('cake');
    expect(screen.getByRole('combobox', { name: 'Middle icon' })).toHaveValue('cookie');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Right icon' }), 'Chicken');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ hero_icons: 'cake,cookie,chicken' });
  });

  it.each(['light', 'dark'] as const)('turns on the shop location with a map pin and needs the town in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const pin = await screen.findByRole('switch', { name: /Show your location/ });
    expect(pin).not.toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Location' })).not.toBeInTheDocument();

    await userEvent.click(pin);
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Add your town, or turn the location off')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Location' }), ' Prescott Valley, AZ ');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ hero_show_location: 'TRUE', hero_location: 'Prescott Valley, AZ' });
  });

  it.each(['light', 'dark'] as const)('turns on the logo on the cover photo and picks its shape in %s mode (HERO-LOGO-01)', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const logo = await screen.findByRole('switch', { name: /Show your logo on your cover photo/ });
    expect(logo).not.toBeChecked();
    expect(screen.queryByRole('radiogroup', { name: 'Logo shape' })).not.toBeInTheDocument();

    await userEvent.click(logo);
    expect(screen.getByRole('radio', { name: 'Circle' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Rounded square' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ hero_logo_on: 'TRUE', hero_logo_shape: 'rounded' });
  });

  it('hides the shop name in the header and picks the header logo (SF-HEADER-01)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen();
    const name = await screen.findByRole('switch', { name: /Show your shop name in the header/ });
    expect(name).toBeChecked();
    const light = screen.getByRole('radiogroup', { name: 'Logo in light mode' });
    const dark = screen.getByRole('radiogroup', { name: 'Logo in dark mode' });
    expect(within(light).getByRole('radio', { name: 'Main logo' })).toBeChecked();
    expect(within(light).getByRole('radio', { name: /^Header logo/ })).toBeDisabled();
    expect(within(light).getByRole('radio', { name: /^Second header logo/ })).toBeDisabled();
    expect(within(dark).getByRole('radio', { name: 'Same as light mode' })).toBeChecked();
    expect(within(dark).getByRole('radio', { name: /^Second header logo/ })).toBeDisabled();
    await userEvent.click(name);
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ header_name_on: 'FALSE', header_logo: 'logo', header_logo_dark: '' });
  });

  it.each(['light', 'dark'] as const)('picks a header logo for light mode and another for dark mode once Brand has them (SF-HEADER-02, %s)', async (colorScheme) => {
    const withHeaderLogos = settings({ header_logo_file_id: 'header_logo_000000000000000', header_logo_2_file_id: 'header_logo_200000000000000' });
    const shop = stubShop({ 'settings.get': ok(withHeaderLogos), 'faq.list': ok({ faq: [] }), 'settings.save': ok(withHeaderLogos) });
    renderScreen({ colorScheme });
    const light = await screen.findByRole('radiogroup', { name: 'Logo in light mode' });
    await userEvent.click(within(light).getByRole('radio', { name: 'Header logo' }));
    const dark = screen.getByRole('radiogroup', { name: 'Logo in dark mode' });
    await userEvent.click(within(dark).getByRole('radio', { name: 'Second header logo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ header_name_on: 'TRUE', header_logo: 'header', header_logo_dark: 'header2' });
  });

  it('picks a light and a dark color only for an SVG header logo (SF-HEADER-03)', async () => {
    const PNG = 'iVBORw0KGgoAAAANSUhEUg==';
    const svgHeader = settings({ logo_file_id: 'logo_file_00000000000000', header_logo_file_id: 'header_logo_000000000000000', header_logo_mask: PNG });
    const shop = stubShop({ 'settings.get': ok(svgHeader), 'faq.list': ok({ faq: [] }), 'settings.save': ok(svgHeader) });
    renderScreen();
    const light = await screen.findByRole('radiogroup', { name: 'Logo in light mode' });
    // The main logo isn't an SVG, so there's nothing to color yet.
    expect(screen.queryByRole('switch', { name: /logo in one color/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Add it again under Brand/)).toBeInTheDocument();

    await userEvent.click(within(light).getByRole('radio', { name: 'Header logo' }));
    await userEvent.click(screen.getByRole('switch', { name: /Show the light mode logo in one color/ }));
    const lightColor = screen.getByRole('textbox', { name: 'Light mode logo color' });
    await userEvent.clear(lightColor);
    await userEvent.type(lightColor, '#3a2e1f');
    await userEvent.click(screen.getByRole('switch', { name: /Show the dark mode logo in one color/ }));
    const darkColor = screen.getByRole('textbox', { name: 'Dark mode logo color' });
    await userEvent.clear(darkColor);
    await userEvent.type(darkColor, 'cream');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Use # and six letters or numbers.')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);

    await userEvent.clear(darkColor);
    await userEvent.type(darkColor, '#f4ede4');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(savedValues(shop)).toMatchObject({ header_logo: 'header', header_logo_color: '#3A2E1F', header_logo_color_dark: '#F4EDE4' });
  });

  it('hides the panel words when the special request panel is off, and needs a whole number of days', async () => {
    const shop = stubShop({ 'settings.get': ok(settings({ cta_on: 'FALSE' })), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen();
    const panel = await screen.findByRole('switch', { name: /Show the special request panel/ });
    expect(panel).not.toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Panel heading' })).not.toBeInTheDocument();

    await userEvent.clear(screen.getByRole('textbox', { name: 'Days ahead to order' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Add a number of days, 0 or more')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'settings.save')).toBe(false);
  });

  it.each(['light', 'dark'] as const)('lists every section under Visible sections, sharing each switch with its own part in %s mode (VIS-01)', async (colorScheme) => {
    const shop = stubShop({
      'settings.get': ok(settings({ section_faq_on: 'TRUE', reviews_on: 'FALSE' })),
      'faq.list': ok({ faq: [] }),
      'gallery.list': ok({ gallery: [] }),
      'settings.save': ok(settings()),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const group = await screen.findByRole('region', { name: 'Visible sections' });
    const names = within(group)
      .getAllByRole('switch')
      .map((toggle) => toggle.closest('.mantine-Switch-root')?.querySelector('.mantine-Switch-label')?.textContent);
    expect(names).toEqual([
      'Coming soon drop',
      'Featured items',
      'Menu',
      'Farmstand',
      'About',
      'Reviews',
      'Gallery',
      'Policies',
      'FAQ',
      'Special request panel',
    ]);
    expect(within(group).getByRole('switch', { name: /Reviews/ })).not.toBeChecked();
    expect(within(group).getByRole('switch', { name: /Menu/ })).toBeChecked();

    const faqPart = screen.getByRole('heading', { name: 'Questions and answers (FAQ)' }).parentElement as HTMLElement;
    expect(within(faqPart).getByRole('switch', { name: 'Show on storefront' })).toBeChecked();
    await userEvent.click(within(group).getByRole('switch', { name: /FAQ/ }));
    expect(within(faqPart).getByRole('switch', { name: 'Show on storefront' })).not.toBeChecked();
    await waitFor(() => expect(savedValues(shop)).toEqual({ section_faq_on: 'FALSE' }));
  });

  it('turns the special request panel off at once, and the Save button leaves that switch alone (VIS-01)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }), 'settings.save': ok(settings()) });
    renderScreen();
    const group = await screen.findByRole('region', { name: 'Visible sections' });
    await userEvent.click(screen.getByRole('switch', { name: /Show the special request panel/ }));
    expect(within(group).getByRole('switch', { name: /Special request panel/ })).not.toBeChecked();
    expect(screen.queryByRole('textbox', { name: 'Panel heading' })).not.toBeInTheDocument();
    await waitFor(() => expect(savedValues(shop)).toEqual({ cta_on: 'FALSE' }));

    await userEvent.type(screen.getByRole('textbox', { name: 'Pickup address' }), '12 Oak St');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    await waitFor(() => expect(sentRequests(shop).filter((r) => r.action === 'settings.save')).toHaveLength(2));
    const second = sentRequests(shop).filter((r) => r.action === 'settings.save')[1]?.payload as { values: Record<string, string> };
    expect(second.values).not.toHaveProperty('cta_on');
    expect(second.values.default_pickup_address).toBe('12 Oak St');
  });

  it('no longer offers a custom banner (BANNER-02)', async () => {
    stubShop({ 'settings.get': ok(settings({ announcement_text: 'Closed for Easter.', announcement_on: 'TRUE' })), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Save storefront details' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Banner text' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Show the banner/ })).not.toBeInTheDocument();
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
    expect(screen.getAllByRole('listitem').map((li) => within(li).getAllByText(/\?$/)[0]?.textContent)).toEqual(['Gluten free?', 'Do you deliver?']);
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'faq.reorder')?.payload).toEqual({ faqIds: ['faq_2', 'faq_1'] }));

    await userEvent.click(screen.getByRole('button', { name: 'Edit “Gluten free?”' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('switch', { name: /Show on storefront/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save question' }));
    expect(await screen.findByText('Question saved')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByText('Gluten free?').closest('li')!).queryByText('Hidden')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'faq.save')?.payload).toEqual({
        faq: { faqId: 'faq_2', question: 'Gluten free?', answer: 'Yes.', active: true },
      }),
    );
  });

  it("shows the shop's own message and Try again when the FAQ can't load", async () => {
    stubShop({
      'settings.get': ok(settings()),
      'faq.list': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.'),
      'gallery.list': ok({ items: [] }),
    });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your questions')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('saves details and moves questions while offline, holding the changes; adding a question waits (D-134)', async () => {
    const list = [faq('faq_1', 'Do you deliver?'), faq('faq_2', 'Gluten free?', { sort: 2 })];
    const shop = stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: list }) });
    renderScreen();
    const down = await screen.findByRole('button', { name: 'Move “Do you deliver?” down' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('button', { name: 'Add a question' })).toBeDisabled();
    await userEvent.click(down);
    expect(screen.getByRole('button', { name: 'Move “Do you deliver?” up' })).toBeEnabled();
    await userEvent.type(screen.getByRole('textbox', { name: /Policies/ }), ' Thanks!');
    await userEvent.click(screen.getByRole('button', { name: 'Save storefront details' }));
    expect(await screen.findByText('Storefront details saved')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending.map((c) => c.action)).toEqual(['faq.reorder', 'settings.save']);
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ payload: { faqIds: ['faq_2', 'faq_1'] }, items: ['faq:faq_2', 'faq:faq_1'] });
    expect(sentRequests(shop).some((r) => r.action === 'faq.reorder' || r.action === 'settings.save')).toBe(false);
  });

  it('links to the storefront', async () => {
    stubShop({ 'settings.get': ok(settings()), 'faq.list': ok({ faq: [] }) });
    renderScreen();
    const link = await screen.findByRole('link', { name: /View storefront/ });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
