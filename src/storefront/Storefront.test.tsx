import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, stubShop } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import type { PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { Storefront } from './Storefront';

const SHOP = `AKfycb${'s'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();

const good = (overrides: Partial<PublicGood>): PublicGood => ({
  goodId: 'g',
  name: 'Good',
  categoryId: '',
  priceType: 'fixed',
  price: 1000,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
  options: [],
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
  ...overrides,
});

const emptyShop = (): StorefrontData => ({
  shop: {
    name: 'Crumb & Co',
    tagline: '',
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
  },
  theme: buildShopTheme(DEFAULT_ACCENT),
  categories: [],
  goods: [],
  faq: [],
  ordering: {
    today: '2026-11-30',
    rules: { paused: false, leadTimeDays: 0, maxOrdersPerDay: null, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [],
    questions: [],
    pickupAddress: '',
    deliveryOn: false,
    termsText: '',
    termsRequired: false,
  },
});

const fullShop = (): StorefrontData => ({
  ...emptyShop(),
  shop: {
    ...emptyShop().shop,
    tagline: 'Small-batch bakes',
    announcement: 'Closed Thanksgiving week',
    aboutText: `Baking since 2019.\n${LONG}`,
    policiesText: 'Orders need 3 days notice.',
    contactEmail: 'hello@crumb.example',
    contactPhone: '(555) 123-4567',
    socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/crumb' }],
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

const show = (data: StorefrontData | ReturnType<typeof fail>, options: Parameters<typeof renderWithProviders>[1] = {}) => {
  stubShop({ 'storefront.get': 'ok' in data ? data : ok(data) });
  return renderWithProviders(
    <MemoryRouter>
      <Storefront shopId={SHOP} fallbackName="BakeDesk" />
    </MemoryRouter>,
    options,
  );
};

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Storefront (P5-T01)', () => {
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255AA'],
  ] as const)('shows every section in order (%s mode, accent %s)', async (colorScheme, accent) => {
    show(fullShop(), { colorScheme, accent });
    expect(await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' })).toBeInTheDocument();
    expect(screen.getByText('Small-batch bakes')).toBeInTheDocument();
    expect(screen.getByText('Closed Thanksgiving week')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Featured',
      'Menu',
      'About',
      'Policies',
      'FAQ',
      'Contact',
    ]);
    const featured = screen.getByRole('region', { name: 'Featured' });
    expect(within(featured).getByText('$18.00 / dozen')).toBeInTheDocument();

    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('heading', { level: 3, name: 'Cookies' })).toBeInTheDocument();
    expect(within(menu).getByText('By the dozen')).toBeInTheDocument();
    expect(within(menu).getByText('Starting at $30.00')).toBeInTheDocument();
    expect(within(menu).getByText('Only 2 left')).toBeInTheDocument();
    expect(within(menu).getByText('Sold out')).toBeInTheDocument();
    expect(within(menu).getByText('Ask the baker')).toBeInTheDocument();
    expect(within(menu).getByText(LONG)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'hello@crumb.example' })).toHaveAttribute('href', 'mailto:hello@crumb.example');
    expect(screen.getByRole('link', { name: '(555) 123-4567' })).toHaveAttribute('href', 'tel:5551234567');
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(screen.getByRole('contentinfo')).getByText('Crumb & Co')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Menu',
      'About',
      'FAQ',
      'Contact',
    ]);
  });

  it('filters the menu by category chip', async () => {
    show(fullShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.click(within(menu).getByRole('radio', { name: 'Pies' }));
    expect(within(menu).queryByRole('heading', { name: 'Cookies' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('heading', { name: 'Pies' })).toBeInTheDocument();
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
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Menu']);
    expect(screen.queryByRole('navigation', { name: 'On this page' })).not.toBeInTheDocument();
  });

  it('says when the baker has paused requests', async () => {
    const data = fullShop();
    data.shop.paused = true;
    show(data);
    expect(await screen.findByText('Not taking requests right now')).toBeInTheDocument();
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
    options: [{ name: 'Size', required: true, choices: [{ label: 'Regular', priceChange: 0 }, { label: 'Large', priceChange: 200 }] }],
  });
  return data;
};

const openGood = async (name: string) => {
  const menu = await screen.findByRole('region', { name: 'Menu' });
  await userEvent.click(within(menu).getByRole('button', { name: new RegExp(name) }));
  return screen.findByRole('dialog', { name });
};

describe('Good sheet and request (P5-T01 part 2)', () => {
  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('adds a good with its options, quantity and note (%s mode)', async (colorScheme, accent) => {
    show(cookieShop(), { colorScheme, accent });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByText('Brown butter and sea salt.')).toBeInTheDocument();
    expect(within(sheet).getByText('Wheat, eggs, milk')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: /Add to request/ }));
    expect(within(sheet).getByText('Please choose one')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Large (+$2.00)' }));
    const qty = within(sheet).getByRole('textbox', { name: 'How many (dozen)' });
    await userEvent.clear(qty);
    await userEvent.type(qty, '2');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Note for the baker (optional)' }), 'Box them');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to request · $40.00' }));

    expect(await screen.findByRole('button', { name: 'Your request · 2 items · about $40.00' })).toBeInTheDocument();
  });

  it('lists the request with an estimated total, and keeps it after a reload', async () => {
    const view = show(cookieShop());
    const sheet = await openGood('Apple Pie');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to request' }));
    view.unmount();

    show(cookieShop());
    await userEvent.click(await screen.findByRole('button', { name: 'Your request · 1 item' }));
    const list = await screen.findByRole('dialog', { name: 'Your request' });
    expect(within(list).getByText('Price set by the baker')).toBeInTheDocument();
    expect(within(list).getByText('Estimated total')).toBeInTheDocument();
    expect(within(list).getByText(/Some items are priced by the baker/)).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Send request' })).toHaveAttribute('href', '/request');

    await userEvent.click(within(list).getByRole('button', { name: 'Remove Apple Pie' }));
    expect(within(list).getByText(/Nothing here yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Your request ·/ })).not.toBeInTheDocument();
  });

  it('shows details but no Add button for a sold-out good or a paused shop', async () => {
    show(cookieShop());
    const sheet = await openGood(LONG);
    expect(within(sheet).getByRole('status')).toHaveTextContent('Sold out');
    expect(within(sheet).queryByRole('button', { name: /Add to request/ })).not.toBeInTheDocument();
  });

  it('turns adding off while the shop is paused', async () => {
    const data = cookieShop();
    data.shop.paused = true;
    show(data);
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Not taking requests right now');
    expect(within(sheet).queryByRole('button', { name: /Add to request/ })).not.toBeInTheDocument();
  });
});
