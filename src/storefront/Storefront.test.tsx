import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import type { PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { Storefront } from './Storefront';
import { GoodPage } from './GoodScreen';
import { CartSheet } from './RequestSheets';
import { writeSessionJson } from '../storage';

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
  tagIds: [],
  ingredients: [],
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
  tags: [],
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
    requestsOn: true,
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
        <Route path="/good/:goodId" element={<GoodPage shopId={SHOP} />} />
      </Routes>
    </MemoryRouter>,
    options,
  );
  return Object.assign(view, { mock });
};

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  window.sessionStorage.clear();
});
afterEach(() => {
  notifications.clean();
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
      'Featured items',
      'Menu',
      'About',
      'Policies',
      'FAQ',
      'Contact',
    ]);
    const featured = screen.getByRole('region', { name: 'Featured items' });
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
      'Featured items',
      'Menu',
      'About',
      'FAQ',
      'Contact',
    ]);
  });

  it('runs the cover photo across the full page width, above the shop name (D-076)', async () => {
    const data = fullShop();
    const { container } = show({ ...data, shop: { ...data.shop, coverUrl: 'https://example.com/cover.jpg', aboutImageUrl: 'https://example.com/about.jpg' } });
    const title = await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' });
    const cover = container.querySelector('img[src="https://example.com/cover.jpg"]');
    expect(cover).not.toBeNull();
    expect(cover?.closest('header')).toBeNull();
    expect(cover?.compareDocumentPosition(title)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(screen.getByRole('region', { name: 'About' })).getByText(/Baking since 2019/)).toBeInTheDocument();
    expect(container.querySelector('img[src="https://example.com/about.jpg"]')?.closest('section')).toBe(screen.getByRole('region', { name: 'About' }));
  });

  it('filters the menu by category chip', async () => {
    show(fullShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.click(within(menu).getByRole('radio', { name: 'Pies' }));
    expect(within(menu).queryByRole('heading', { name: 'Cookies' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('heading', { name: 'Pies' })).toBeInTheDocument();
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
  ] as const)('shows only goods with every picked tag, and clears the filters (BK-08, %s mode)', async (colorScheme, accent) => {
    show(taggedShop(), { colorScheme, accent });
    const menu = await screen.findByRole('region', { name: 'Menu' });
    const tags = within(menu).getByRole('group', { name: 'Only show goods that are' });
    await userEvent.click(within(tags).getByRole('checkbox', { name: 'Gluten free' }));
    expect(within(menu).getByRole('link', { name: /Chocolate Chip/ })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: /Apple Pie/ })).toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: new RegExp(LONG) })).not.toBeInTheDocument();

    await userEvent.click(within(tags).getByRole('checkbox', { name: 'Vegan' }));
    expect(within(menu).queryByRole('link', { name: /Apple Pie/ })).not.toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('radio', { name: 'Pies' }));
    expect(within(menu).getByText('No goods match these filters.')).toBeInTheDocument();

    await userEvent.click(within(menu).getByRole('button', { name: 'Clear filters' }));
    expect(within(menu).getAllByRole('link')).toHaveLength(3);
    expect(within(menu).queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('keeps the filters after looking at a good and going back (BK-08)', async () => {
    show(taggedShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    await userEvent.click(within(menu).getByRole('checkbox', { name: 'Vegan' }));
    await userEvent.click(within(menu).getByRole('link', { name: /Chocolate Chip/ }));
    await userEvent.click(await screen.findByRole('link', { name: '← Back to the menu' }));
    const again = await screen.findByRole('region', { name: 'Menu' });
    expect(within(again).getByRole('checkbox', { name: 'Vegan' })).toBeChecked();
    expect(within(again).queryByRole('link', { name: /Apple Pie/ })).not.toBeInTheDocument();
  });

  it('leaves out the tag filter when no good has a tag', async () => {
    show(fullShop());
    const menu = await screen.findByRole('region', { name: 'Menu' });
    expect(within(menu).queryByRole('group', { name: 'Only show goods that are' })).not.toBeInTheDocument();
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

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('puts the logo, shop name and section links in one sticky header bar (SF-01, %s mode)', async (colorScheme, accent) => {
    const data = fullShop();
    const { container } = show({ ...data, shop: { ...data.shop, logoUrl: 'https://example.com/logo.png' } }, { colorScheme, accent });
    const header = (await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' })).closest('header');
    expect(header).not.toBeNull();
    expect(header?.querySelector('img[src="https://example.com/logo.png"]')).not.toBeNull();
    expect(within(header!).getByRole('navigation', { name: 'On this page' })).toBeInTheDocument();
    expect(within(header!).getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    expect(header?.contains(screen.getByText('Small-batch bakes'))).toBe(false);
    expect(container.querySelectorAll('header')).toHaveLength(1);
  });

  it('jumps to a section from a header link', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    show(fullShop());
    const nav = await screen.findByRole('navigation', { name: 'On this page' });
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
    await userEvent.click(within(drawer).getByRole('button', { name: 'Contact' }));
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('region', { name: 'Contact' }));
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves Featured items out of the links when nothing is featured', async () => {
    const data = fullShop();
    show({ ...data, goods: data.goods.map((g) => ({ ...g, featured: false })) });
    const nav = await screen.findByRole('navigation', { name: 'On this page' });
    expect(within(nav).queryByRole('button', { name: 'Featured items' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Featured items' })).not.toBeInTheDocument();
  });

  it('uses the shop logo as the site icon', async () => {
    document.head.insertAdjacentHTML('beforeend', '<link rel="icon" href="icons/icon-192.png" data-test-icon />');
    const data = fullShop();
    show({ ...data, shop: { ...data.shop, logoUrl: 'https://example.com/logo.png' } });
    await screen.findByRole('heading', { level: 1, name: 'Crumb & Co' });
    expect(document.head.querySelector('[data-test-icon]')).toHaveAttribute('href', 'https://example.com/logo.png');
    document.head.querySelector('[data-test-icon]')?.remove();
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
    options: [{ name: 'Size', required: true, choices: [{ label: 'Regular', priceChange: 0 }, { label: 'Large', priceChange: 200 }] }],
  });
  return data;
};

const openGood = async (name: string) => {
  const menu = await screen.findByRole('region', { name: 'Menu' });
  await userEvent.click(within(menu).getByRole('link', { name: new RegExp(name) }));
  await screen.findByRole('heading', { level: 1, name });
  return document.body;
};

describe('Good page and request (P5-T01 part 2, BK-08)', () => {
  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('adds a good with its options, quantity and note (%s mode)', async (colorScheme, accent) => {
    show(cookieShop(), { colorScheme, accent });
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByText('Brown butter and sea salt.')).toBeInTheDocument();
    expect(within(sheet).getByText('Wheat, eggs, milk')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('button', { name: /Add to order/ }));
    expect(within(sheet).getByText('Please choose one')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Large (+$2.00)' }));
    const qty = within(sheet).getByRole('textbox', { name: 'How many (dozen)' });
    await userEvent.clear(qty);
    await userEvent.type(qty, '2');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Note for the baker (optional)' }), 'Box them');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add to order · $40.00' }));

    const bar = await screen.findByRole('group', { name: 'Your cart' });
    expect(within(bar).getByText('2 items · about $40.00')).toBeInTheDocument();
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

  it('turns adding off while the shop is paused', async () => {
    const data = cookieShop();
    data.shop.paused = true;
    show(data);
    const sheet = await openGood('Chocolate Chip');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Not taking orders right now');
    expect(within(sheet).queryByRole('button', { name: /Add to order/ })).not.toBeInTheDocument();
  });
});

describe('Request bar (BK-09)', () => {
  it.each(['light', 'dark'] as const)('shows each good as one row, with a small photo when it has one (%s mode)', (colorScheme) => {
    const goods = [
      good({ goodId: 'p', name: 'Pecan pie', imageUrl: 'https://lh3.googleusercontent.com/d/pie' }),
      good({ goodId: 'b', name: 'Bread' }),
    ];
    const cart = goods.map((item) => ({ goodId: item.goodId, choices: {}, qty: 1, itemNote: '' }));
    renderWithProviders(
      <MemoryRouter>
        <CartSheet opened cart={cart} goods={goods} paused={false} onClose={() => {}} onChange={() => {}} />
      </MemoryRouter>,
      { colorScheme, accent: '#2255AA' },
    );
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
    await userEvent.click(screen.getByRole('radio', { name: 'Regular' }));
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
    const saved = Array.from({ length: window.sessionStorage.length }, (_, index) => window.sessionStorage.getItem(window.sessionStorage.key(index) ?? ''));
    expect(saved.join()).not.toContain('g1');
  });

  it('shows on the good page too, and offers no Submit while the shop is paused', async () => {
    writeSessionJson(`cart:${SHOP}`, [{ goodId: 'g1', choices: { Size: 'Regular' }, qty: 1, itemNote: '' }]);
    const data = cookieShop();
    data.shop.paused = true;
    show(data, {}, {}, '/good/g1');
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
    show(detailShop(), { colorScheme, accent }, {}, '/good/g1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Chocolate Chip' })).toBeInTheDocument();
    expect(within(screen.getByLabelText('Tags')).getByText('Gluten free')).toBeInTheDocument();
    expect(screen.getByText(/Every Friday/)).toBeInTheDocument();
    expect(screen.getByText('Up to 6 a day')).toBeInTheDocument();
    expect(screen.getByText('Wheat, eggs, milk')).toBeInTheDocument();
    expect(screen.getByText('Flour, Butter, Chocolate')).toBeInTheDocument();
  });

  it('leaves out ingredients and tags the baker did not share', async () => {
    show(cookieShop(), {}, {}, '/good/g1');
    await screen.findByRole('heading', { level: 1, name: 'Chocolate Chip' });
    expect(screen.queryByText(/Ingredients:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tags')).not.toBeInTheDocument();
  });

  it('says so when the good is not on the menu, with a way back', async () => {
    show(cookieShop(), {}, {}, '/good/gone');
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t find that good' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: '← Back to the menu' }));
    expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
  });

  it('opens and leaves cleanly when the browser’s scrollTo returns a Promise', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation((() => Promise.resolve()) as never);
    show(cookieShop(), {}, {}, '/good/g1');
    await screen.findByRole('heading', { level: 1, name: 'Chocolate Chip' });
    await userEvent.click(screen.getByRole('link', { name: '← Back to the menu' }));
    expect(await screen.findByRole('region', { name: 'Menu' })).toBeInTheDocument();
    scrollTo.mockRestore();
  });

  it('offers to try again when the good page cannot load', async () => {
    show(fail('SERVER', 'Boom'), {}, {}, '/good/g1');
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t load this good' }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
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
    pickupDate: '2026-12-07', goods: [good({ goodId: 'p1', name: 'Pecan pie', price: 2600 })], photoUrl: '', featured: [], ...changes,
  });

  it.each(['light', 'dark'] as const)('orders from an open drop in its own order, apart from the request (%s mode)', async (colorScheme) => {
    show({ ...cookieShop(), drops: [drop({})] }, { colorScheme, accent: '#2255AA' });
    const hero = await screen.findByRole('region', { name: 'Holiday pies' });
    expect(within(hero).getByText('Order by Saturday, December 5 · Pickup Monday, December 7')).toBeInTheDocument();
    expect(within(hero).getByText('Pies for the holidays!')).toBeInTheDocument();
    const menu = screen.getByRole('region', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: /Pecan pie/ })).toHaveAttribute('href', '/good/p1?drop=d1');
    await userEvent.click(within(menu).getByRole('link', { name: /Pecan pie/ }));
    await screen.findByRole('heading', { level: 1, name: 'Pecan pie' });
    expect(screen.getByText('Pickup Monday, December 7. Order by Saturday, December 5.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add to order · $26.00' }));

    const bar = await screen.findByRole('group', { name: 'Your Holiday pies order' });
    expect(within(bar).getByText('1 item · $26.00')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Your cart' })).not.toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'View order' }));
    const list = await screen.findByRole('dialog', { name: 'Your Holiday pies order' });
    expect(within(list).getByText(/You pay when you place the order/)).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/request?drop=d1');
  });

  it('stacks the drop order’s bar above the request’s, each with its own actions (BK-09)', async () => {
    writeSessionJson(`cart:${SHOP}`, [{ goodId: 'g1', choices: { Size: 'Regular' }, qty: 1, itemNote: '' }]);
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'p1', choices: {}, qty: 2, itemNote: '' }]);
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

  it('shows an upcoming drop as a teaser above the usual menu, without letting its goods be ordered', async () => {
    show({ ...cookieShop(), drops: [drop({ state: 'upcoming', opensOn: '2026-12-02' })] });
    const hero = await screen.findByRole('region', { name: 'Holiday pies' });
    expect(within(hero).getByText('Coming soon')).toBeInTheDocument();
    expect(within(hero).getByText('Orders open Wednesday, December 2 · Pickup Monday, December 7')).toBeInTheDocument();
    expect(within(hero).getByRole('button', { name: 'See what’s coming' })).toBeInTheDocument();
    const preview = screen.getByRole('region', { name: 'Coming in this drop' });
    expect(within(preview).getByText('Pecan pie')).toBeInTheDocument();
    expect(within(preview).queryByRole('link')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Menu' })).getByRole('link', { name: /Apple Pie/ })).toBeInTheDocument();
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
    expect(within(hero).getByRole('button', { name: 'Shop the drop' })).toBeInTheDocument();
    expect(document.querySelector('img[src="https://example.com/cover.jpg"]')).toBeNull();
    const featured = screen.getByRole('region', { name: 'Featured items' });
    expect(within(featured).getByRole('link', { name: /Pumpkin pie/ })).toHaveAttribute('href', '/good/p2?drop=d1');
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
