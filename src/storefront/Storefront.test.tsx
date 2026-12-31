import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANDING_HEADLINE, LANDING_WORDS } from '../logic/landingWords';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { pastDropSchema, type BoxItem, type PublicDrop, type PublicGood, type StorefrontData } from '../logic/storefrontContracts';
import { Storefront } from './Storefront';
import { heroFacts } from './StoreHero';
import { CartSheet } from './RequestSheets';
import { RequestBar } from './RequestBar';
import { writeSessionJson } from '../storage';
import { saveStorefrontCopy } from './storefrontApi';
import classes from './Storefront.module.css';


const SHOP = `AKfycb${'s'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();

const good = (overrides: Partial<PublicGood>): PublicGood => ({
  addOns: [], goodId: 'g',
  name: 'Good',
  categoryId: '',
  priceType: 'fixed',
  price: 1000,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  description: '',
  allergens: '',
  imageUrl: '',
  featured: false,
  allowInspirationPhotos: false,
  stockLeft: null,
  dailyStock: null,
  tagIds: [],
  ingredients: [],
  boxContents: [],
  comingSoon: false,
  inBoxes: [],
  ...overrides,
});

const emptyShop = (): StorefrontData => ({
  shop: {
    name: 'Crumb & Co',
    headerNameOn: true,
    tagline: '',
    heroEyebrow: '',
    heroText: '',
    landingTitle: '',
    landingText: '',
    landingPhotoUrl: '',
    showLeadTime: true,
    showHandoff: true,
    location: '',
    heroLogoShape: null,
    ctaOn: true,
    reviewsOn: false,
    ctaTitle: '',
    ctaText: '',
    ctaButton: '',
    announcement: '',
    paused: false,
    currency: 'USD',
    logoUrl: '',
    coverUrl: '',
    aboutText: '',
    aboutImageUrl: '',
    policiesText: '',
    contactEmail: '',
    contactPhone: '',
    socialLinks: [],
    businessDetails: '',
    sections: { upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true },
  },
  theme: buildShopTheme(DEFAULT_ACCENT),
  categories: [],
  goods: [],
  tags: [],
  faq: [],
  blogPages: [],
  gallery: [],
  reviews: [],
  farmstand: null,
  ordering: {
    today: '2026-11-30',
    rules: { paused: false, leadTimeDays: 0, maxOrdersPerDay: null, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [],
    questions: [],
    pickupAddress: '',
    deliveryOn: false,
    termsText: '',
    termsRequired: false,
    requestsOn: true,
  },
});

const fullShop = (): StorefrontData => ({
  ...emptyShop(),
  shop: {
    ...emptyShop().shop,
    tagline: 'Small-batch bakes',
    announcement: '',
    aboutText: `Baking since 2019.\n${LONG}`,
    policiesText: 'Orders need 3 days notice.',
    contactEmail: 'hello@crumb.example',
    contactPhone: '(555) 123-4567',
    socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/crumb' }],
    businessDetails: '',
  },
  categories: [
    { categoryId: 'c1', name: 'Cookies', description: 'By the dozen' },
    { categoryId: 'c2', name: 'Pies', description: '' },
  ],
  goods: [
    good({ goodId: 'g1', name: 'Chocolate Chip', categoryId: 'c1', price: 1800, unitLabel: 'dozen', featured: true }),
    good({ goodId: 'g2', name: 'Apple Pie', categoryId: 'c2', priceType: 'variable', price: 3000, stockMode: 'total', stockLeft: 2 }),
    good({ goodId: 'g3', name: LONG, categoryId: 'c2', priceType: 'none', stockMode: 'total', stockLeft: 0 }),
  ],
  faq: [{ faqId: 'f1', question: 'Gluten free?', answer: 'Not yet, sorry.' }],
});

const show = (
  data: StorefrontData | ReturnType<typeof fail>,
  options: Parameters<typeof renderWithProviders>[1] = {},
  replies: Parameters<typeof stubShop>[0] = {},
  path = '/',
) => {
  const mock = stubShop({ 'storefront.get': 'ok' in data ? data : ok(data), ...replies });
  const view = renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<Storefront shopId={SHOP} fallbackName="BakeDesk" />} />
        <Route path="/farmstand" element={<Storefront shopId={SHOP} fallbackName="BakeDesk" page="farmstand" />} />
        <Route path="/drops/:slug" element={<Storefront shopId={SHOP} fallbackName="BakeDesk" page="drop" />} />
        <Route path="/landing" element={<Storefront shopId={SHOP} fallbackName="BakeDesk" page="landing" />} />
        <Route
          path="/on-landing-host"
          element={<Storefront shopId={SHOP} fallbackName="BakeDesk" page="landing" shopOrigin="https://shop.example.com" />}
        />
      </Routes>
    </MemoryRouter>,
    options,
  );
  return Object.assign(view, { mock });
};

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 200, 44));
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
  window.sessionStorage.clear();
});
afterEach(() => {
  notifications.clean();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('heroFacts (SF-R01)', () => {
  it('says how far ahead to order, singular for one day, and nothing for same-day', () => {
    const ordering = emptyShop().ordering;
    const texts = (leadTimeDays: number) =>
      heroFacts(emptyShop().shop, { ...ordering, rules: { ...ordering.rules, leadTimeDays } }).map((fact) => fact.text);
    expect(texts(1)).toEqual(['Order 1 day ahead', 'Pickup only']);
    expect(texts(0)).toEqual(['Pickup only']);
  });

  it('leaves out the facts the baker turned off (SF-R06)', () => {
    const { shop, ordering } = emptyShop();
    const days = { ...ordering, rules: { ...ordering.rules, leadTimeDays: 3 } };
    const texts = (flags: Partial<StorefrontData['shop']>) => heroFacts({ ...shop, ...flags }, days).map((fact) => fact.text);
    expect(texts({ showLeadTime: false })).toEqual(['Pickup only']);
    expect(texts({ showHandoff: false })).toEqual(['Order 3 days ahead']);
    expect(texts({ showLeadTime: false, showHandoff: false })).toEqual([]);
  });

  it('ends with the shop location when the script sends one', () => {
    const { shop, ordering } = emptyShop();
    const days = { ...ordering, rules: { ...ordering.rules, leadTimeDays: 3 } };
    expect(heroFacts({ ...shop, location: 'Prescott Valley, AZ' }, days).map((fact) => fact.text)).toEqual([
      'Order 3 days ahead',
      'Pickup only',
      'Prescott Valley, AZ',
    ]);
    expect(heroFacts({ ...shop, location: '', showLeadTime: false, showHandoff: false }, days)).toEqual([]);
  });
});

describe('Storefront (P5-T01)', () => {
  it('shows the bakery loader over the whole screen until the menu arrives (D-123)', async () => {
    show(fullShop());
    const loader = screen.getByRole('status');
    expect(loader).toHaveTextContent('Feeding the chickens…');
    expect(loader).toHaveAttribute('data-full');
    expect(await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).toBeInTheDocument();
    expect(screen.queryByText('Feeding the chickens…')).not.toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255AA'],
  ] as const)('shows every section in order (%s mode, accent %s)', async (colorScheme, accent) => {
    show(fullShop(), { colorScheme, accent });
    expect(await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('status', { name: 'Farmstand' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Featured items',
      'Menu',
      'About',
      'Policies',
      'FAQ',
      'Have something special in mind?',
      'Contact',
    ]);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('region', { name: 'Contact' })).toBeInTheDocument();
    const featured = screen.getByRole('region', { name: 'Featured items' });
    expect(within(featured).getByText('$18.00 / dozen')).toBeInTheDocument();

    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('heading', { level: 3, name: 'Cookies' })).toBeInTheDocument();
    expect(within(menu).getByText('By the dozen')).toBeInTheDocument();
    expect(within(menu).getByText('Starting at $30.00')).toBeInTheDocument();
    expect(within(menu).getByText('Only 2 left')).toBeInTheDocument();
    expect(within(menu).getByText('Sold out')).toBeInTheDocument();
    const faded = menu.querySelectorAll('[data-sold-out]');
    expect(faded).toHaveLength(1);
    expect(faded[0]).not.toContainElement(within(menu).getByText('Sold out'));
    expect(faded[0]?.parentElement).toContainElement(within(menu).getByText('Sold out'));
    expect(within(menu).getByText('Ask the baker')).toBeInTheDocument();
    expect(within(menu).getByText(LONG)).toBeInTheDocument();

    // The baker's email and phone stay off the storefront (D-130).
    expect(screen.queryByText('hello@crumb.example')).not.toBeInTheDocument();
    expect(screen.queryByText('(555) 123-4567')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`© ${new Date().getFullYear()} Crumb & Co`);
    expect(within(screen.getByRole('navigation', { name: 'Site' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Featured items',
      'Menu',
      'About',
      'FAQ',
      'Contact',
    ]);
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows the business details in the footer, line by line, only when set (BRAND-DETAILS-01, %s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    show({ ...data, shop: { ...data.shop, businessDetails: 'Cottage food license #12345\nCrumb & Co LLC' } }, { colorScheme, accent });
    const details = await within(await screen.findByRole('contentinfo')).findByText(/Cottage food license #12345/);
    expect(details.textContent).toBe('Cottage food license #12345\nCrumb & Co LLC');
  });

  it('shows no business details when the baker left them blank (BRAND-DETAILS-01)', async () => {
    show(fullShop());
    const footer = await screen.findByRole('contentinfo');
    expect(within(footer).queryByText(/license/i)).not.toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows the cover photo in the hero beside the words (SF-R01, %s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    const { container } = show(
      { ...data, shop: { ...data.shop, coverUrl: 'https://example.com/cover.jpg', aboutImageUrl: 'https://example.com/about.jpg' } },
      { colorScheme, accent },
    );
    const title = await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' });
    const hero = title.closest('section');
    const cover = container.querySelector('img[src="https://example.com/cover.jpg"]');
    expect(cover).not.toBeNull();
    expect(cover?.closest('header')).toBeNull();
    expect(cover?.closest('section')).toBe(hero);
    expect(within(screen.getByRole('region', { name: 'About' })).getByText(/Baking since 2019/)).toBeInTheDocument();
    expect(container.querySelector('img[src="https://example.com/about.jpg"]')?.closest('section')).toBe(screen.getByRole('region', { name: 'About' }));
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('puts the logo on the cover photo in the shape the baker picked (HERO-LOGO-01, %s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    const shop = { ...data.shop, coverUrl: 'https://example.com/cover.jpg', logoUrl: 'https://example.com/logo.png' };
    const { container } = show({ ...data, shop: { ...shop, heroLogoShape: 'rounded' } }, { colorScheme, accent });
    const hero = (await screen.findByRole('heading', { level: 1 })).closest('section')!;
    const cover = hero.querySelector('img[src="https://example.com/cover.jpg"]')!;
    const logo = hero.querySelector('[data-hero-logo]');
    expect(logo).toHaveAttribute('data-hero-logo', 'rounded');
    expect(logo?.querySelector('img[src="https://example.com/logo.png"]')).not.toBeNull();
    expect(cover.parentElement).toBe(logo?.parentElement);
    expect(container.querySelectorAll('[data-hero-logo]')).toHaveLength(1);
  });

  it('leaves the logo off the hero when it is off or there is no cover photo or logo (HERO-LOGO-01)', async () => {
    const data = fullShop();
    const shop = { ...data.shop, coverUrl: 'https://example.com/cover.jpg', logoUrl: 'https://example.com/logo.png' };
    const off = show({ ...data, shop: { ...shop, heroLogoShape: null } });
    await screen.findByRole('heading', { level: 1 });
    expect(off.container.querySelector('[data-hero-logo]')).toBeNull();
    off.unmount();
    const noCover = show({ ...data, shop: { ...shop, coverUrl: '', heroLogoShape: 'circle' } });
    await screen.findByRole('heading', { level: 1 });
    expect(noCover.container.querySelector('[data-hero-logo]')).toBeNull();
    noCover.unmount();
    const noLogo = show({ ...data, shop: { ...shop, logoUrl: '', heroLogoShape: 'circle' } });
    await screen.findByRole('heading', { level: 1 });
    expect(noLogo.container.querySelector('[data-hero-logo]')).toBeNull();
  });

  it('shows the header logo the baker picked, named after the shop when the name is hidden (SF-HEADER-01)', async () => {
    const data = fullShop();
    const shop = { ...data.shop, logoUrl: 'https://example.com/logo.png', headerLogoUrl: 'https://example.com/wide.png', headerNameOn: false };
    show({ ...data, shop });
    await screen.findByRole('heading', { level: 1 });
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('img', { name: shop.name })).toHaveAttribute('src', 'https://example.com/wide.png');
    expect(within(header).queryByText(shop.name)).not.toBeInTheDocument();
  });

  it('sends a separate dark mode header logo to the header (SF-HEADER-02)', async () => {
    const data = fullShop();
    show({ ...data, shop: { ...data.shop, logoUrl: 'https://example.com/logo.png', headerLogoUrl: 'https://example.com/wide.png', headerLogoDarkUrl: 'https://example.com/wide-dark.png' } });
    await screen.findByRole('heading', { level: 1 });
    const header = screen.getByRole('banner');
    expect(header.querySelector('img[src="https://example.com/wide.png"]')).toHaveClass('mantine-dark-hidden');
    expect(header.querySelector('img[src="https://example.com/wide-dark.png"]')).toHaveClass('mantine-light-hidden');
  });

  it('filters the menu by one category at a time (SF-FILTER-02)', async () => {
    show(fullShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.selectOptions(within(menu).getByRole('combobox', { name: 'Category' }), 'Pies');
    expect(within(menu).getByRole('status')).toHaveTextContent('2 goods');
    expect(within(menu).queryByRole('heading', { name: 'Cookies' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('heading', { name: 'Pies' })).toBeInTheDocument();
    await userEvent.selectOptions(within(menu).getByRole('combobox', { name: 'Category' }), 'Cookies');
    expect(within(menu).getByRole('status')).toHaveTextContent('1 good');
    expect(within(menu).queryByRole('heading', { name: 'Pies' })).not.toBeInTheDocument();
    const href = within(menu).getByRole('link', { name: /Chocolate Chip/ }).getAttribute('href')!;
    expect(new URL(href, 'https://example.com').searchParams.getAll('category')).toEqual(['c1']);
  });

  const taggedShop = () => {
    const data = fullShop();
    data.tags = [
      { tagId: 't1', name: 'Gluten free' },
      { tagId: 't2', name: 'Vegan' },
    ];
    data.goods[0] = { ...data.goods[0]!, tagIds: ['t1', 't2'] };
    data.goods[1] = { ...data.goods[1]!, tagIds: ['t1'] };
    return data;
  };

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('finds goods by tag name, with no tags picker, combined with a category (SF-FILTER-02, %s mode)', async (colorScheme, accent) => {
    show(taggedShop(), { colorScheme, accent });
    const menu = await screen.findByRole('region', { name: 'Menu' });
    expect(within(menu).queryByRole('combobox', { name: /Tags/ })).not.toBeInTheDocument();
    const search = within(menu).getByRole('searchbox', { name: 'Search the menu' });
    await userEvent.type(search, 'vegan');
    expect(within(menu).getAllByRole('link')).toHaveLength(1);
    expect(within(menu).getByRole('link', { name: /Chocolate Chip/ })).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'gluten');
    expect(within(menu).getByRole('link', { name: /Chocolate Chip/ })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: /Apple Pie/ })).toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: new RegExp(LONG) })).not.toBeInTheDocument();

    await userEvent.selectOptions(within(menu).getByRole('combobox', { name: 'Category' }), 'Pies');
    expect(within(menu).getAllByRole('link')).toHaveLength(1);
    expect(within(menu).getByRole('link', { name: /Apple Pie/ })).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'vegan');
    expect(within(menu).getByText('No goods match “vegan”.')).toBeInTheDocument();

    await userEvent.click(within(menu).getByRole('button', { name: 'Clear filters' }));
    expect(within(menu).getAllByRole('link')).toHaveLength(3);
    expect(within(menu).queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('searches names and descriptions but never ingredient lists, and clears search', async () => {
    const data = fullShop();
    data.goods[0] = { ...data.goods[0]!, description: 'Brown butter and sea salt' };
    data.goods[1] = { ...data.goods[1]!, ingredients: ['Cinnamon', 'Eggs'] };
    show(data);
    const menu = await screen.findByRole('region', { name: 'Menu' });
    const search = within(menu).getByRole('searchbox', { name: 'Search the menu' });

    await userEvent.type(search, 'cinnamon');
    expect(within(menu).queryByRole('link')).not.toBeInTheDocument();
    expect(within(menu).getByRole('status')).toHaveTextContent('0 goods');
    await userEvent.clear(search);
    await userEvent.type(search, 'eggs');
    expect(within(menu).queryByRole('link')).not.toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'sea salt');
    expect(within(menu).getByRole('link', { name: /Chocolate Chip/ })).toBeInTheDocument();
    expect(within(menu).getByText('Brown butter and sea salt')).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'lemon');
    expect(within(menu).getByText('No goods match “lemon”.')).toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('button', { name: 'Clear filters' }));
    expect(search).toHaveValue('');
    expect(within(menu).getAllByRole('link')).toHaveLength(3);
  });

  it('keeps the search after looking at a good and closing it (SF-R01, SF-R09)', async () => {
    show(fullShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.type(within(menu).getByRole('searchbox', { name: 'Search the menu' }), 'apple');
    await userEvent.click(within(menu).getByRole('link', { name: /Apple Pie/ }));
    const panel = await screen.findByRole('dialog', { name: 'Apple Pie' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Apple Pie' })).not.toBeInTheDocument());
    const again = await screen.findByRole('region', { name: 'Menu' });
    expect(within(again).getByRole('searchbox', { name: 'Search the menu' })).toHaveValue('apple');
    expect(within(again).getAllByRole('link')).toHaveLength(1);
    await userEvent.click(within(again).getByRole('button', { name: 'Clear search' }));
    expect(within(again).getAllByRole('link')).toHaveLength(3);
  });

  it('keeps the filters after looking at a good and closing it (BK-08)', async () => {
    show(taggedShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.selectOptions(within(menu).getByRole('combobox', { name: 'Category' }), 'Cookies');
    await userEvent.click(within(menu).getByRole('link', { name: /Chocolate Chip/ }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Chocolate Chip' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const again = await screen.findByRole('region', { name: 'Menu' });
    expect(within(again).getByRole('combobox', { name: 'Category' })).toHaveValue('c1');
    expect(within(again).queryByRole('link', { name: /Apple Pie/ })).not.toBeInTheDocument();
  });

  it('opens an FAQ answer', async () => {
    show(fullShop());
    const question = await screen.findByRole('button', { name: 'Gluten free?' });
    expect(question).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(question);
    expect(question).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Not yet, sorry.')).toBeInTheDocument();
  });

  it('hides empty sections for a brand-new shop', async () => {
    show(emptyShop(), { colorScheme: 'dark' });
    expect(await screen.findByText('The menu is being baked. Check back soon.')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Menu', 'Have something special in mind?']);
    expect(screen.queryByRole('navigation', { name: 'Site' })).not.toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('puts the logo, shop name and section links in one sticky header bar (SF-01, %s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    const { container } = show({ ...data, shop: { ...data.shop, logoUrl: 'https://example.com/logo.png' } }, { colorScheme, accent });
    await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' });
    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(within(header!).getByText('Crumb & Co')).toBeInTheDocument();
    expect(within(header!).queryByRole('heading')).not.toBeInTheDocument();
    expect(header?.querySelector('img[src="https://example.com/logo.png"]')).not.toBeNull();
    expect(within(header!).getByRole('navigation', { name: 'Site' })).toBeInTheDocument();
    expect(within(header!).getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    expect(header?.contains(screen.getByText('Small-batch bakes'))).toBe(false);
    expect(container.querySelectorAll('header')).toHaveLength(1);
  });

  it('jumps to a section from a header link', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(fullShop());
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Featured items' }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('region', { name: 'Featured items' }));
  });

  it('opens the section links from the phone menu button and closes after a pick', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(fullShop());
    await userEvent.click(await screen.findByRole('button', { name: 'Open menu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Crumb & Co' });
    expect(within(drawer).getAllByRole('button').map((b) => b.textContent)).toContain('Contact');
    expect(drawer.getAttribute('style')).toMatch(/--paper-radius: 0(rem)?;/);
    await userEvent.click(within(drawer).getByRole('button', { name: 'Contact' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Contact' }));
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves Featured items out of the links when nothing is featured', async () => {
    const data = fullShop();
    show({ ...data, goods: data.goods.map((g) => ({ ...g, featured: false })) });
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    expect(within(nav).queryByRole('button', { name: 'Featured items' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured items' })).not.toBeInTheDocument();
  });

  it('uses the shop logo as the site icon', async () => {
    document.head.insertAdjacentHTML('beforeend', '<link rel="icon" href="icons/icon-192.png" data-test-icon />');
    const data = fullShop();
    show({ ...data, shop: { ...data.shop, logoUrl: 'https://example.com/logo.png' } });
    await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' });
    expect(document.head.querySelector('[data-test-icon]')).toHaveAttribute('href', 'https://example.com/logo.png');
    document.head.querySelector('[data-test-icon]')?.remove();
  });

  it('leads with the tagline under the shop name, with quick facts and buttons (SF-R01)', async () => {
    const data = fullShop();
    data.ordering = { ...data.ordering, rules: { ...data.ordering.rules, leadTimeDays: 3 }, deliveryOn: true };
    show(data);
    const hero = (await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).closest('section')!;
    expect(within(hero).getByText('Crumb & Co')).toBeInTheDocument();
    expect(within(within(hero).getByRole('list', { name: 'Good to know' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Order 3 days ahead',
      'Pickup or delivery',
    ]);
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    await userEvent.click(within(hero).getByRole('button', { name: 'See the menu' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Menu' }));
    await userEvent.click(within(hero).getByRole('button', { name: 'Our story' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'About' }));
  });

  it('uses the shop name as the heading when there is no tagline, and hides what is missing (SF-R01)', async () => {
    const data = fullShop();
    data.shop = { ...data.shop, tagline: '', announcement: '', aboutText: '', contactEmail: '', contactPhone: '', socialLinks: [] };
    show(data);
    const hero = (await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' })).closest('section')!;
    expect(within(hero).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Pickup only']);
    expect(within(hero).queryByRole('button', { name: 'Our story' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Farmstand' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Have something special in mind?' })).toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).queryByRole('region', { name: 'Contact' })).not.toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows the baker’s own hero eyebrow above the headline, or the shop name when it’s blank (%s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    data.shop = { ...data.shop, heroEyebrow: 'Fresh from Maple Grove' };
    show(data, { colorScheme, accent });
    const hero = (await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).closest('section')!;
    expect(within(hero).getByText('Fresh from Maple Grove')).toBeInTheDocument();
    expect(within(hero).queryByText('Crumb & Co')).not.toBeInTheDocument();
  });

  it('shows the hero eyebrow over the shop name when there is no headline', async () => {
    const data = fullShop();
    data.shop = { ...data.shop, tagline: '', heroEyebrow: 'Fresh from Maple Grove' };
    show(data);
    const hero = (await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' })).closest('section')!;
    expect(within(hero).getByText('Fresh from Maple Grove')).toBeInTheDocument();
  });

  it('shows the baker’s hero description and their own special request wording (SF-R06)', async () => {
    const data = fullShop();
    data.shop = {
      ...data.shop,
      heroText: 'Pies and cookies from my kitchen.',
      showLeadTime: false,
      showHandoff: false,
      ctaTitle: 'Planning a party?',
      ctaText: 'Ask about trays.',
      ctaButton: 'Ask me',
    };
    show(data);
    const hero = (await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).closest('section')!;
    expect(within(hero).getByText('Pies and cookies from my kitchen.')).toBeInTheDocument();
    expect(within(hero).queryByRole('list', { name: 'Good to know' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Planning a party?' })).toBeInTheDocument();
    expect(screen.getByText('Ask about trays.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask me' })).toBeInTheDocument();
  });

  it('hides the special request panel when the baker turns it off, keeping the contact details (SF-R06)', async () => {
    const data = fullShop();
    data.shop = { ...data.shop, ctaOn: false };
    show(data);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { name: 'Have something special in mind?' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).getByRole('region', { name: 'Contact' })).toBeInTheDocument();
  });

  it('opens a special-request form without jumping to Contact (SF-SPECIAL-01)', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(fullShop());
    await userEvent.click(await screen.findByRole('button', { name: 'Get in touch' }));
    expect(await screen.findByRole('dialog', { name: 'Special request' })).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'What are you looking for?' })).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('says when the baker has paused requests', async () => {
    const data = fullShop();
    data.shop.paused = true;
    show(data);
    expect(await screen.findByText('Not taking orders right now')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Menu' })).toBeInTheDocument();
  });

  it('says when it is showing a saved menu offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    show(fullShop());
    expect(await screen.findByText('You’re offline')).toBeInTheDocument();
  });

  it('offers to try again when the menu cannot load', async () => {
    show(fail('SERVER', 'Boom'));
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t load the menu' }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Baker sign-in' })).toBeInTheDocument();
  });
});

const cookieShop = (): StorefrontData => {
  const data = fullShop();
  data.goods[0] = good({
    goodId: 'g1',
    name: 'Chocolate Chip',
    categoryId: 'c1',
    price: 1800,
    unitLabel: 'dozen',
    description: 'Brown butter and sea salt.',
    allergens: 'Wheat, eggs, milk',
  });
  return data;
};

const openGood = async (name: string) => {
  const menu = await screen.findByRole('region', { name: 'Menu' });
  await userEvent.click(within(menu).getByRole('link', { name: new RegExp(name) }));
  return screen.findByRole('dialog', { name });
};

describe('Good page and request (P5-T01 part 2, BK-08)', () => {
  it.each(['light', 'dark'] as const)('requires an option and shows the chosen type in the cart (%s)', async (colorScheme) => {
    const data = cookieShop();
    data.goods[0] = { ...data.goods[0]!, options: ['Round', 'Square'] };
    show(data, { colorScheme, accent: '#2255aa' });
    const sheet = await openGood('Chocolate Chip');
    const add = within(sheet).getByRole('button', { name: 'Add to order · $18.00' });
    expect(add).toBeDisabled();
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Square' }));
    expect(add).toBeEnabled();
    await userEvent.click(add);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Chocolate Chip' })).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'View cart' }));
    expect(await screen.findByText('Chocolate Chip (Square)')).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('hides customer notes unless enabled for this good (%s mode)', async (colorScheme, accent) => {
    const data = cookieShop();
    show(data, { colorScheme, accent });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).queryByRole('textbox', { name: 'Note for the baker (optional)' })).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /Add to order/ }));
    expect(await screen.findByText('Added Chocolate Chip to your cart.')).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('adds a good with its quantity and note (%s mode)', async (colorScheme, accent) => {
    const data = cookieShop();
    data.goods[0] = { ...data.goods[0]!, allowCustomerNotes: true };
    show(data, { colorScheme, accent });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByText('Brown butter and sea salt.')).toBeInTheDocument();
    expect(within(sheet).getByText('Wheat, eggs, milk')).toBeInTheDocument();

    expect(within(sheet).queryByRole('radio')).not.toBeInTheDocument();
    const qty = within(sheet).getByRole('textbox', { name: 'How many (dozen)' });
    await userEvent.clear(qty);
    await userEvent.type(qty, '2');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Note for the baker (optional)' }), 'Box them');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to order · $36.00' }));

    const bar = await screen.findByRole('group', { name: 'Your cart' });
    expect(within(bar).getByText('2 items · about $36.00')).toBeInTheDocument();
    expect(await screen.findByText('Added Chocolate Chip to your cart.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Chocolate Chip' })).not.toBeInTheDocument());
  });

  it('keeps the Add button outside the scrolling details (SF-R09)', async () => {
    show(cookieShop());
    const sheet = await openGood('Chocolate Chip');
    const scroller = sheet.querySelector('.mantine-ScrollArea-viewport')!;
    expect(scroller).toContainElement(within(sheet).getByText('Brown butter and sea salt.'));
    expect(scroller).not.toContainElement(within(sheet).getByRole('button', { name: /Add to order/ }));
  });

  it('lists the cart with an estimated total, and keeps it after a reload', async () => {
    const view = show(cookieShop());
    const sheet = await openGood('Apple Pie');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to order' }));
    view.unmount();

    show(cookieShop());
    const bar = await screen.findByRole('group', { name: 'Your cart' });
    expect(within(bar).getByText('1 item')).toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'View cart' }));
    const list = await screen.findByRole('dialog', { name: 'Your cart' });
    expect(within(list).getByText('Price set by the baker')).toBeInTheDocument();
    expect(within(list).getByText('Estimated total')).toBeInTheDocument();
    expect(within(list).getByText(/Some items are priced by the baker/)).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Submit order' })).toHaveAttribute('href', '/request');
    // Customers see "cart" and "order"; "Request" is the baker's word (SF-03).
    expect(document.body).not.toHaveTextContent(/request/i);

    await userEvent.click(within(list).getByRole('button', { name: 'Remove Apple Pie' }));
    expect(within(list).getByText(/Nothing here yet/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument());
  });

  it('cancels the order from the cart after asking', async () => {
    show(cookieShop());
    const sheet = await openGood('Apple Pie');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to order' }));
    const bar = await screen.findByRole('group', { name: 'Your cart' });
    await userEvent.click(within(bar).getByRole('button', { name: 'View cart' }));
    const list = await screen.findByRole('dialog', { name: 'Your cart' });
    await userEvent.click(within(list).getByRole('button', { name: 'Cancel order' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Cancel your order?' })).getByRole('button', { name: 'Yes, cancel it' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog', { name: 'Your cart' })).not.toBeInTheDocument();
  });

  it('shows details but no Add button for a sold-out good or a paused shop', async () => {
    show(cookieShop());
    const sheet = await openGood(LONG);
    expect(within(sheet).getByRole('status')).toHaveTextContent('Sold out');
    expect(within(sheet).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
  });

  it('calls a good sold out everywhere when fewer are left than the smallest order', async () => {
    const data = cookieShop();
    data.goods = data.goods.map((item) => (item.goodId === 'g2' ? { ...item, stockLeft: 1, minQty: 6 } : item));
    show(data);
    const sheet = await openGood('Apple Pie');
    expect(within(sheet).queryByText(/left/)).not.toBeInTheDocument();
    expect(within(sheet).getAllByText('Sold out')).toHaveLength(3);
  });

  it('turns adding off while the shop is paused', async () => {
    const data = cookieShop();
    data.shop.paused = true;
    show(data);
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Not taking orders right now');
    expect(within(sheet).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
  });
});

it.each(['good', 'box'] as const)('shows a cover-only card and a photo gallery in %s details', async (kind) => {
  const data = cookieShop();
  data.goods[0] = {
    ...data.goods[0]!,
    imageUrl: 'https://example.com/cover.jpg',
    imageUrls: ['https://example.com/cover.jpg', 'https://example.com/inside.jpg'],
    boxContents: kind === 'box' ? [{ goodId: 'inside', name: 'Cookies', qty: 4, imageUrl: '', description: '', tagIds: [], allergens: '', ingredients: [] }] : [],
  };
  show(data);
  const menu = await screen.findByRole('region', { name: 'Menu' });
  expect(within(menu).queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
  expect(within(menu).queryByRole('img', { name: /photo 2/ })).not.toBeInTheDocument();
  const panel = await openGood('Chocolate Chip');
  expect(within(panel).getByRole('button', { name: 'Show photo 2 of 2' })).toBeInTheDocument();
  expect(within(panel).getByRole('img', { name: 'Chocolate Chip, photo 1 of 2' })).toHaveAttribute('src', 'https://example.com/cover.jpg');
});

describe('Add-ons in the good panel and cart (ADDON-01)', () => {
  const addOn = { description: '', imageUrl: '', tagIds: [], stockLeft: null, dailyStock: null, included: false };
  const addOnShop = (): StorefrontData => {
    const data = cookieShop();
    data.tags = [{ tagId: 't1', name: 'Gift ready' }];
    data.goods[0] = {
      ...data.goods[0]!,
      addOns: [
        { ...addOn, addOnId: 'a1', name: `Gift box ${LONG}`, price: 300, tagIds: ['t1'], description: 'Tied with ribbon.', imageUrls: ['https://example.com/gift-front.jpg', 'https://example.com/gift-back.jpg'] },
        { ...addOn, addOnId: 'a2', name: 'Card', price: 0 },
        { ...addOn, addOnId: 'a3', name: 'Candles', price: 200, stockLeft: 0 },
      ],
    };
    return data;
  };

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('ticks add-ons, prices them per piece and lists them under the good in the cart (%s mode)', async (colorScheme, accent) => {
    show(addOnShop(), { colorScheme, accent });
    let sheet = await openGood('Chocolate Chip');
    let choices = within(sheet).getByRole('group', { name: 'Add-ons (optional)' });
    expect(within(choices).getByText('+$3.00 each')).toBeInTheDocument();
    expect(within(choices).getByText('Free')).toBeInTheDocument();
    expect(within(choices).getByRole('checkbox', { name: 'Candles, Sold out' })).toBeDisabled();
    expect(within(choices).getByText('Sold out')).toBeInTheDocument();

    // Each add-on opens a look-only preview with its description and tags, then goes back to the good.
    await userEvent.click(within(choices).getByRole('button', { name: new RegExp(`Gift box ${LONG}`) }));
    const preview = await screen.findByRole('dialog', { name: `Gift box ${LONG}` });
    expect(within(preview).getByText('Tied with ribbon.')).toBeInTheDocument();
    expect(within(preview).getByText('Gift ready')).toBeInTheDocument();
    expect(within(preview).getByRole('button', { name: 'Show photo 2 of 2' })).toBeInTheDocument();
    expect(within(preview).queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(within(preview).getByRole('button', { name: 'Back to Chocolate Chip' }));
    sheet = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    choices = within(sheet).getByRole('group', { name: 'Add-ons (optional)' });

    const qty = within(sheet).getByRole('textbox', { name: 'How many (dozen)' });
    await userEvent.clear(qty);
    await userEvent.type(qty, '2');
    await userEvent.click(within(choices).getByRole('checkbox', { name: /Gift box/ }));
    await userEvent.click(within(choices).getByRole('checkbox', { name: /Card/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to order · $42.00' }));

    const bar = await screen.findByRole('group', { name: 'Your cart' });
    expect(within(bar).getByText('2 items · about $42.00')).toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'View cart' }));
    const list = await screen.findByRole('dialog', { name: 'Your cart' });
    const extras = within(list).getByRole('list', { name: 'Add-ons for Chocolate Chip' });
    expect(within(extras).getByText(`+ Gift box ${LONG} · $6.00`)).toBeInTheDocument();
    expect(within(extras).getByText('+ Card · Free')).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows a free gift with no tick box and lists it in the cart (ADDON-02, %s mode)', async (colorScheme, accent) => {
    const data = addOnShop();
    data.goods[0] = {
      ...data.goods[0]!,
      addOns: [
        { ...addOn, addOnId: 'orn', name: `Ornament ${LONG}`, price: 0, included: true, description: 'Hand painted.' },
        { ...addOn, addOnId: 'gone', name: 'Pin', price: 0, included: true, stockLeft: 0 },
        { ...addOn, addOnId: 'a2', name: 'Card', price: 0 },
      ],
    };
    show(data, { colorScheme, accent });
    const sheet = await openGood('Chocolate Chip');
    const gift = within(sheet).getByRole('region', { name: 'Add-on' });
    expect(within(gift).getByRole('heading', { name: 'Add-on' })).toBeInTheDocument();
    expect(within(gift).getByText('Free')).toBeInTheDocument();
    expect(within(gift).getByRole('button', { name: `Ornament ${LONG}` })).toBeInTheDocument();
    expect(within(sheet).queryByRole('checkbox', { name: /Ornament/ })).not.toBeInTheDocument();
    expect(within(sheet).queryByText(/Pin/)).not.toBeInTheDocument();
    expect(within(sheet).getByRole('checkbox', { name: /Card/ })).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: /Add to order/ }));
    const bar = await screen.findByRole('group', { name: 'Your cart' });
    await userEvent.click(within(bar).getByRole('button', { name: 'View cart' }));
    const list = await screen.findByRole('dialog', { name: 'Your cart' });
    const extras = within(list).getByRole('list', { name: 'Add-ons for Chocolate Chip' });
    expect(within(extras).getByText(`+ Ornament ${LONG} · Free gift`)).toBeInTheDocument();
    expect(within(extras).queryByText(/Pin/)).not.toBeInTheDocument();
  });

  it('shows no add-ons when a good offers none', async () => {
    show(cookieShop());
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).queryByRole('group', { name: 'Add-ons (optional)' })).not.toBeInTheDocument();
  });
});

describe('Request bar (BK-09)', () => {
  it.each(['light', 'dark'] as const)('keeps toasts above the full cart bar as it resizes and clears the offset on leaving (%s mode)', async (colorScheme) => {
    let resize: ((entries: ResizeObserverEntry[]) => void) | undefined;
    const observe = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) {
        resize = (entries) => callback(entries, this);
      }
      observe = observe;
      disconnect() {}
      unobserve() {}
    });
    const { unmount } = renderWithProviders(
      <MemoryRouter>
        <RequestBar
          data={cookieShop()}
          cart={[{ goodId: 'g1', qty: 1, itemNote: '' }]}
          onCartChange={() => {}}
          dropCart={[]}
          onDropCartChange={() => {}}
        />
      </MemoryRouter>,
      { colorScheme, accent: '#2255AA' },
    );
    const bar = screen.getByRole('region', { name: 'Your cart and orders' });
    expect(observe).toHaveBeenCalledWith(bar, { box: 'border-box' });
    for (const height of [80, 168, 300]) {
      const entry: ResizeObserverEntry = {
        target: bar,
        contentRect: new DOMRect(0, 0, 390, height - 35),
        borderBoxSize: [{ inlineSize: 390, blockSize: height }],
        contentBoxSize: [{ inlineSize: 390, blockSize: height - 35 }],
        devicePixelContentBoxSize: [],
      };
      act(() => {
        if (!resize) throw new Error('The cart bar must observe its height');
        resize([entry]);
      });
      await waitFor(() => expect(document.documentElement.style.getPropertyValue('--bd-cart-bar-height')).toBe(`${height}px`));
    }
    unmount();
    expect(document.documentElement.style.getPropertyValue('--bd-cart-bar-height')).toBe('');
  });

  it.each(['light', 'dark'] as const)('shows each good as one row, with a small photo when it has one (%s mode)', async (colorScheme) => {
    const goods = [
      good({ goodId: 'p', name: 'Pecan pie', imageUrl: 'https://lh3.googleusercontent.com/d/pie' }),
      good({ goodId: 'b', name: 'Bread' }),
    ];
    const cart = goods.map((item) => ({ goodId: item.goodId, qty: 1, itemNote: '' }));
    renderWithProviders(
      <MemoryRouter>
        <CartSheet opened cart={cart} goods={goods} paused={false} onClose={() => {}} onChange={() => {}} />
      </MemoryRouter>,
      { colorScheme, accent: '#2255AA' },
    );
    await screen.findByRole('dialog', { name: 'Your cart' });
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.querySelector('img')?.getAttribute('src') ?? null)).toEqual([
      'https://lh3.googleusercontent.com/d/pie',
      null,
    ]);
    // Each row holds its own quantity, price and remove button.
    const pie = screen.getByRole('listitem', { name: 'Pecan pie' });
    expect(within(pie).getByRole('textbox', { name: 'Qty' })).toHaveValue('1');
    expect(within(pie).getByText('$10.00')).toBeInTheDocument();
    expect(within(pie).getByRole('button', { name: 'Remove Pecan pie' })).toBeInTheDocument();
  });
  const addCookies = async () => {
    await openGood('Chocolate Chip');
    await userEvent.click(screen.getByRole('button', { name: 'Add to order · $18.00' }));
    return screen.findByRole('group', { name: 'Your cart' });
  };

  it.each(['light', 'dark'] as const)('shows the count, total and actions once something is added (%s mode)', async (colorScheme) => {
    show(cookieShop(), { colorScheme, accent: '#2255AA' });
    await screen.findByRole('region', { name: 'Menu' });
    expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument();

    const bar = await addCookies();
    expect(within(bar).getByText('1 item · about $18.00')).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Submit order' })).toHaveAttribute('href', '/request');
    await userEvent.click(within(bar).getByRole('button', { name: 'View cart' }));
    expect(await screen.findByRole('dialog', { name: 'Your cart' })).toBeInTheDocument();
  });

  it('asks before Cancel empties the request', async () => {
    show(cookieShop());
    const bar = await addCookies();
    await userEvent.click(within(bar).getByRole('button', { name: 'Cancel your order' }));
    const confirm = await screen.findByRole('dialog', { name: 'Cancel your order?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Keep it' }));
    expect(screen.getByRole('group', { name: 'Your cart' })).toBeInTheDocument();

    await userEvent.click(within(bar).getByRole('button', { name: 'Cancel your order' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Cancel your order?' })).getByRole('button', { name: 'Yes, cancel it' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument());
    expect(document.documentElement.style.getPropertyValue('--bd-cart-bar-height')).toBe('');
    const saved = Array.from({ length: window.sessionStorage.length }, (_, index) => window.sessionStorage.getItem(window.sessionStorage.key(index) ?? ''));
    expect(saved.join()).not.toContain('g1');
  });

  it('shows while a good is open too, and offers no Submit while the shop is paused', async () => {
    writeSessionJson(`cart:${SHOP}`, [{ goodId: 'g1', qty: 1, itemNote: '' }]);
    const data = cookieShop();
    data.shop.paused = true;
    show(data, {}, {}, '/?good=g1');
    await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    const bar = await screen.findByRole('group', { name: 'Your cart' });
    expect(within(bar).getByRole('button', { name: 'View cart' })).toBeInTheDocument();
    expect(within(bar).queryByRole('link', { name: 'Submit order' })).not.toBeInTheDocument();
  });
});

describe('Good page details (BK-08)', () => {
  const detailShop = () => {
    const data = cookieShop();
    data.tags = [{ tagId: 't1', name: 'Gluten free' }];
    data.goods[0] = {
      ...data.goods[0]!,
      tagIds: ['t1'],
      ingredients: ['Flour', 'Butter', 'Chocolate'],
      availableWeekdays: [5],
      stockMode: 'per_date',
      dailyStock: 6,
    };
    return data;
  };

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows tags, when it is offered, how many, allergens and ingredients (%s mode)', async (colorScheme, accent) => {
    show(detailShop(), { colorScheme, accent }, {}, '/?good=g1');
    expect(await screen.findByRole('dialog', { name: 'Chocolate Chip' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Chocolate Chip' })).toBeInTheDocument();
    expect(within(within(screen.getByRole('dialog', { name: 'Chocolate Chip' })).getByLabelText('Tags')).getByText('Gluten free')).toBeInTheDocument();
    expect(screen.getByText(/Every Friday/)).toBeInTheDocument();
    expect(screen.getByText('Up to 6 a day')).toBeInTheDocument();
    expect(screen.getByText('Wheat, eggs, milk')).toBeInTheDocument();
    const ingredients = screen.getByRole('button', { name: 'Ingredients' });
    expect(ingredients).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(ingredients);
    expect(ingredients).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(screen.getByText('Flour, Butter, Chocolate')).toBeVisible());
  });

  const boxItem = (goodId: string, name: string, qty: number, more: Partial<BoxItem> = {}): BoxItem => ({
    goodId,
    name,
    qty,
    imageUrl: '',
    description: '',
    tagIds: [],
    allergens: '',
    ingredients: [],
    ...more,
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('lists what is in a box and previews each good with Back to box (BOX-03, %s mode)', async (colorScheme, accent) => {
    const data = cookieShop();
    data.tags = [{ tagId: 't1', name: 'Gluten free' }];
    data.goods[0] = {
      ...data.goods[0]!,
      ingredients: ['Butter'],
      allowCustomerNotes: true,
      boxContents: [
        boxItem('c1', 'Snickerdoodle', 4, { description: 'Cinnamon sugar.', tagIds: ['t1'], allergens: 'Wheat', ingredients: ['Cinnamon'], imageUrls: ['https://example.com/cookie-front.jpg', 'https://example.com/cookie-back.jpg'] }),
        boxItem('c2', 'Gingerbread', 2),
      ],
    };
    show(data, { colorScheme, accent }, {}, '/?good=g1');
    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(panel).getByRole('heading', { name: 'In this box' })).toBeInTheDocument();
    const boxHeading = within(panel).getByRole('heading', { name: 'In this box' });
    const ingredients = within(panel).getByRole('button', { name: 'Ingredients' });
    expect(boxHeading.compareDocumentPosition(ingredients) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.type(within(panel).getByRole('textbox', { name: 'Note for the baker (optional)' }), 'No nuts');
    await userEvent.click(within(panel).getByRole('button', { name: '4 Snickerdoodle' }));

    const preview = await screen.findByRole('dialog', { name: 'Snickerdoodle' });
    expect(within(preview).getByRole('button', { name: 'Show photo 2 of 2' })).toBeInTheDocument();
    expect(within(preview).getByText('Cinnamon sugar.')).toBeInTheDocument();
    expect(within(within(preview).getByLabelText('Tags')).getByText('Gluten free')).toBeInTheDocument();
    expect(within(preview).getByText('Wheat')).toBeInTheDocument();
    expect(within(preview).getByRole('button', { name: 'Ingredients' })).toBeInTheDocument();
    expect(within(preview).queryByText('$18.00 / dozen')).not.toBeInTheDocument();
    expect(within(preview).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
    expect(within(preview).queryByRole('textbox', { name: /How many/ })).not.toBeInTheDocument();

    await userEvent.click(within(preview).getByRole('button', { name: 'Back to box' }));
    const box = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(box).getByRole('textbox', { name: 'Note for the baker (optional)' })).toHaveValue('No nuts');
    expect(within(box).getByRole('button', { name: /Add to order/ })).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('puts a box’s add-ons under its contents and its ingredients last (ADDON-03, %s mode)', async (colorScheme, accent) => {
    const addOn = { description: 'Hand painted.', imageUrl: '', tagIds: [], stockLeft: null, dailyStock: null };
    const data = cookieShop();
    data.goods[0] = {
      ...data.goods[0]!,
      ingredients: ['Butter'],
      allowCustomerNotes: true,
      boxContents: [boxItem('c1', 'Snickerdoodle', 4)],
      addOns: [
        { ...addOn, addOnId: 'orn', name: 'Ornament', price: 0, included: true },
        { ...addOn, addOnId: 'bow', name: 'Bow', price: 150, included: false },
      ],
    };
    show(data, { colorScheme, accent }, {}, '/?good=g1');
    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    const order = [
      within(panel).getByRole('heading', { name: 'In this box' }),
      within(panel).getByRole('heading', { name: 'Add-on' }),
      within(panel).getByRole('group', { name: 'Add-ons (optional)' }),
      within(panel).getByRole('textbox', { name: /How many/ }),
      within(panel).getByRole('textbox', { name: 'Note for the baker (optional)' }),
      within(panel).getByRole('button', { name: 'Ingredients' }),
    ];
    order.slice(1).forEach((element, index) => {
      expect(order[index]!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    await userEvent.click(within(panel).getByRole('button', { name: 'Ornament' }));
    const preview = await screen.findByRole('dialog', { name: 'Ornament' });
    expect(within(preview).getByText('Free gift, included with every one')).toBeInTheDocument();
    expect(within(preview).getByText('Hand painted.')).toBeInTheDocument();
    await userEvent.click(within(preview).getByRole('button', { name: 'Back to box' }));
    expect(await screen.findByRole('dialog', { name: 'Chocolate Chip' })).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows an icon for its kind where a good has no photo (PHOTO-ICON-01, %s mode)', async (colorScheme, accent) => {
    const data = cookieShop();
    data.goods[0] = { ...data.goods[0]!, boxContents: [boxItem('c2', 'Gingerbread', 2), boxItem('c3', 'Mystery treat', 1, { imageUrl: 'https://lh3.googleusercontent.com/d/m' })] };
    show(data, { colorScheme, accent }, {}, '/?good=g1');
    const menu = await screen.findByRole('region', { name: 'Menu' });
    const card = (name: RegExp) => within(menu).getByRole('link', { name });
    expect(card(/Apple Pie/).querySelector('[data-stand-in="pie"]')).toBeInTheDocument();
    expect(card(/Apple Pie/)).toHaveTextContent('Only 2 left');
    expect(card(/Chocolate Chip/).querySelector('[data-stand-in="box"]')).toBeInTheDocument();

    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(panel.querySelector('[data-stand-in="box"]')).toBeInTheDocument();
    const gingerbread = within(panel).getByRole('button', { name: '2 Gingerbread' });
    expect(gingerbread.querySelector('[data-stand-in="cookie"]')).toBeInTheDocument();
    const mystery = within(panel).getByRole('button', { name: '1 Mystery treat' });
    expect(mystery.querySelector('[data-stand-in]')).not.toBeInTheDocument();
    expect(mystery.querySelector('img')).toBeInTheDocument();

    await userEvent.click(gingerbread);
    const preview = await screen.findByRole('dialog', { name: 'Gingerbread' });
    expect(preview.querySelector('[data-stand-in="cookie"]')).toBeInTheDocument();
  });

  it('marks a good that starts later Coming soon on its card and panel (BOX-02)', async () => {
    const data = cookieShop();
    data.goods[0] = { ...data.goods[0]!, comingSoon: true, availableDates: ['2026-12-20'] };
    show(data, {}, {}, '/?good=g1');
    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(panel).getByText('Coming soon')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Menu' })).getByRole('link', { name: /Chocolate Chip/ })).toHaveTextContent('Coming soon');
  });

  it('leaves out ingredients and tags the baker did not share', async () => {
    show(cookieShop(), {}, {}, '/?good=g1');
    await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(screen.queryByRole('button', { name: 'Ingredients' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tags')).not.toBeInTheDocument();
  });

  it('says None when the baker left allergens empty', async () => {
    const data = cookieShop();
    data.goods[0] = { ...data.goods[0]!, allergens: '  ' };
    show(data, {}, {}, '/?good=g1');
    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(panel).getByText(/Allergens:/).parentElement).toHaveTextContent('Allergens: None');
  });

  it('says so when the good is not on the menu, and closes back to the menu', async () => {
    show(cookieShop(), {}, {}, '/?good=gone');
    const panel = await screen.findByRole('dialog', { name: 'We couldn’t find that good' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: 'Menu' })).toBeInTheDocument();
  });
});

describe('Gallery and Message to order (BK-03)', () => {
  const offDates = () => {
    const data = cookieShop();
    // Chocolate Chip is Featured but only offered on a day that has passed (K7: Featured isn't tied to dates).
    data.goods[0] = { ...data.goods[0]!, featured: true, availableDates: ['2026-11-01'] };
    return data;
  };

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('keeps goods off their dates on show, Featured too, with Message for availability (%s mode)', async (colorScheme, accent) => {
    show(offDates(), { colorScheme, accent });
    const featured = await screen.findByRole('region', { name: 'Featured items' });
    expect(within(featured).getByRole('link', { name: /Chocolate Chip/ })).toHaveTextContent('Message for availability');
    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: /Apple Pie/ })).not.toHaveTextContent('Message for availability');
    expect(within(menu).getByRole('link', { name: new RegExp(LONG) })).toHaveTextContent('Sold out');
  });

  it('sends a message about a good from its page', async () => {
    const { mock } = show(offDates(), {}, { 'message.send': ok({ sent: true }) });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Not open for ordering right now');
    expect(within(sheet).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Message for availability' }));

    await userEvent.click(within(sheet).getByRole('button', { name: 'Send message' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Please add your name.');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Your name' }), 'Ada');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Email' }), 'ada@example.com');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Message' }), 'Two dozen on Saturday?');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send message' }));

    expect(await within(sheet).findByText('Message sent')).toBeInTheDocument();
    expect(window.dataLayer).toContainEqual({ event: 'generate_lead', lead_source: 'message_to_order', item_id: 'g1', item_name: 'Chocolate Chip' });
    expect(sentRequests(mock).find((request) => request.action === 'message.send')?.payload).toMatchObject({
      goodId: 'g1',
      name: 'Ada',
      email: 'ada@example.com',
      message: 'Two dozen on Saturday?',
      website: '',
    });
  });

  it('offers a message while the shop is paused, and shows the shop’s own error when sending fails', async () => {
    const data = cookieShop();
    data.shop.paused = true;
    data.ordering.rules.paused = true;
    show(data, {}, { 'message.send': fail('RATE_LIMITED', 'Please wait a minute before sending another.') });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Not taking orders right now');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Message for availability' }));
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Your name' }), 'Ada');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Phone' }), '555 123 4567');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Message' }), 'Hi');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send message' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Please wait a minute');
  });
});

describe('Drops on the storefront (BK-02, DR-01)', () => {
  const drop = (changes: Partial<PublicDrop>): PublicDrop => ({
    dropId: 'd1', name: 'Holiday pies', message: 'Pies for the holidays!', state: 'open', opensOn: '2026-11-28', closesOn: '2026-12-05',
    pickupDate: '2026-12-07', goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], theme: null, ...changes,
  });

  it('uses the drop’s own hero icons while it’s open (SF-HEROICONS-01)', async () => {
    const arcIcons = async () => {
      const hero = await screen.findByRole('region', { name: 'Holiday pies' });
      return [...(hero.querySelector('[data-arc="wide"]')?.querySelectorAll('svg') ?? [])].map((svg) => svg.getAttribute('class') ?? '');
    };
    const shop = cookieShop();
    show({ ...shop, shop: { ...shop.shop, heroIcons: ['egg', 'egg', 'egg'] }, drops: [drop({ heroIcons: ['star', 'heart', 'star'] })] });
    await waitFor(async () => expect(await arcIcons()).toHaveLength(3));
    expect(await arcIcons()).toEqual([
      expect.stringContaining('tabler-icon-star'),
      expect.stringContaining('tabler-icon-heart'),
      expect.stringContaining('tabler-icon-star'),
    ]);
  });

  it('uses the shop’s hero icons for an open drop that has none of its own (SF-HEROICONS-01)', async () => {
    const shop = cookieShop();
    show({ ...shop, shop: { ...shop.shop, heroIcons: ['egg', 'egg', 'egg'] }, drops: [drop({})] });
    const hero = await screen.findByRole('region', { name: 'Holiday pies' });
    await waitFor(() => {
      const icons = [...(hero.querySelector('[data-arc="wide"]')?.querySelectorAll('svg') ?? [])].map((svg) => svg.getAttribute('class') ?? '');
      expect(icons).toEqual([1, 2, 3].map(() => expect.stringContaining('tabler-icon-egg')));
    });
  });

  it.each(['light', 'dark'] as const)('orders from an open drop in its own order, apart from the request (%s mode)', async (colorScheme) => {
    show({ ...cookieShop(), drops: [drop({})] }, { colorScheme, accent: '#2255AA' });
    const hero = await screen.findByRole('region', { name: 'Holiday pies' });
    expect(within(hero).getByText('Order by Saturday, December 5')).toBeInTheDocument();
    expect(within(hero).getByText('Pickup Monday, December 7')).toBeInTheDocument();
    expect(within(hero).getByText('Pies for the holidays!')).toBeInTheDocument();
    expect(within(hero).getByText('Now taking orders')).toHaveClass('mantine-Badge-label');
    expect(screen.queryByRole('status', { name: 'Farmstand' })).not.toBeInTheDocument();
    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: /Pecan pie/ })).toHaveAttribute('href', '/?good=p1&drop=d1');
    await userEvent.click(within(menu).getByRole('link', { name: /Pecan pie/ }));
    await screen.findByRole('dialog', { name: 'Pecan pie' });
    // The drop hero already gives the dates, so the panel doesn't repeat them.
    expect(screen.queryByText(/Pickup Monday, December 7\./)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add to order · $26.00' }));

    const bar = await screen.findByRole('group', { name: 'Your Holiday pies order' });
    expect(within(bar).getByText('1 item · $26.00')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'View order' }));
    const list = await screen.findByRole('dialog', { name: 'Your Holiday pies order' });
    expect(within(list).getByText(/Full payment is required before fulfillment/)).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/request?drop=d1');
  });

  it('stacks the drop order’s bar above the request’s, each with its own actions (BK-09)', async () => {
    writeSessionJson(`cart:${SHOP}`, [{ goodId: 'g1', qty: 1, itemNote: '' }]);
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'p1', qty: 2, itemNote: '' }]);
    show({ ...cookieShop(), drops: [drop({})] });
    const dropBar = await screen.findByRole('group', { name: 'Your Holiday pies order' });
    const requestBar = screen.getByRole('group', { name: 'Your cart' });
    expect(dropBar.compareDocumentPosition(requestBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dropBar).getByText('2 items · $52.00')).toBeInTheDocument();
    expect(within(dropBar).getByRole('link', { name: 'Place order' })).toHaveAttribute('href', '/request?drop=d1');
    expect(within(requestBar).getByRole('link', { name: 'Submit order' })).toHaveAttribute('href', '/request');

    await userEvent.click(within(dropBar).getByRole('button', { name: 'Cancel your order' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Cancel your order?' })).getByRole('button', { name: 'Yes, cancel it' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Your Holiday pies order' })).not.toBeInTheDocument());
    expect(screen.getByRole('group', { name: 'Your cart' })).toBeInTheDocument();
  });

  it('shows an upcoming drop as a Coming soon section under the usual hero; its goods open but can’t be ordered yet (BOX-03)', async () => {
    show({ ...cookieShop(), drops: [drop({ state: 'upcoming', opensOn: '2026-12-02' })] });
    const teaser = await screen.findByRole('region', { name: 'Holiday pies' });
    expect(within(teaser).getByText('Coming soon').querySelector('svg')).toBeNull();
    expect(teaser.querySelector('[data-decor="drop"] svg')).toHaveClass('tabler-icon-cookie-man');
    expect(within(teaser).getByRole('heading', { level: 2, name: 'Holiday pies' })).toBeInTheDocument();
    expect(within(teaser).getByText('Orders open Wednesday, December 2 · Pickup Monday, December 7')).toBeInTheDocument();
    expect(within(teaser).getByText('Pies for the holidays!')).toBeInTheDocument();
    expect(within(teaser).getByText('Pecan pie')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See what’s coming' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByText('Now taking orders')).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Farmstand' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Menu' })).getByRole('link', { name: /Apple Pie/ })).toBeInTheDocument();
    await userEvent.click(within(teaser).getByRole('link', { name: /Pecan pie/ }));
    const panel = await screen.findByRole('dialog', { name: 'Pecan pie' });
    expect(within(panel).getByRole('status')).toHaveTextContent('Orders open Wednesday, December 2');
    expect(within(panel).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
  });

  describe.each(['light', 'dark'] as const)('a drop’s own colors in %s mode (DR-02)', (colorScheme) => {
    const dropColors = buildShopTheme('#2F5D8A');
    const css = () => [...document.querySelectorAll('style')].map((style) => style.textContent).join('\n');

    it('keeps the shop’s own colors before the drop opens', async () => {
      const data = cookieShop();
      show({ ...data, drops: [drop({ state: 'upcoming', opensOn: '2026-12-02', theme: dropColors })] }, { colorScheme, shopId: SHOP });
      await screen.findByRole('region', { name: 'Holiday pies' });
      expect(css()).not.toContain(`--bd-color-accent: ${dropColors.roles[colorScheme].accent}`);
    });

    it('paints the whole page in the drop’s colors while it is open', async () => {
      show({ ...cookieShop(), drops: [drop({ theme: dropColors })] }, { colorScheme, shopId: SHOP });
      await screen.findByRole('region', { name: 'Holiday pies' });
      await waitFor(() => expect(css()).toContain(`--bd-color-accent: ${dropColors.roles[colorScheme].accent}`));
    });
  });

  it('searches and filters an open drop’s menu like the usual menu', async () => {
    const goods = [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 }), good({ goodId: 'p2', name: 'Pumpkin pie', price: 2200, tagIds: ['fall'] })];
    show({
      ...cookieShop(),
      tags: [{ tagId: 'unused', name: 'Sampler sets' }, { tagId: 'fall', name: 'Fall flavors' }],
      drops: [drop({ goods })],
    });
    const menu = await screen.findByRole('region', { name: 'Menu' });
    expect(within(menu).getByText('In this drop').querySelector('svg')).toBeNull();
    await userEvent.type(within(menu).getByRole('searchbox', { name: 'Search the menu' }), 'fall flavors');
    await waitFor(() => expect(within(menu).getAllByRole('link')).toHaveLength(1));
    await userEvent.clear(within(menu).getByRole('searchbox', { name: 'Search the menu' }));
    await userEvent.type(within(menu).getByRole('searchbox', { name: 'Search the menu' }), 'pump');
    await waitFor(() => expect(within(menu).getAllByRole('link')).toHaveLength(1));
    expect(within(menu).getByRole('link', { name: /Pumpkin pie/ })).toHaveAttribute('href', '/?q=pump&good=p2&drop=d1');
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('lets an open drop lead the page with only its goods and its own Featured items (%s mode)', async (colorScheme, accent) => {
    const goods = [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 }), good({ goodId: 'p2', name: 'Pumpkin pie', price: 2200 })];
    const data = cookieShop();
    show({ ...data, shop: { ...data.shop, coverUrl: 'https://example.com/cover.jpg' }, drops: [drop({ goods, featured: ['p2'], photoUrl: 'https://example.com/pies.jpg' })] }, { colorScheme, accent });
    const hero = await screen.findByRole('region', { name: 'Holiday pies' });
    expect(within(hero).getByText('Now taking orders')).toBeInTheDocument();
    expect(within(hero).getByRole('heading', { level: 1, name: 'Holiday pies' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(hero).getByRole('button', { name: 'Shop the drop' })).toBeInTheDocument();
    expect(document.querySelector('img[src="https://example.com/cover.jpg"]')).toBeNull();
    const featured = screen.getByRole('region', { name: 'Featured items' });
    expect(within(featured).getByRole('link', { name: /Pumpkin pie/ })).toHaveAttribute('href', '/?good=p2&drop=d1');
    expect(within(featured).queryByText('Pecan pie')).not.toBeInTheDocument();
    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByText('Apple Pie')).not.toBeInTheDocument();
  });

  it('shows the cover and the usual menu when no drop is on', async () => {
    const data = cookieShop();
    show({ ...data, shop: { ...data.shop, coverUrl: 'https://example.com/cover.jpg' } });
    expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
    expect(document.querySelector('img[src="https://example.com/cover.jpg"]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Shop the drop' })).not.toBeInTheDocument();
  });
});

describe('Reviews and Gallery (SF-R10, SF-R03)', () => {
  const reviewShop = (): StorefrontData => {
    const data = fullShop();
    data.shop.reviewsOn = true;
    data.reviews = [
      { name: 'Ada', stars: 5, review: 'Best bread in town' },
      { name: 'Bea', stars: 4, review: LONG },
    ];
    data.gallery = [1, 2, 3].map((n) => ({ goodName: `Loaf ${n}`, imageUrl: `https://example.com/g${n}.jpg` }));
    return data;
  };

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows picked reviews and the gallery after About, before Policies (%s mode)', async (colorScheme, accent) => {
    show(reviewShop(), { colorScheme, accent });
    const reviews = await screen.findByRole('region', { name: 'Reviews' });
    const heading = within(reviews).getByRole('heading', { level: 2, name: 'Reviews' });
    const eyebrow = within(reviews).getByText('What people are saying');
    expect(eyebrow.nextElementSibling).toBe(heading);
    expect(within(reviews).getByRole('img', { name: '5 of 5 stars' })).toBeInTheDocument();
    expect(within(reviews).getByText('Best bread in town')).toBeInTheDocument();
    expect(within(reviews).getByText(LONG)).toBeInTheDocument();
    const gallery = screen.getByRole('region', { name: 'Gallery' });
    const galleryHeading = within(gallery).getByRole('heading', { level: 2, name: 'Gallery' });
    expect(within(gallery).getByText('Life at Annathan Farms').nextElementSibling).toBe(galleryHeading);
    expect(within(gallery).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Loaf 1', 'Loaf 2', 'Loaf 3']);
    const caption = within(gallery).getByText('Loaf 2');
    expect(caption.tagName).toBe('FIGCAPTION');
    expect(caption.style.getPropertyValue('--text-fz')).toBe('var(--mantine-font-size-sm)');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Featured items',
      'Menu',
      'About',
      'Reviews',
      'Gallery',
      'Policies',
      'FAQ',
      'Have something special in mind?',
      'Contact',
    ]);
  });

  it('opens the review form from the thank-you email’s link (DELIVERY-01)', async () => {
    show(reviewShop(), {}, {}, '/?review=1');
    const form = await screen.findByRole('dialog', { name: /review/i });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(form).not.toBeInTheDocument());
  });

  it('shows a View item button on each good card, while the whole card stays the one link', async () => {
    show(reviewShop());
    const featured = await screen.findByRole('region', { name: 'Featured items' });
    const card = within(featured).getAllByRole('link')[0];
    expect(within(card).getByText('View item')).toBeInTheDocument();
    expect(within(card).queryByRole('button')).toBeNull();
    expect(card).not.toHaveAccessibleName(/View item/);
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('gives each section a large hidden icon, taking turns left and right (%s mode, SF-C2-01)', async (colorScheme, accent) => {
    const { container } = show(reviewShop(), { colorScheme, accent });
    await screen.findByRole('region', { name: 'Featured items' });
    const sections: [string, string, string][] = [
      ['Featured items', 'Baker’s picks', 'heart'],
      ['Menu', 'Everything we bake', 'chef-hat'],
      ['About', 'Who we are', 'book'],
      ['Reviews', 'What people are saying', 'message'],
      ['Gallery', 'Life at Annathan Farms', 'photo'],
      ['FAQ', 'Good to know', 'help-circle'],
    ];
    sections.forEach(([region, eyebrow, icon], index) => {
      const section = screen.getByRole('region', { name: region });
      expect(within(section).getByText(eyebrow).querySelector('svg'), region).toBeNull();
      const decor = section.querySelector('[data-decor]');
      expect(decor, region).toHaveAttribute('aria-hidden', 'true');
      expect(decor?.querySelector('svg'), region).toHaveClass(`tabler-icon-${icon}`);
      expect(decor, region).toHaveAttribute('data-side', index % 2 === 0 ? 'left' : 'right');
    });
    const cta = container.querySelector('[data-decor="cta"]');
    expect(cta?.querySelector('svg')).toHaveClass('tabler-icon-chicken');
    expect(cta).toHaveAttribute('data-side', 'left');
    // The special request panel's icon sits inside the colored panel, so the panel crops it.
    expect(cta?.parentElement).toHaveAccessibleName('Have something special in mind?');
    // The footer's Contact has no large icon.
    expect(screen.getByRole('region', { name: 'Contact' }).querySelector('[data-decor]')).toBeNull();
  });

  it('keeps the icons zigzagging when sections are hidden (SF-C2-01)', async () => {
    const data = reviewShop();
    data.shop = { ...data.shop, aboutText: '' };
    data.gallery = [];
    const { container } = show(data);
    await screen.findByRole('region', { name: 'Menu' });
    const sides = [...container.querySelectorAll('[data-decor]')].map((decor) => [decor.getAttribute('data-decor'), decor.getAttribute('data-side')]);
    expect(sides).toEqual([
      ['featured', 'left'],
      ['menu', 'right'],
      ['reviews', 'left'],
      ['faq', 'right'],
      ['cta', 'left'],
    ]);
  });

  it.each([
    ['every section shown', (data: ReturnType<typeof reviewShop>) => data],
    ['Featured, About and Gallery hidden', (data: ReturnType<typeof reviewShop>) => {
      data.goods = data.goods.map((good) => ({ ...good, featured: false }));
      data.shop = { ...data.shop, aboutText: '' };
      data.gallery = [];
      return data;
    }],
  ])('shades every other band after the hero, ending with the footer, with %s (SF-C2-04)', async (_, change) => {
    const { container } = show(change(reviewShop()));
    await screen.findByRole('region', { name: 'Menu' });
    const bands = [...container.querySelectorAll('[data-separator]:has(> div), footer')];
    expect(bands.length).toBeGreaterThan(3);
    expect(bands.map((band) => band.hasAttribute('data-raised'))).toEqual(bands.map((_, index) => index % 2 === 0));
  });

  it('opens each band after the hero with one hidden wheat separator, but not the footer (SF-C2-01)', async () => {
    const { container } = show(reviewShop());
    await screen.findByRole('region', { name: 'Menu' });
    const bands = [...container.querySelectorAll('[data-separator] > div')].map((inner) => inner.parentElement);
    expect(bands.length).toBeGreaterThan(0);
    for (const band of bands) {
      const separators = band?.querySelectorAll(':scope > div > [data-separator]') ?? [];
      expect(separators).toHaveLength(1);
      expect(separators[0]).toHaveAttribute('aria-hidden', 'true');
      expect(separators[0]?.querySelector('svg')).toHaveClass('tabler-icon-wheat');
    }
    expect(container.querySelector('footer [data-separator]')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).closest('section')?.querySelector('[data-separator]')).toBeNull();
  });

  it('draws the apple, wheat and carrot arc behind the hero, hidden from screen readers (SF-C2-01)', async () => {
    show(reviewShop());
    const hero = (await screen.findByRole('heading', { level: 1 })).closest('section');
    const arcs = [...(hero?.querySelectorAll('[data-arc]') ?? [])];
    expect(arcs.map((arc) => arc.getAttribute('data-arc'))).toEqual(['narrow', 'wide']);
    for (const arc of arcs) {
      expect(arc).toHaveAttribute('aria-hidden', 'true');
      await waitFor(() => expect(arc.querySelectorAll('svg')).toHaveLength(3));
      expect([...arc.querySelectorAll('svg')].map((svg) => svg.getAttribute('class'))).toEqual([
        expect.stringContaining('tabler-icon-apple'),
        expect.stringContaining('tabler-icon-wheat'),
        expect.stringContaining('tabler-icon-carrot'),
      ]);
    }
  });

  it('draws the baker’s own hero icons in the arc, left to right (SF-HEROICONS-01)', async () => {
    const data = reviewShop();
    data.shop.heroIcons = ['cake', 'chicken', 'lemon'];
    show(data);
    const hero = (await screen.findByRole('heading', { level: 1 })).closest('section');
    const wide = hero?.querySelector('[data-arc="wide"]');
    await waitFor(() => expect(wide?.querySelectorAll('svg')).toHaveLength(3));
    expect([...(wide?.querySelectorAll('svg') ?? [])].map((svg) => svg.getAttribute('class'))).toEqual([
      expect.stringContaining('tabler-icon-cake'),
      expect.stringContaining('chicken'),
      expect.stringContaining('tabler-icon-lemon'),
    ]);
  });

  it('hides reviews when the baker turned them off, and the gallery when it is empty', async () => {
    const data = reviewShop();
    data.shop.reviewsOn = false;
    data.gallery = [];
    show(data);
    expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Reviews' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Gallery' })).not.toBeInTheDocument();
  });

  it('writes a review, starting at 5 stars, and says thanks', async () => {
    const data = reviewShop();
    data.reviews = [];
    const { mock } = show(data, {}, { 'review.submit': ok({ sent: true }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Write a review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Write a review' });
    expect(within(dialog).getByRole('radio', { name: '5 of 5 stars' })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send review' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Please add your name.');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Ada');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Your review' }), 'So good');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send review' }));
    expect(await within(dialog).findByText('Thank you!')).toBeInTheDocument();
    expect(sentRequests(mock).find((request) => request.action === 'review.submit')?.payload).toMatchObject({
      stars: 5,
      name: 'Ada',
      review: 'So good',
      website: '',
    });
  });

  it('shows the shop’s own message when a review can’t be sent', async () => {
    show(reviewShop(), {}, { 'review.submit': fail('RATE_LIMITED', 'Please wait a minute before sending another.') });
    await userEvent.click(await screen.findByRole('button', { name: 'Write a review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Write a review' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Ada');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Your review' }), 'Yum');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send review' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Please wait a minute');
  });
});

