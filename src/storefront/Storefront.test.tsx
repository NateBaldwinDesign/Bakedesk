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

beforeEach(() => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true));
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