describe('Farmstand on the storefront (FS-03)', () => {
  const inTwoHours = () => new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const standShop = (openUntil = inTwoHours()): StorefrontData => {
    const data = fullShop();
    data.farmstand = {
      openUntil,
      notice: null,
      location: 'End of the driveway, 12 Mill Rd',
      photoUrl: 'https://example.com/stand.jpg',
      items: [
        { good: good({ goodId: 'f1', name: 'Sourdough', price: 900 }), status: 'available', qty: null },
        { good: good({ goodId: 'f2', name: 'Eggs', price: 600 }), status: 'available', qty: 3 },
        { good: good({ goodId: 'f3', name: 'Honey', price: 1200 }), status: 'sold_out', qty: null },
        { good: good({ goodId: 'f4', name: 'Jam', price: 800 }), status: 'coming_soon', qty: null },
        { good: good({ goodId: 'f5', name: LONG, price: 500 }), status: 'available', qty: 0 },
      ],
    };
    return data;
  };

  it('scopes choices and search to each section and retains independent state through good details', async () => {
    const data = standShop();
    data.tags = [{ tagId: 'menu', name: 'Baked' }, { tagId: 'stand', name: 'Fresh' }, { tagId: 'unused', name: 'Sampler sets' }];
    data.goods[0] = { ...data.goods[0]!, tagIds: ['menu'], ingredients: ['Eggs'] };
    data.categories.push({ categoryId: 'farm', name: 'Farm produce', description: '' });
    const egg = data.farmstand!.items[1]!;
    egg.good = { ...egg.good, categoryId: 'farm', tagIds: ['stand'] };
    show(data, {}, {}, '/?category=c1&testCode=keep');
    const menu = await screen.findByRole('region', { name: 'Menu' });
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    await userEvent.type(within(menu).getByRole('searchbox'), 'fresh');
    expect(within(menu).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.clear(within(menu).getByRole('searchbox'));
    const category = within(stand).getByRole('combobox', { name: 'Category' });
    expect(within(category).getByRole('option', { name: 'Farm produce' })).toBeInTheDocument();
    expect(within(category).queryByRole('option', { name: 'Cookies' })).not.toBeInTheDocument();
    await userEvent.selectOptions(category, 'Farm produce');
    await userEvent.type(within(menu).getByRole('searchbox'), 'chocolate');
    await userEvent.type(within(stand).getByRole('searchbox'), 'fresh');
    expect(within(menu).getAllByRole('link')).toHaveLength(1);
    expect(within(stand).getAllByRole('link')).toHaveLength(1);
    const link = within(stand).getByRole('link', { name: /Eggs/ });
    const href = new URL(link.getAttribute('href')!, 'https://example.com').searchParams;
    expect(href.get('category')).toBe('c1');
    expect(href.get('q')).toBe('chocolate');
    expect(href.get('standQ')).toBe('fresh');
    expect(href.get('standCategory')).toBe('farm');
    expect(href.get('testCode')).toBe('keep');
    await userEvent.click(link);
    const panel = await screen.findByRole('dialog', { name: 'Eggs' });
    expect(within(panel).getByText('Available in person only')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Eggs' })).not.toBeInTheDocument());
    expect(within(stand).getByRole('searchbox')).toHaveValue('fresh');
    await userEvent.click(within(menu).getByRole('button', { name: 'Clear filters' }));
    expect(within(menu).getAllByRole('link')).toHaveLength(3);
    expect(within(stand).getAllByRole('link')).toHaveLength(1);
    expect(within(stand).getByRole('searchbox')).toHaveValue('fresh');
    await userEvent.click(within(stand).getByRole('button', { name: 'Clear filters' }));
    expect(within(stand).getAllByRole('link')).toHaveLength(5);
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows the farmstand after the menu with its small round photo and where to find it (%s mode)', async (colorScheme, accent) => {
    const { container } = show(standShop(), { colorScheme, accent });
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    const heading = within(stand).getByRole('heading', { level: 2, name: 'Farmstand' });
    expect(within(stand).getByText('First come, first served').nextElementSibling).toBe(heading);
    const photo = stand.querySelector('img[src^="https://example.com/stand.jpg"]');
    expect(photo).toHaveAttribute('alt', '');
    expect(photo?.previousElementSibling).toBe(heading.parentElement);
    expect(heading.parentElement?.parentElement?.firstElementChild).toBe(heading.parentElement);
    expect(await within(stand).findByText('End of the driveway, 12 Mill Rd')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent).slice(0, 4)).toEqual([
      'Featured items',
      'Menu',
      'Farmstand',
      'About',
    ]);
    expect(container.querySelector('[data-decor="farmstand"] svg')).toHaveClass('tabler-icon-building-store');
  });

  it('says it is open and until when, then that it is closed', async () => {
    const openUntil = inTwoHours();
    const time = new Date(openUntil).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ');
    const view = show(standShop(openUntil));
    expect(await screen.findByText(`Open now until ${time}`)).toBeInTheDocument();
    view.unmount();
    show(standShop(new Date(Date.now() - 60_000).toISOString()));
    expect(await screen.findByText('Closed right now. Come back soon!')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Farmstand' })).not.toHaveAttribute('data-notice');
  });

  it('marks each good sold out, coming soon or how many are left, all bought in person only', async () => {
    show(standShop());
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    await within(stand).findByText('Sourdough');
    expect(within(stand).getAllByText('Buy in person only')).toHaveLength(5);
    expect(within(stand).getByText('3 left')).toBeInTheDocument();
    expect(within(stand).getAllByText('Sold out')).toHaveLength(2);
    expect(within(stand).getByText('Coming soon')).toBeInTheDocument();
    expect(within(stand).getByText(LONG)).toBeInTheDocument();
    expect(within(stand).getAllByRole('link')).toHaveLength(5);
    expect(within(stand).queryByRole('button')).toBeNull();
    expect(within(stand).getAllByText('View item')).toHaveLength(5);
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('fades only Farmstand sold-out photos using Farmstand stock (%s mode)', async (colorScheme, accent) => {
    const data = standShop();
    const items = data.farmstand!.items;
    items[0]!.good = { ...items[0]!.good, stockMode: 'total', stockLeft: 0 };
    items[2]!.good = { ...items[2]!.good, imageUrl: 'https://example.com/honey.jpg' };
    items[3]!.good = { ...items[3]!.good, stockMode: 'total', stockLeft: 0 };
    show(data, { colorScheme, accent });
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    const honey = await within(stand).findByRole('link', { name: /Honey/ });
    const emptyCount = within(stand).getByRole('link', { name: new RegExp(LONG) });
    for (const card of [honey, emptyCount]) {
      const photo = card.querySelector('[data-sold-out]');
      expect(photo).toHaveClass(classes.soldOutPhoto);
      expect(photo).not.toContainElement(within(card).getByText('Sold out'));
      expect(photo?.parentElement).toContainElement(within(card).getByText('Sold out'));
      expect(card).not.toHaveClass(classes.soldOutPhoto);
    }
    expect(honey.querySelector('[data-sold-out]')).toContainElement(within(honey).getByRole('img', { name: 'Honey' }));
    expect(emptyCount.querySelector('[data-sold-out] svg')).toBeInTheDocument();
    for (const name of ['Sourdough', 'Eggs', 'Jam']) {
      const card = within(stand).getByRole('link', { name: new RegExp(name) });
      expect(card.querySelector('[data-sold-out]')).toBeNull();
      expect(card.querySelector(`.${classes.soldOutPhoto}`)).toBeNull();
    }
    await userEvent.click(honey);
    const panel = await screen.findByRole('dialog', { name: 'Honey' });
    expect(within(panel).getByRole('img', { name: 'Honey' }).closest(`.${classes.soldOutPhoto}`)).toBeNull();
    expect(within(panel).getByText('Available in person only')).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('opens farmstand-only goods with details but no ordering or messaging controls (%s mode)', async (colorScheme, accent) => {
    const data = standShop();
    const item = data.farmstand!.items[0];
    item.good = { ...item.good, description: 'A slow-fermented loaf.', allergens: 'Wheat', ingredients: ['Flour', 'Water'] };
    show(data, { colorScheme, accent });
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    const link = await within(stand).findByRole('link', { name: /Sourdough/ });
    expect(link).toHaveAttribute('href', '/?good=f1&farmstand=1');
    await userEvent.click(link);
    const panel = await screen.findByRole('dialog', { name: 'Sourdough' });
    expect(within(panel).getByText('A slow-fermented loaf.')).toBeInTheDocument();
    expect(within(panel).getByText(/Allergens:/).parentElement).toHaveTextContent('Allergens: Wheat');
    expect(within(panel).getByRole('status')).toHaveTextContent('Available in person only');
    await userEvent.click(within(panel).getByRole('button', { name: 'Ingredients' }));
    expect(await within(panel).findByText('Flour, Water')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /Add to order|Message/ })).toBeNull();
    expect(within(panel).queryByRole('spinbutton')).toBeNull();
    expect(within(panel).queryByRole('textbox')).toBeNull();
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(stand).getByRole('link', { name: /Sourdough/ })).toBeInTheDocument();
  });

  it.each([true, false])('keeps a shared good view-only from Farmstand but preserves its Menu action (requests %s)', async (requestsOn) => {
    const data = standShop();
    data.ordering.requestsOn = requestsOn;
    data.farmstand!.items[0].good = data.goods[0];
    show(data);
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    await userEvent.click(await within(stand).findByRole('link', { name: /Chocolate Chip/ }));
    const panel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(panel).getByRole('status')).toHaveTextContent('Available in person only');
    expect(within(panel).queryByRole('button', { name: /Add to order|Message/ })).toBeNull();
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(within(screen.getByRole('region', { name: 'Menu' })).getByRole('link', { name: /Chocolate Chip/ }));
    const menuPanel = await screen.findByRole('dialog', { name: 'Chocolate Chip' });
    expect(within(menuPanel).getByRole('button', { name: requestsOn ? /Add to order/ : 'Message for availability' })).toBeInTheDocument();
    expect(within(menuPanel).queryByText('Available in person only')).toBeNull();
  });

  it('opens a direct farmstand link without treating it as a drop order', async () => {
    show(standShop(), {}, {}, '/?good=f1&farmstand=1&drop=missing');
    const panel = await screen.findByRole('dialog', { name: 'Sourdough' });
    expect(within(panel).getByRole('status')).toHaveTextContent('Available in person only');
    expect(within(panel).queryByRole('button', { name: /Add to order|Message/ })).toBeNull();
  });

  it.each([
    ['f2', 'Eggs'],
    ['f3', 'Honey'],
    ['f4', 'Jam'],
    ['f5', LONG],
  ])('keeps %s view-only even when the stand is closed or the item is unavailable', async (goodId, name) => {
    const data = standShop('');
    data.shop.paused = true;
    show(data, {}, {}, `/?good=${goodId}&farmstand=1`);
    const panel = await screen.findByRole('dialog', { name });
    expect(within(panel).getByRole('status')).toHaveTextContent('Available in person only');
    expect(within(panel).queryByRole('button', { name: /Add to order|Message/ })).toBeNull();
    expect(within(panel).queryByRole('spinbutton')).toBeNull();
  });

  it('jumps to the farmstand from its header link, between Menu and About', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(standShop());
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    const labels = within(nav).getAllByRole('button').map((b) => b.textContent);
    expect(labels.slice(labels.indexOf('Menu'), labels.indexOf('Menu') + 3)).toEqual(['Menu', 'Farmstand', 'About']);
    await userEvent.click(within(nav).getByRole('button', { name: 'Farmstand' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Farmstand' }));
  });

  it.each(['light', 'dark'] as const)('shows the farmstand banner at the top and jumps to the farmstand (BANNER-02, %s mode)', async (colorScheme) => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(standShop(), { colorScheme, accent: '#2255AA' });
    const banner = await screen.findByRole('status', { name: 'Farmstand' });
    expect(banner).toHaveTextContent('Farmstand is currently open!');
    expect(banner).toHaveAttribute('data-open', 'true');
    expect(within(banner).queryByRole('button', { name: /Close/ })).toBeNull();
    await userEvent.click(within(banner).getByRole('button', { name: 'Farmstand is currently open!' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Farmstand' }));
  });

  it.each(['light', 'dark'] as const)('uses the closed banner state once its closing time has passed (%s mode)', async (colorScheme) => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(standShop(new Date(Date.now() - 60 * 1000).toISOString()), { colorScheme, accent: '#2255AA' });
    const banner = await screen.findByRole('status', { name: 'Farmstand' });
    expect(banner).toHaveTextContent('Farmstand is closed, come back soon!');
    expect(banner).toHaveAttribute('data-open', 'false');
    await userEvent.click(within(banner).getByRole('button', { name: 'Farmstand is closed, come back soon!' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Farmstand' }));
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('says why it is closed while a closed notice is on, (FS-NOTICE-01, %s mode)', async (colorScheme, accent) => {
    const tonight = new Date();
    tonight.setHours(23, 59, 59, 0);
    const data = standShop('');
    data.farmstand!.notice = { reason: 'wind', icon: 'wind', message: 'Gusts up to 40 mph, stay safe!', until: tonight.toISOString() };
    show(data, { colorScheme, accent });
    const banner = await screen.findByRole('status', { name: 'Farmstand' });
    expect(banner).toHaveTextContent('Farmstand closed today: too windy');
    expect(banner).toHaveAttribute('data-open', 'false');
    expect(banner.querySelector('svg')).toHaveClass('tabler-icon-wind');
    const stand = screen.getByRole('region', { name: 'Farmstand' });
    expect(await within(stand).findByText('Closed today: Too windy')).toBeInTheDocument();
    expect(within(stand).getByText('Gusts up to 40 mph, stay safe!')).toBeInTheDocument();
    expect(banner).toHaveAttribute('data-notice', 'true');
    expect(within(stand).getByText('Closed today: Too windy').closest('[data-notice]')).not.toBeNull();
  });

  it('goes back to the usual closed words once a closed notice has ended (FS-NOTICE-01)', async () => {
    const data = standShop('');
    data.farmstand!.notice = { reason: 'rain', icon: 'rain', message: '', until: new Date(Date.now() - 1000).toISOString() };
    show(data);
    expect(await screen.findByRole('status', { name: 'Farmstand' })).toHaveTextContent('Farmstand is closed, come back soon!');
    expect(await screen.findByText('Closed right now. Come back soon!')).toBeInTheDocument();
  });

  it('leaves the farmstand, its link and its icon out when the shop sends none', async () => {
    const { container } = show(fullShop());
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    expect(within(nav).queryByRole('button', { name: 'Farmstand' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Farmstand' })).toBeNull();
    expect(container.querySelector('[data-decor="farmstand"]')).toBeNull();
  });

  const openDrop = (hideFarmstand: boolean): PublicDrop => ({
    dropId: 'd1', name: 'Holiday pies', message: '', state: 'open', opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07',
    goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], theme: null, hideFarmstand,
  });

  it.each(['light', 'dark'] as const)('hides the farmstand and leaves its banner plain while an open drop hides it (SF-DROP-FARMSTAND-01, %s mode)', async (colorScheme) => {
    const data = standShop();
    data.drops = [openDrop(true)];
    const { container } = show(data, { colorScheme, accent: '#2255AA' });
    const banner = await screen.findByRole('status', { name: 'Farmstand' });
    expect(banner).toHaveTextContent('Farmstand is currently open!');
    expect(within(banner).queryByRole('button')).toBeNull();
    expect(within(banner).queryByRole('link')).toBeNull();
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    expect(within(nav).queryByRole('button', { name: 'Farmstand' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Farmstand' })).toBeNull();
    expect(container.querySelector('[data-decor="farmstand"]')).toBeNull();
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows a short farmstand section on the drop, leading to the farmstand page (SITE-01, FS-DROP-01, K4, %s mode)', async (colorScheme, accent) => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    const data = standShop();
    data.drops = [openDrop(false)];
    const { container } = show(data, { colorScheme, accent });
    await screen.findByText('Pecan pie');
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    expect(await within(stand).findByText('Open now', { exact: false })).toBeInTheDocument();
    expect(within(stand).getByText('End of the driveway, 12 Mill Rd')).toBeInTheDocument();
    // Three small cards, ones still for sale first, then View all in the fourth spot; no search or filters.
    const cards = await within(stand).findAllByRole('link', { name: /Sourdough|Eggs|Honey|Jam/ });
    expect(cards.map((card) => card.textContent)).toEqual([expect.stringContaining('Sourdough'), expect.stringContaining('Eggs'), expect.stringContaining('Jam')]);
    expect(within(stand).queryByText('Buy in person only')).toBeNull();
    expect(within(stand).queryByText('View item')).toBeNull();
    expect(within(stand).queryByRole('searchbox')).toBeNull();
    expect(within(stand).getByRole('link', { name: /Sourdough/ })).toHaveAttribute('href', '/?good=f1&farmstand=1');
    // Short 4:3 photos keep the small cards shorter than the drop's square ones (FS-DROP-03).
    expect((cards[0]!.querySelector('.mantine-AspectRatio-root') as HTMLElement).style.getPropertyValue('--ar-ratio')).toBe(String(4 / 3));
    expect(container.querySelector('[data-decor="farmstand"]')).not.toBeNull();
    const nav = await screen.findByRole('navigation', { name: 'Site' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Farmstand' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(stand);
    const banner = screen.getByRole('status', { name: 'Farmstand' });
    expect(within(banner).getByRole('link', { name: 'Farmstand is currently open!' })).toHaveAttribute('href', '/farmstand');
    const links = within(stand).getAllByRole('link');
    expect(links).toHaveLength(4);
    expect(links[3]).toHaveAccessibleName('View all farmstand items');
    await userEvent.click(links[3]!);
    expect(await screen.findByRole('region', { name: 'Holiday pies is taking orders' })).toBeInTheDocument();
    expect(screen.queryByText('Pecan pie')).toBeNull();
  });

  it('keeps View all farmstand items when the drop shows every farmstand good (FS-DROP-01)', async () => {
    const data = standShop();
    data.farmstand!.items = data.farmstand!.items.slice(0, 2);
    data.drops = [openDrop(false)];
    show(data);
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    expect(await within(stand).findByRole('link', { name: 'View all farmstand items' })).toHaveAttribute('href', '/farmstand');
    expect(within(stand).getAllByRole('link')).toHaveLength(3);
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('gives the farmstand its own page while a drop is open, with a way back to the drop (SITE-01, %s mode)', async (colorScheme, accent) => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    const data = standShop();
    data.drops = [openDrop(false)];
    show(data, { colorScheme, accent }, {}, '/farmstand');
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    expect(within(stand).getByText('Sourdough')).toBeInTheDocument();
    // No hero: the farmstand is the page's heading, then the drop, then About (FS-PAGE-01).
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Farmstand']);
    const order = screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'));
    expect(order.indexOf('Farmstand')).toBeLessThan(order.indexOf('Holiday pies is taking orders'));
    expect(order.indexOf('Holiday pies is taking orders')).toBeLessThan(order.indexOf('About'));
    const nav = screen.getByRole('navigation', { name: 'Site' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Drop' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Holiday pies is taking orders' }));
    expect(screen.queryByRole('region', { name: 'Menu' })).toBeNull();
    expect(screen.queryByText('Pecan pie')).toBeNull();
    expect(screen.queryByText(/Order \d+ days? ahead/)).toBeNull();
    const back = screen.getByRole('region', { name: 'Holiday pies is taking orders' });
    expect(within(back).getByRole('link', { name: 'See the drop' })).toHaveAttribute('href', '/');
    const banner = screen.getByRole('status', { name: 'Farmstand' });
    await userEvent.click(within(banner).getByRole('button', { name: 'Farmstand is currently open!' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(stand);
    await userEvent.click(within(back).getByRole('link', { name: 'See the drop' }));
    expect(await screen.findByText('Pecan pie')).toBeInTheDocument();
  });

  it('keeps the farmstand page when a farmstand good is opened and closed (SITE-01)', async () => {
    const data = standShop();
    data.drops = [openDrop(false)];
    show(data, {}, {}, '/farmstand');
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    await userEvent.click(within(stand).getByRole('link', { name: /Sourdough/ }));
    const panel = await screen.findByRole('dialog', { name: 'Sourdough' });
    expect(within(panel).getByRole('status')).toHaveTextContent('Available in person only');
    expect(screen.queryByText('Pecan pie')).toBeNull();
  });

  it.each([
    ['no drop is open', null],
    ['the open drop hides the farmstand', true],
  ] as const)('sends the farmstand page to the home page when %s (SITE-01)', async (_label, hide) => {
    const data = standShop();
    if (hide !== null) data.drops = [openDrop(hide)];
    show(data, {}, {}, '/farmstand');
    if (hide === null) expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
    else expect(await screen.findByText('Pecan pie')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Holiday pies is taking orders' })).toBeNull();
  });

  it('shows the open drop at its own address, and its goods open there (SITE-02)', async () => {
    const data = standShop();
    data.drops = [{ ...openDrop(false), slug: 'holiday-pies-2026' }];
    show(data, {}, {}, '/drops/holiday-pies-2026');
    const pie = await screen.findByRole('link', { name: /Pecan pie/ });
    expect(pie.getAttribute('href')).toMatch(/^\/drops\/holiday-pies-2026\?good=p1/);
    const stand = await screen.findByRole('region', { name: 'Farmstand' });
    expect(await within(stand).findByRole('link', { name: 'View all farmstand items' })).toHaveAttribute('href', '/farmstand');
  });

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows an ended drop on the drop page, with its goods to look at but not order (SITE-02, %s mode)', async (colorScheme, accent) => {
    const data = standShop();
    data.drops = [{ ...openDrop(false), slug: 'holiday-pies-2026' }];
    data.pastDrops = [
      pastDropSchema.parse({
        slug: 'fall-pies-2026', name: 'Fall pies', pickupDate: '2026-10-01', photoUrl: 'https://example.com/fall.jpg',
        goods: [good({ goodId: 'a1', name: 'Apple crumble pie', price: 2400 })],
      }),
    ];
    const { container } = show(data, { colorScheme, accent }, {}, '/drops/fall-pies-2026');
    const hero = await screen.findByRole('region', { name: 'Fall pies' });
    expect(within(hero).getByRole('heading', { level: 1, name: 'Fall pies' })).toBeInTheDocument();
    expect(within(hero).getByText('This drop has ended')).toBeInTheDocument();
    expect(within(hero).getByText(/Pickup was .*October 1/)).toBeInTheDocument();
    expect(container.querySelector('img[src="https://example.com/fall.jpg"]')).not.toBeNull();
    expect(within(hero).getByRole('link', { name: 'See Holiday pies' })).toHaveAttribute('href', '/drops/holiday-pies-2026');
    expect(within(hero).getByRole('link', { name: 'Go to the shop' })).toHaveAttribute('href', '/');
    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByText('Apple crumble pie')).toBeInTheDocument();
    expect(within(menu).queryByRole('link')).toBeNull();
    expect(screen.queryByText('Pecan pie')).toBeNull();
    expect(screen.queryByRole('button', { name: /Add to order/ })).toBeNull();
  });

  it('still shows the drop page for an ended drop from an older menu copy without its goods (SITE-02)', async () => {
    const data = standShop();
    data.pastDrops = [pastDropSchema.parse({ slug: 'fall-pies-2026', name: 'Fall pies', pickupDate: '2026-10-01', photoUrl: '' })];
    show(data, {}, {}, '/drops/fall-pies-2026');
    expect(await screen.findByRole('heading', { level: 1, name: 'Fall pies' })).toBeInTheDocument();
    expect(screen.getByText('This drop has ended')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Menu' })).toBeNull();
  });

  it('waits for the fresh menu before deciding a drop address is unknown, when this device has an older copy (SITE-02)', async () => {
    saveStorefrontCopy(SHOP, standShop(), Date.now() - 60_000);
    const data = standShop();
    data.pastDrops = [pastDropSchema.parse({ slug: 'holiday-drop-2026', name: 'Holiday Drop', pickupDate: '2026-12-23', photoUrl: '' })];
    show(data, {}, {}, '/drops/holiday-drop-2026');
    expect(await screen.findByRole('heading', { level: 1, name: 'Holiday Drop' })).toBeInTheDocument();
  });

  it('sends an unknown drop address to the home page (SITE-02)', async () => {
    show(standShop(), {}, {}, '/drops/no-such-drop');
    expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
  });
});

describe('Visible sections (VIS-01)', () => {
  const allShop = (): StorefrontData => {
    const data = fullShop();
    data.gallery = [1, 2, 3].map((n) => ({ goodName: `Loaf ${n}`, imageUrl: `https://example.com/g${n}.jpg` }));
    return data;
  };
  const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const jumpLabels = async () =>
    within(await screen.findByRole('navigation', { name: 'Site' }))
      .getAllByRole('button')
      .map((b) => b.textContent);

  it.each([
    ['featured', 'Featured items', 'Featured items', 'featured'],
    ['menu', 'Menu', 'Menu', 'menu'],
    ['about', 'About', 'About', 'about'],
    ['gallery', 'Gallery', null, 'gallery'],
    ['policies', 'Policies', null, null],
    ['faq', 'FAQ', 'FAQ', 'faq'],
  ] as const)('hides %s, its jump link and its icon when switched off', async (key, heading, jump, decor) => {
    const data = allShop();
    data.shop.sections = { ...data.shop.sections, [key]: false };
    const { container } = show(data, { colorScheme: 'dark' });
    await screen.findByRole('heading', { level: 1 });
    expect(headings()).not.toContain(heading);
    if (jump) expect(await jumpLabels()).not.toContain(jump);
    if (decor) expect(container.querySelector(`[data-decor="${decor}"]`)).toBeNull();
  });

  it('shows everything for an older shop script that sends no sections', async () => {
    const data = allShop();
    const oldShop: Partial<StorefrontData['shop']> = { ...data.shop };
    delete oldShop.sections;
    show({ ...data, shop: oldShop } as unknown as StorefrontData);
    await screen.findByRole('heading', { level: 1 });
    expect(headings()).toEqual(expect.arrayContaining(['Featured items', 'Menu', 'About', 'Gallery', 'Policies', 'FAQ']));
  });

  const pies = (state: PublicDrop['state']): PublicDrop => ({
    dropId: 'd1', name: 'Holiday pies', message: '', state, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07',
    goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], theme: null,
  });

  it('still shows an open drop’s goods with Menu switched off', async () => {
    const data = allShop();
    data.shop.sections = { ...data.shop.sections, menu: false };
    show({ ...data, drops: [pies('open')] });
    const menu = await screen.findByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: /Pecan pie/ })).toBeInTheDocument();
  });

  it('hides the Coming soon drop when switched off, and keeps the usual hero', async () => {
    const data = allShop();
    data.shop.sections = { ...data.shop.sections, upcomingDrop: false };
    show({ ...data, drops: [pies('upcoming')] });
    expect(await screen.findByRole('heading', { level: 1, name: 'Small-batch bakes' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Holiday pies' })).toBeNull();
    expect(await jumpLabels()).not.toContain('Coming soon');
  });
});

describe('Google Analytics events (D-206)', () => {
  const events = () => (window.dataLayer ?? []).filter((entry): entry is { event: string } => typeof entry === 'object' && entry !== null && 'event' in entry);
  const named = (event: string) => events().filter((entry) => entry.event === event);
  beforeEach(() => {
    delete window.dataLayer;
  });

  it('records which goods are viewed, added and removed, with prices in dollars', async () => {
    show(cookieShop());
    const sheet = await openGood('Chocolate Chip');
    await waitFor(() => expect(named('view_item')).toHaveLength(1));
    expect(named('view_item')[0]).toMatchObject({ ecommerce: { value: 18, items: [{ item_id: 'g1', item_name: 'Chocolate Chip', price: 18, quantity: 1 }] } });

    await userEvent.click(within(sheet).getByRole('button', { name: /Add to order/ }));
    expect(named('add_to_cart')).toEqual([
      { event: 'add_to_cart', order_kind: 'menu', ecommerce: { currency: 'USD', value: 18, items: [{ item_id: 'g1', item_name: 'Chocolate Chip', price: 18, quantity: 1 }] } },
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'View cart' }));
    const list = await screen.findByRole('dialog', { name: 'Your cart' });
    await userEvent.click(within(list).getByRole('button', { name: 'Remove Chocolate Chip' }));
    expect(named('remove_from_cart')[0]).toMatchObject({ removed_by: 'cart', ecommerce: { items: [{ item_id: 'g1' }] } });
  });

  it('records social link clicks by name', async () => {
    show(fullShop());
    const instagram = await screen.findByRole('link', { name: 'Instagram' });
    instagram.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(instagram);
    expect(named('social_click')).toEqual([{ event: 'social_click', link_label: 'Instagram', link_url: 'https://instagram.com/crumb' }]);
  });
});

describe('Landing page (SITE-04, LANDING-01)', () => {
  const SHOP_SITE = 'https://shop.example.com';
  const post = (slug: string, title: string) => ({ slug, title, excerpt: '', coverUrl: '', coverAlt: '', publishedOn: '' });
  const drop = (state: PublicDrop['state'], hideFarmstand = false): PublicDrop => ({
    dropId: 'd1', name: 'Holiday pies', message: '', state, opensOn: '2026-12-10', closesOn: '2026-12-15', pickupDate: '2026-12-20',
    goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], theme: null, hideFarmstand, slug: 'holiday-pies-2026',
  });
  const landingShop = (...drops: PublicDrop[]): StorefrontData => {
    const data = fullShop();
    data.shop.location = 'Prescott Valley, AZ';
    data.farmstand = {
      openUntil: '', notice: null, location: '', photoUrl: '',
      items: ['Eggs', 'Honey', 'Jam', 'Salsa'].map((name, index) => ({ good: good({ goodId: `f${index}`, name }), status: 'available' as const, qty: null })),
    };
    data.blogLatest = [
      { ...post('pie-crust', 'Pie crust'), excerpt: LONG, coverUrl: 'https://example.com/pie.jpg', coverAlt: 'A pie', publishedOn: '2026-12-20', categoryName: 'Recipes' },
      post('goat-notes', 'Goat notes'),
      post('seed-list', 'Seed list'),
      post('older', 'An older post'),
    ];
    data.drops = drops;
    return data;
  };
  const hero = async () => (await screen.findByRole('heading', { level: 1 })).closest('section') as HTMLElement;

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('opens with its own hero, then the blog, the farmstand and About, and nothing from the shop’s page (%s mode)', async (colorScheme, accent) => {
    const data = landingShop();
    data.gallery = [1, 2].map((n) => ({ goodName: `Loaf ${n}`, imageUrl: `https://example.com/g${n}.jpg` }));
    show(data, { colorScheme, accent }, {}, '/on-landing-host');
    const top = within(await hero());
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(top.getByRole('heading', { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
    expect(top.getByText(LANDING_WORDS)).toBeInTheDocument();
    expect(top.getByRole('link', { name: 'Read the blog' })).toHaveAttribute('href', '/blog/');
    expect(top.getByRole('link', { name: 'Visit the farmstand' })).toHaveAttribute('href', `${SHOP_SITE}/#farmstand`);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent).slice(0, 3)).toEqual(['From the blog', 'Farmstand', 'About']);
    expect(screen.queryByText('Small-batch bakes')).toBeNull();
    expect(screen.queryByRole('status', { name: 'Farmstand' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Gallery' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Menu' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'See the drop' })).toBeNull();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('uses the baker’s own headline, words and wide photo, however long', async () => {
    const data = landingShop();
    Object.assign(data.shop, { landingTitle: LONG, landingText: 'Notes from the farm.', landingPhotoUrl: 'https://drive.google.com/thumbnail?id=wide&sz=w800' });
    show(data, {}, {}, '/landing');
    const top = await hero();
    expect(within(top).getByRole('heading', { level: 1, name: LONG })).toBeInTheDocument();
    expect(within(top).getByText('Notes from the farm.')).toBeInTheDocument();
    expect(top.querySelector('img')).toHaveAttribute('src', expect.stringContaining('sz=w1600'));
  });

  it('shows the three newest posts in this tab, with the way to the rest', async () => {
    show(landingShop(), {}, {}, '/on-landing-host');
    const blog = within(await screen.findByRole('region', { name: 'From the blog' }));
    expect(blog.getAllByRole('link').map((link) => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      ['/blog/pie-crust/', null],
      ['/blog/goat-notes/', null],
      ['/blog/seed-list/', null],
      ['/blog/', null],
    ]);
    expect(blog.getByRole('link', { name: 'See all posts' })).toBeInTheDocument();
    expect(blog.getByRole('img', { name: 'A pie' })).toBeInTheDocument();
    expect(blog.getByText('December 20, 2026')).toBeInTheDocument();
    // Each card names its category when the shop script sends one (BLOG-29).
    expect(within(blog.getByRole('link', { name: /Pie crust/ })).getByText('Recipes')).toBeInTheDocument();
    expect(within(blog.getByRole('link', { name: /Goat notes/ })).queryByText('Recipes')).toBeNull();
  });

  it('says what the blog is before the first post, with Our story once it is published', async () => {
    const data = landingShop();
    data.blogLatest = [];
    data.blogPages = [{ slug: 'our-story', title: 'Our story', inMenu: true }];
    show(data, {}, {}, '/on-landing-host');
    const blog = within(await screen.findByRole('region', { name: 'From the blog' }));
    expect(blog.getByText(/first posts are on their way/)).toBeInTheDocument();
    expect(blog.getByRole('link', { name: 'Read our story' })).toHaveAttribute('href', '/blog/our-story/');
    expect(blog.queryByRole('link', { name: 'See all posts' })).toBeNull();
    const about = within(screen.getByRole('region', { name: 'About' }));
    expect(about.getByRole('link', { name: 'Read our full story' })).not.toHaveAttribute('target');
  });

  it('shows neighbors three farmstand goods and the way to the rest', async () => {
    show(landingShop(), {}, {}, '/on-landing-host');
    const stand = within(await screen.findByRole('region', { name: 'Farmstand' }));
    expect(stand.getByText('For our Prescott Valley neighbors')).toBeInTheDocument();
    expect(await stand.findByText('Eggs')).toBeInTheDocument();
    expect(stand.getByText('Jam')).toBeInTheDocument();
    expect(stand.queryByText('Salsa')).toBeNull();
    expect(stand.getByRole('link', { name: 'View all farmstand items' })).toHaveAttribute('href', `${SHOP_SITE}/#farmstand`);
  });

  it.each([
    ['light', 'open', 'Drop taking orders'],
    ['dark', 'upcoming', 'Drop coming soon'],
  ] as const)('stays put with a notice of the drop above everything (%s mode, %s)', async (colorScheme, state, name) => {
    show(landingShop(drop(state)), { colorScheme, accent: '#2255AA' }, {}, '/on-landing-host');
    const notice = await screen.findByRole('region', { name });
    expect(notice).toHaveTextContent('Holiday pies');
    expect(within(notice).getByRole('link', { name: /See the drop/ })).toHaveAttribute('href', `${SHOP_SITE}/drops/holiday-pies-2026`);
    expect(screen.queryByText('Pecan pie')).toBeNull();
    // While a drop is open the farmstand has its own page on the shop (FS-PAGE-01).
    expect(within(await hero()).getByRole('link', { name: 'Visit the farmstand' })).toHaveAttribute(
      'href',
      `${SHOP_SITE}${state === 'open' ? '/farmstand' : '/#farmstand'}`,
    );
  });

  it.each([
    ['the farmstand is off', () => ({ ...landingShop(), farmstand: null })],
    ['an open drop hides the farmstand', () => landingShop(drop('open', true))],
  ])('sends locals to the shop while %s', async (_when, data) => {
    show(data(), {}, {}, '/on-landing-host');
    const top = within(await hero());
    expect(top.getByRole('link', { name: 'Visit the shop' })).toHaveAttribute('href', `${SHOP_SITE}/`);
    expect(screen.queryByRole('region', { name: 'Farmstand' })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Pages' })).queryByRole('link', { name: 'Farmstand' })).toBeNull();
  });

  it('still welcomes visitors with nothing set up', async () => {
    show(emptyShop(), {}, {}, '/landing');
    expect(await screen.findByRole('heading', { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'From the blog' })).toBeInTheDocument();
  });
});

describe('Links to a section (LANDING-01)', () => {
  it.each([
    ['/#farmstand', ['farmstand']],
    ['/farmstand', ['farmstand']],
    ['/#not-a-section', []],
  ])('opens %s at that section once the menu has loaded', async (path, expected) => {
    const jumped: string[] = [];
    HTMLElement.prototype.scrollIntoView = function scrollIntoView(this: HTMLElement) {
      jumped.push(this.id);
    };
    const data = fullShop();
    data.farmstand = { openUntil: '', notice: null, location: '', photoUrl: '', items: [] };
    show(data, {}, {}, path);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(jumped).toEqual(expected));
  });
});

describe('Site menu (NAV-01)', () => {
  const BLOG = 'https://annathanfarms.com/blog/';
  const menuShop = (drop?: 'open' | 'upcoming'): StorefrontData => {
    const data = fullShop();
    data.farmstand = { openUntil: '', notice: null, location: '', photoUrl: '', items: [{ good: good({ goodId: 'f1', name: 'Eggs' }), status: 'available', qty: null }] };
    if (drop) {
      data.drops = [{
        dropId: 'd1', name: 'Holiday pies', message: '', state: drop, opensOn: '2026-12-10', closesOn: '2026-12-15', pickupDate: '2026-12-20',
        goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], theme: null, hideFarmstand: false, slug: 'holiday-pies-2026',
      }];
    }
    return data;
  };
  const siteNav = () => screen.findByRole('navigation', { name: 'Site' });
  const pageLinks = async () => {
    const links = within(await siteNav()).getAllByRole('link');
    return links.map((link) => [link.textContent, link.getAttribute('href'), link.getAttribute('target')]);
  };
  const navOrder = async () =>
    within(await siteNav())
      .getAllByRole('listitem')
      .map((item) => item.textContent);
  const BLOG_LINK = ['Blog (opens in a new tab)', BLOG, '_blank'];

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('jumps to the shop sections, then ends with Blog in a new tab (NAV-03, %s mode)', async (colorScheme, accent) => {
    show(menuShop('upcoming'), { colorScheme, accent });
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    expect((await navOrder()).at(-1)).toBe('Blog (opens in a new tab)');
    expect(within(await siteNav()).getByRole('link', { name: 'Blog (opens in a new tab)' })).toHaveAttribute('rel', 'noopener');
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  it.each(['light', 'dark'] as const)('jumps to the drop’s short farmstand section, with Blog the only page (FS-DROP-01, %s mode)', async (colorScheme) => {
    show(menuShop('open'), { colorScheme });
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    expect(await navOrder()).toContain('Farmstand');
  });

  it('underlines only the section in view, never a page (NAV-02)', async () => {
    show(menuShop('open'), {}, {}, '/drops/holiday-pies-2026');
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    const marked = within(await siteNav()).queryAllByRole('link').filter((link) => link.hasAttribute('aria-current'));
    expect(marked).toEqual([]);
  });

  it('gives an ended drop’s page the menu and its own jumps (it had none)', async () => {
    const data = menuShop();
    data.pastDrops = [pastDropSchema.parse({ slug: 'fall-pies-2026', name: 'Fall pies', pickupDate: '2026-10-01', photoUrl: '', goods: [good({ goodId: 'a1', name: 'Apple crumble pie' })] })];
    show(data, {}, {}, '/drops/fall-pies-2026');
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    expect(within(screen.getByRole('navigation', { name: 'Site' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Menu', 'Contact']);
  });

  it('gives the farmstand page its own jumps and Blog (FS-PAGE-01)', async () => {
    show(menuShop('open'), {}, {}, '/farmstand');
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    expect(within(screen.getByRole('navigation', { name: 'Site' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Farmstand', 'Drop', 'About', 'Contact']);
  });

  it.each(['light', 'dark'] as const)('gives the landing page only its two ways in, in this tab (LANDING-01, %s mode)', async (colorScheme) => {
    show(menuShop(), { colorScheme }, {}, '/on-landing-host');
    const nav = await screen.findByRole('navigation', { name: 'Pages' });
    expect(within(nav).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      ['Blog', '/blog/', null],
      ['Farmstand', 'https://shop.example.com/#farmstand', null],
    ]);
    expect(within(nav).queryAllByRole('button')).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('keeps the blog’s pages out of the shop menu and opens Read our full story in a new tab (%s mode, PAGES-01)', async (colorScheme) => {
    const data = menuShop('upcoming');
    data.blogPages = [
      { slug: 'our-story', title: 'Our story', inMenu: true },
      { slug: 'wholesale', title: 'Wholesale', inMenu: false },
    ];
    show(data, { colorScheme });
    expect(await pageLinks()).toEqual([BLOG_LINK]);
    const about = screen.getByRole('region', { name: 'About' });
    expect(within(about).getByText('Who we are')).toBeInTheDocument();
    const story = within(about).getByRole('link', { name: 'Read our full story (opens in a new tab)' });
    expect(story).toHaveAttribute('href', `${BLOG}our-story/`);
    expect(story).toHaveAttribute('target', '_blank');
  });

  it('opens the footer’s blog links in a new tab and keeps Farmstand in this one (NAV-03)', async () => {
    const data = menuShop('upcoming');
    data.blogPages = [{ slug: 'our-story', title: 'Our story', inMenu: true }];
    show(data);
    const footer = await screen.findByRole('contentinfo');
    const links = within(footer)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('target')]);
    expect(links).toEqual(
      expect.arrayContaining([
        ['Farmstand', null],
        ['Blog (opens in a new tab)', '_blank'],
        ['Our story (opens in a new tab)', '_blank'],
      ]),
    );
    expect(links.map(([label]) => label)).not.toContain('Shop');
  });

  it('hides Read our full story while Our story is not published', async () => {
    show(menuShop('upcoming'));
    const about = await screen.findByRole('region', { name: 'About' });
    expect(within(about).queryByRole('link', { name: /Read our full story/ })).toBeNull();
  });

  it.each(['light', 'dark'] as const)('opens the menu as one list, with no On this page heading, and closes with Escape (%s mode)', async (colorScheme) => {
    show(menuShop('open'), { colorScheme, accent: '#2255AA' });
    const button = await screen.findByRole('button', { name: 'Open menu' });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const drawer = await screen.findByRole('dialog', { name: 'Crumb & Co' });
    const navs = within(drawer).getAllByRole('navigation');
    expect(navs.map((nav) => nav.getAttribute('aria-label'))).toEqual(['Site']);
    expect(within(drawer).queryByText('On this page')).toBeNull();
    const items = within(navs[0]!).getAllByRole('listitem').map((item) => item.textContent);
    expect(items[0]).toBe('Menu');
    expect(items.at(-1)).toBe('Blog (opens in a new tab)');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  });
});
