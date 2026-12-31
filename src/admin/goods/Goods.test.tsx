import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { createMemoryRouter, MemoryRouter, Outlet, Route, RouterProvider, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { addGoods, closeGoodsPicker, offeredGoods, openGoodsPicker } from '../../../tests/goodsPicker';
import { fail, ok, SESSION_TOKEN, sentRequests, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { DropsListData } from '../../logic/dropContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { BulkEditScreen } from './BulkEditScreen';
import { GoodEditorScreen } from './GoodEditorScreen';
import { GoodsScreen } from './GoodsScreen';
import { PhotoCheckScreen } from './PhotoCheckScreen';

vi.mock('../../components/photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../components/photo')>()),
  shrinkPhoto: vi.fn(async () => '/9j/AAAA'),
}));


const SHOP = `AKfycb${'g'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1',
  name: 'Sourdough',
  categoryId: 'bread',
  status: 'Active',
  sellable: true,
  priceType: 'fixed',
  price: 1250,
  unitLabel: 'loaf',
  piecesPerUnit: null,
  minQty: null,
  maxQty: null,
  qtyStep: null,
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  stock: null,
  description: '',
  allergens: 'Wheat',
  internalNotes: '',
  instantInvoice: false,
  allowInspirationPhotos: false,
  featured: false,
  sort: 1,
  imageUrl: '',
  imageFileId: '',
  recipeDocId: '',
  recipeUrl: '',
  yieldQty: null,
  yieldUnit: '',
  tagIds: [],
  showIngredients: false,
  ...changes,
});

const data = (goods: GoodRecord[], ingredients: GoodsData['ingredients'] = []): GoodsData => ({ photoGallery: true, goods, ingredients, boxContents: [], categories: [{ categoryId: 'bread', name: 'Breads' }], tags: [] });
const twoGoods = data([
  good(),
  good({ goodId: 'g2', name: 'Vanilla frosting with a very long name that has to wrap on a phone', categoryId: '', sellable: false, status: 'Hidden', priceType: 'none', price: null }),
]);

const shopSettings = (values: Record<string, string>): SettingsData => ({
  settings: values,
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

function renderAt(path: string, options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/goods" element={<GoodsScreen />} />
          <Route path="/admin/goods/photo-check" element={<PhotoCheckScreen />} />
          <Route path="/admin/goods/bulk" element={<BulkEditScreen />} />
          <Route path="/admin/goods/new" element={<GoodEditorScreen />} />
          <Route path="/admin/good" element={<GoodEditorScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );
}

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));

/** Like a phone with no signal: the browser says it's offline and every request fails. */
function goOffline() {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
}
afterEach(() => {
  saveQueue.clear(SHOP);
  notifications.clean();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.dispatchEvent(new Event('online'));
});

describe('GoodsScreen', () => {
  it.each(['light', 'dark'] as const)('edits a good’s options in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'goods.list': ok(data([good({ options: ['Round'] })])),
      'goods.save': ok({ ...data([good({ options: ['Round', 'Square'] })]), goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1&tab=sale', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    const options = screen.getByRole('textbox', { name: 'Options' });
    expect(options).toHaveValue('Round');
    await user.type(options, '{Enter}Square');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
      good: { options: ['Round', 'Square'] },
    }));
  });

  it('marks a good to hand over in person (DELIVERY-01)', async () => {
    const shop = stubShop({ 'goods.list': ok(data([good()])), 'goods.save': ok({ ...data([good({ handToCustomer: true })]), goodId: 'g1' }) });
    renderAt('/admin/good?id=g1');
    const toggle = await screen.findByRole('switch', { name: /^Hand to customer in person/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({ good: { handToCustomer: true } }));
  });

  it.each(['light', 'dark'] as const)('shows or hides Featured items and Menu on the storefront from the Goods list in %s mode (VIS-01)', async (colorScheme) => {
    const shop = stubShop({
      'goods.list': ok(twoGoods),
      'settings.get': ok(shopSettings({ section_menu_on: 'FALSE' })),
      'settings.save': ok(shopSettings({})),
    });
    renderAt('/admin/goods', { colorScheme, accent: '#2255aa' });
    const menu = await screen.findByRole('switch', { name: 'Show Menu on storefront' });
    expect(menu).not.toBeChecked();
    const featured = screen.getByRole('switch', { name: 'Show Featured items on storefront' });
    expect(featured).toBeChecked();
    await userEvent.click(featured);
    expect(featured).not.toBeChecked();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'settings.save')?.payload).toEqual({ values: { section_featured_on: 'FALSE' } }),
    );
  });

  it.each(['light', 'dark'] as const)('lists goods with price, status in words and filters (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/goods', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    const sourdough = await screen.findByRole('link', { name: 'Sourdough' });
    expect(sourdough).toHaveAttribute('href', '/admin/good?id=g1');
    expect(within(sourdough).getByText('$12.50 per loaf')).toBeInTheDocument();
    expect(within(sourdough).getByText('Breads')).toBeInTheDocument();
    expect(sourdough.querySelector('[data-stand-in="bread"]')).toBeInTheDocument();
    const frosting = screen.getByRole('link', { name: /Vanilla frosting/ });
    expect(within(frosting).getByText('Hidden')).toBeInTheDocument();
    expect(within(frosting).getByText('Not for sale')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Only goods for sale' }));
    expect(screen.queryByText(/Vanilla frosting/)).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search goods' }), 'rye');
    expect(screen.getByText('No goods match these filters.')).toBeInTheDocument();
  });

  it('features a good with the star at once and sends it in the background (D-134)', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'goods.setFeatured': ok(data([good({ featured: true }), twoGoods.goods[1] as GoodRecord])) });
    renderAt('/admin/goods');
    const user = userEvent.setup();
    const star = await screen.findByRole('button', { name: 'Feature Sourdough' });
    expect(star).toHaveAttribute('aria-pressed', 'false');
    await user.click(star);
    expect(screen.getByRole('button', { name: 'Feature Sourdough', pressed: true })).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Sourdough' })).getByText('Featured')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'goods.setFeatured')?.payload).toEqual({ goodId: 'g1', featured: true }),
    );
  });

  it('features a good while offline and holds the change to send later', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/goods');
    const star = await screen.findByRole('button', { name: 'Feature Sourdough' });
    goOffline();
    await userEvent.click(star);
    expect(screen.getByRole('button', { name: 'Feature Sourdough', pressed: true })).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'goods.setFeatured', items: ['goods:g1'] }]);
    expect(sentRequests(shop).some((request) => request.action === 'goods.setFeatured')).toBe(false);
  });

  it('reorders the storefront goods with Move up and Move down', async () => {
    const three = data([good(), twoGoods.goods[1] as GoodRecord, good({ goodId: 'g3', name: 'Rye', sort: 3 })]);
    const shop = stubShop({ 'goods.list': ok(three), 'goods.reorder': ok(three) });
    renderAt('/admin/goods');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reorder' }));
    const list = screen.getByRole('list', { name: 'Storefront order' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringContaining('Sourdough'), expect.stringContaining('Rye')]);
    expect(screen.getByRole('button', { name: 'Move Sourdough up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move Rye up' }));
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Rye');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Storefront order saved')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Storefront order' })).not.toBeInTheDocument();
    // Rye now comes first on the Goods screen too, before the Sheet answers.
    expect(screen.getAllByRole('link', { name: /Sourdough|Rye/ }).map((link) => link.getAttribute('aria-label'))).toEqual(['Rye', 'Sourdough']);
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'goods.reorder')?.payload).toEqual({ goodIds: ['g3', 'g1'] }),
    );
    // The script can renumber every good, so the change names them all.
    expect(saveQueue.status(SHOP).failed).toEqual([]);
  });

  it('invites the baker to add the first good', async () => {
    stubShop({ 'goods.list': ok(data([])) });
    renderAt('/admin/goods');
    expect(await screen.findByText(/No goods yet/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add a good' })[0]).toHaveAttribute('href', '/admin/goods/new');
  });

  it('offers Try again when the goods can’t load', async () => {
    stubShop({ 'goods.list': fail('SERVER', 'The Goods tab is missing.') });
    renderAt('/admin/goods');
    expect(await screen.findByText('The Goods tab is missing.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('GoodEditorScreen', () => {
  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    ['dark', true],
  ] as const)('lets the baker change customer notes in %s mode (currently %s)', async (colorScheme, enabled) => {
    const updated = data([good({ allowCustomerNotes: !enabled })]);
    const shop = stubShop({
      'goods.list': ok(data([good(enabled ? { allowCustomerNotes: true } : {})])),
      'goods.save': ok({ ...updated, goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1', { colorScheme, accent: '#2255aa' });
    const toggle = await screen.findByRole('switch', { name: /^Allow customer notes/ });
    expect(toggle).toHaveProperty('checked', enabled);
    await userEvent.click(toggle);
    expect(toggle).toHaveProperty('checked', !enabled);
    await userEvent.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload)
      .toMatchObject({ good: { goodId: 'g1', allowCustomerNotes: !enabled } }));
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toHaveLength(0));
    expect(await screen.findByRole('link', { name: 'Sourdough' })).toBeInTheDocument();
  });

  it('adds a good, showing a missing name above the tabs', async () => {
    // The admin makes the new good's ID itself (D-215).
    let newId = '';
    const shop = stubShop({
      'goods.list': () => ok(data(newId ? [good({ goodId: newId, name: 'Cookies' })] : [])),
      'goods.save': () => {
        newId ||= (sentRequests(shop).at(-1)?.payload as { good: { goodId: string } }).good.goodId;
        return ok({ ...data([good({ goodId: newId, name: 'Cookies' })]), goodId: newId });
      },
    });
    renderAt('/admin/goods/new', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'New good' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Goods' })).toHaveAttribute('href', '/admin/goods');
    await user.click(screen.getByRole('tab', { name: 'Sale settings' }));
    expect(screen.getByRole('switch', { name: /^Allow customer notes/ })).not.toBeChecked();
    await user.type(screen.getByRole('textbox', { name: /^Price/ }), '18');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Offer it on' }), 'Certain days of the week');
    await user.click(screen.getByRole('checkbox', { name: 'Fri' }));
    await user.click(screen.getByRole('switch', { name: /Featured/ }));

    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(screen.getByRole('tab', { name: 'Sale settings' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Add a name.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'goods.save')).toBe(false);

    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Cookies');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    // It stays open as the saved good, so a photo can be added and the next save changes it.
    expect(await screen.findByRole('heading', { name: 'Edit Cookies' }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('Add photo')).toBeInTheDocument();
    expect(await screen.findByText('Cookies saved')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Name/ }), ' and cream');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() =>
      expect(sentRequests(shop).filter((request) => request.action === 'goods.save').at(-1)?.payload).toMatchObject({
        good: { goodId: newId, name: 'Cookies and cream' },
      }),
    );
    expect(newId).toMatch(/^good_[a-z0-9]{10}$/);
    expect(sentRequests(shop).filter((request) => request.action === 'goods.save')).toHaveLength(2);
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toEqual({
      good: expect.objectContaining({
        goodId: newId,
        isNew: true,
        name: 'Cookies',
        price: 1800,
        availableWeekdays: [5],
        featured: true,
      }),
    });
  });

  it('edits a good at once, and lists the shop’s refusal with the changes that didn’t save (D-134)', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'goods.save': fail('BAD_REQUEST', 'Another good is already called Rye.') });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Edit Sourdough' })).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'Rye');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(await screen.findByRole('heading', { name: 'Goods' })).toBeInTheDocument();
    expect(screen.getByText('Rye saved')).toBeInTheDocument();
    await waitFor(() => expect(saveQueue.status(SHOP).failed).toMatchObject([{ label: 'Save Rye', message: 'Another good is already called Rye.' }]));
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
      good: { goodId: 'g1', name: 'Rye', categoryId: 'bread', allergens: 'Wheat', price: 1250 },
    });
  });

  it('goes back to Goods after saving a change, without asking to leave', async () => {
    stubShop({ 'goods.list': ok(twoGoods), 'goods.save': ok({ ...twoGoods, goodId: 'g1' }) });
    const router = createMemoryRouter(
      [
        {
          element: <Outlet context={{ shopId: SHOP }} />,
          children: [
            { path: '/admin/goods', element: <GoodsScreen /> },
            { path: '/admin/good', element: <GoodEditorScreen /> },
          ],
        },
      ],
      { initialEntries: ['/admin/good?id=g1'] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), ' loaf');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(await screen.findByRole('link', { name: 'Add a good' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /^Name/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
  });

  it('saves changes to a good while offline and holds them to send later', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    const name = await screen.findByRole('textbox', { name: /^Name/ });
    goOffline();
    await user.type(name, ' loaf');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(await screen.findByRole('link', { name: 'Sourdough loaf' })).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'goods.save', items: ['goods:g1'] }]);
    expect(sentRequests(shop).some((request) => request.action === 'goods.save')).toBe(false);
  });

  it('clears a category that’s no longer in the Sheet, so the good can still be saved', async () => {
    const shop = stubShop({ 'goods.list': ok(data([good({ categoryId: 'cat-old' })])), 'goods.save': ok({ ...data([good()]), goodId: 'g1' }) });
    renderAt('/admin/good?id=g1');
    expect(await screen.findByText(/category in your Sheet wasn’t found/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({ good: { categoryId: '' } }),
    );
  });

  it('adds a new category and tag from the editor, keeps hidden tags, and saves Show ingredients (BK-07)', async () => {
    const start = { ...data([good({ tagIds: ['tag_gf', 'tag_off'] })]), tags: [{ tagId: 'tag_gf', name: 'Gluten free' }] };
    const shop = stubShop({
      'goods.list': ok(start),
      'categories.save': ok({
        categories: [
          { categoryId: 'bread', name: 'Breads', description: '', sort: 1, active: true },
          { categoryId: 'cat_pie', name: 'Pies', description: '', sort: 2, active: true },
        ],
      }),
      'tags.save': ok({
        tags: [
          { tagId: 'tag_gf', name: 'Gluten free', sort: 1, active: true },
          { tagId: 'tag_vg', name: 'Vegan', sort: 2, active: true },
        ],
      }),
      'goods.save': ok({ ...start, goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    const category = await screen.findByRole('combobox', { name: 'Category' });
    expect(screen.getByRole('checkbox', { name: 'Gluten free' })).toBeChecked();

    await user.selectOptions(category, 'Add new category…');
    let sheet = await screen.findByRole('dialog', { name: 'Add a category' });
    await user.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'Pies');
    await user.click(within(sheet).getByRole('button', { name: 'Save category' }));
    await waitFor(() => expect(category).toHaveValue('cat_pie'));

    await user.click(screen.getByRole('button', { name: 'Add new tag…' }));
    sheet = await screen.findByRole('dialog', { name: 'Add a tag' });
    await user.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'Vegan');
    await user.click(within(sheet).getByRole('button', { name: 'Save tag' }));
    expect(await screen.findByRole('checkbox', { name: 'Vegan' })).toBeChecked();

    expect(screen.queryByRole('textbox', { name: 'Your notes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Overview' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Recipe' }));
    expect(screen.getByRole('textbox', { name: 'Allergens' })).toHaveValue('Wheat');
    await user.click(screen.getByRole('switch', { name: /Show ingredients on the storefront/ }));
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
        good: { categoryId: 'cat_pie', tagIds: ['tag_gf', 'tag_off', 'tag_vg'], showIngredients: true },
      }),
    );
    expect(sentRequests(shop).find((request) => request.action === 'categories.save')?.payload).toEqual({
      category: { name: 'Pies', description: '', active: true },
    });
  });

  it('adds dates by range and removes single days (BK-05)', async () => {
    const shop = stubShop({
      'goods.list': ok(data([good({ availableDates: ['2026-12-24'] })])),
      'goods.save': ok({ ...data([good()]), goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    expect(screen.getByRole('combobox', { name: 'Offer it on' })).toHaveValue('dates');

    await user.click(await screen.findByRole('button', { name: 'Monday, December 28, 2026' }));
    await user.click(screen.getByRole('button', { name: 'Wednesday, December 30, 2026' }));
    expect(screen.getByText('4 dates chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thursday, December 24, 2026' }));
    expect(screen.getByText('3 dates chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save good' }));

    await screen.findByText('Sourdough saved', {}, { timeout: 4000 });
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
      good: { availableDates: ['2026-12-28', '2026-12-29', '2026-12-30'], availableWeekdays: [] },
    });
  });

  it('clears both lists when the good is offered every open day (BK-05)', async () => {
    const shop = stubShop({
      'goods.list': ok(data([good({ availableWeekdays: [5, 6] })])),
      'goods.save': ok({ ...data([good()]), goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    expect(screen.getByRole('checkbox', { name: 'Fri' })).toBeChecked();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Offer it on' }), 'Every open day');
    expect(screen.queryByRole('checkbox', { name: 'Fri' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save good' }));

    await screen.findByText('Sourdough saved', {}, { timeout: 4000 });
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
      good: { availableDates: [], availableWeekdays: [] },
    });
  });

  it('asks for a day of the week before saving (BK-05)', async () => {
    const shop = stubShop({ 'goods.list': ok(data([good()])) });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Offer it on' }), 'Certain days of the week');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(screen.getByText('Pick at least one day of the week.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'goods.save')).toBe(false);
  });

  it('clears every chosen date at once', async () => {
    stubShop({ 'goods.list': ok(data([good({ availableDates: ['2026-12-24', '2026-12-25'] })])) });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    expect(screen.getByText('2 dates chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all dates' }));
    expect(screen.getByText('No dates yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all dates' })).not.toBeInTheDocument();
  });

  it('says when the good isn’t in the Sheet', async () => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/good?id=gone');
    expect(await screen.findByText('Good not found')).toBeInTheDocument();
  });

  it('offers Delete only once a good is archived (GOODS-DELETE-01)', async () => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/good?id=g1');
    expect(await screen.findByText('To delete this good, set its Status to Archived and save first.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete good' })).not.toBeInTheDocument();
  });

  it('deletes an archived good after asking, then goes back to Goods (GOODS-DELETE-01)', async () => {
    const archived = data([good({ status: 'Archived' })]);
    const mock = stubShop({ 'goods.list': ok(archived), 'goods.delete': ok(data([])) });
    const router = createMemoryRouter(
      [
        {
          element: <Outlet context={{ shopId: SHOP }} />,
          children: [
            { path: '/admin/goods', element: <GoodsScreen /> },
            { path: '/admin/good', element: <GoodEditorScreen /> },
          ],
        },
      ],
      { initialEntries: ['/admin/good?id=g1'] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete good' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Drive trash/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete good' }));
    expect(await screen.findByRole('link', { name: 'Add a good' })).toBeInTheDocument();
    expect(sentRequests(mock).find((request) => request.action === 'goods.delete')?.payload).toEqual({ goodId: 'g1' });
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
  });

  it('shows why the shop refused to delete a good (GOODS-DELETE-01)', async () => {
    stubShop({
      'goods.list': ok(data([good({ status: 'Archived' })])),
      'goods.delete': fail('BAD_REQUEST', 'Sourdough is in Holiday box. Take it out of the box first.'),
    });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete good' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete good' }));
    expect(await screen.findByText('Couldn’t delete the good')).toBeInTheDocument();
    expect(screen.getByText(/Take it out of the box first/)).toBeInTheDocument();
  });
});

const line = (lineNo: number, ingredient: string, qty: number | null, unit: string, note = '') => ({ goodId: 'g1', lineNo, ingredient, qty, unit, note });
const DOC_ID = 'd'.repeat(44);
const withRecipe = data([good({ yieldQty: 2, yieldUnit: 'loaves', prepMinutes: 30, bakeMinutes: 75 })], [line(1, 'Flour', 500, 'g'), line(2, 'Water', 375, 'g', 'Lukewarm'), line(1, 'Other', 1, 'g')]);

describe('RecipeTab', () => {
  it('asks to save a new good before adding a recipe', async () => {
    stubShop({ 'goods.list': ok(data([])) });
    renderAt('/admin/goods/new?tab=recipe');
    expect(await screen.findByText('Save the good first, then you can add a recipe.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save good' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('scales the ingredients by batch (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok({ ...withRecipe, ingredients: withRecipe.ingredients.map((item, index) => (index === 2 ? { ...item, goodId: 'g2' } : item)) }) });
    renderAt('/admin/good?id=g1&tab=recipe', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    const table = await screen.findByRole('table', { name: 'Ingredients' });
    expect(within(table).getByText('500 g')).toBeInTheDocument();
    expect(within(table).getByText('Lukewarm')).toBeInTheDocument();
    expect(within(table).queryByText('Other')).not.toBeInTheDocument();
    expect(screen.getByText('Makes 2 loaves')).toBeInTheDocument();
    expect(screen.getByText('Prep 30 min · Bake 1 hr 15 min')).toBeInTheDocument();

    await user.click(screen.getByText('×½'));
    expect(within(table).getByText('250 g')).toBeInTheDocument();
    expect(within(table).getByText('187.5 g')).toBeInTheDocument();
    expect(screen.getByText('Makes 1 loaves')).toBeInTheDocument();
  });

  it('edits and saves the ingredients, then shows the allergens the shop found (ALLERGEN-01)', async () => {
    const saved = { ...withRecipe, goods: withRecipe.goods.map((item) => ({ ...item, allergens: 'Wheat, Eggs' })), goodId: 'g1' };
    const shop = stubShop({ 'goods.list': ok(data([good()])), 'goods.saveIngredients': ok(saved) });
    renderAt('/admin/good?id=g1&tab=recipe');
    const user = userEvent.setup();

    expect(await screen.findByRole('button', { name: 'Save good' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Add ingredients' }));
    expect(screen.getByRole('button', { name: 'Save good' })).toBeDisabled();
    expect(screen.getByText('Save or cancel your ingredients first, then you can save the good.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'One batch makes' }), '2');
    await user.type(screen.getByRole('textbox', { name: 'Yield unit' }), 'loaves');
    await user.type(screen.getByRole('textbox', { name: 'Bake time' }), '45');
    await user.type(screen.getByRole('combobox', { name: 'Ingredient' }), 'Flour');
    await user.type(screen.getByRole('textbox', { name: 'Amount' }), '500');
    await user.type(screen.getByRole('textbox', { name: 'Unit' }), 'g');
    await user.click(screen.getByRole('button', { name: 'Add ingredient' }));
    expect(screen.getAllByRole('combobox', { name: 'Ingredient' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove ingredient 2' }));
    await user.click(screen.getByRole('button', { name: 'Save ingredients' }));

    expect(await screen.findByText('Ingredients saved', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Ingredients' })).toBeInTheDocument();
    expect(screen.queryByText('Save or cancel your ingredients first, then you can save the good.')).not.toBeInTheDocument();
    const allergens = screen.getByRole('textbox', { name: 'Allergens' });
    expect(allergens).toHaveValue('Wheat, Eggs');
    expect(allergens).not.toHaveAttribute('placeholder');
    expect(screen.getByRole('button', { name: 'Save good' })).toBeDisabled();
    expect(sentRequests(shop).find((request) => request.action === 'goods.saveIngredients')?.payload).toEqual({
      goodId: 'g1',
      yieldQty: 2,
      yieldUnit: 'loaves',
      prepMinutes: null,
      bakeMinutes: 45,
      ingredients: [{ ingredient: 'Flour', qty: 500, unit: 'g', note: '' }],
    });
  });

  it('suggests ingredient names after 3 letters, and still saves a new name (INGREDIENTS-01)', async () => {
    const used = [{ goodId: 'g2', ingredient: 'Bread flour', qty: 1, unit: 'kg', note: '', lineNo: 1 }];
    const shop = stubShop({ 'goods.list': ok(data([good(), good({ goodId: 'g2', name: 'Bagels' })], used)), 'goods.saveIngredients': ok({ ...data([good()], used), goodId: 'g1' }) });
    renderAt('/admin/good?id=g1&tab=recipe', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add ingredients' }));
    const name = screen.getByRole('combobox', { name: 'Ingredient' });
    await user.type(name, 'fl');
    expect(screen.queryByRole('option', { name: 'Bread flour', hidden: true })).not.toBeInTheDocument();
    await user.type(name, 'o');
    await user.click(await screen.findByRole('option', { name: 'Bread flour', hidden: true }));
    expect(name).toHaveValue('Bread flour');

    await user.clear(name);
    await user.type(name, 'Ube jam');
    await user.click(screen.getByRole('button', { name: 'Save ingredients' }));
    await screen.findByText('Ingredients saved', {}, { timeout: 4000 });
    const payload = sentRequests(shop).find((request) => request.action === 'goods.saveIngredients')?.payload as { ingredients: { ingredient: string }[] };
    expect(payload.ingredients[0]?.ingredient).toBe('Ube jam');
  });

  it('makes the Google Doc, then previews it with the HTML cleaned', async () => {
    const made = data([good({ recipeDocId: DOC_ID, recipeUrl: `https://docs.google.com/document/d/${DOC_ID}/edit`, recipeMethod: 'Mix well.' })]);
    const shop = stubShop({
      'goods.list': ok(data([good()])),
      'goods.createRecipeDoc': ok({ ...made, goodId: 'g1' }),
      'goods.recipePreview': ok({ html: '<h1 style="color:red">Sourdough</h1><script>alert(1)</script><p>Mix well.</p>' }),
    });
    const { container } = renderAt('/admin/good?id=g1&tab=recipe', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Make Google Doc' }));
    const open = await screen.findByRole('link', { name: 'Open in Google Docs' }, { timeout: 4000 });
    expect(open).toHaveAttribute('href', `https://docs.google.com/document/d/${DOC_ID}/edit`);
    expect(open).toHaveAttribute('target', '_blank');
    expect(sentRequests(shop).find((request) => request.action === 'goods.createRecipeDoc')?.payload).toEqual({ goodId: 'g1' });

    await user.click(screen.getByRole('button', { name: 'Show preview' }));
    const preview = await screen.findByRole('article', { name: 'Recipe preview' }, { timeout: 4000 });
    expect(await within(preview).findByText('Mix well.')).toBeInTheDocument();
    expect(container.ownerDocument.querySelector('article script')).toBeNull();
    expect(within(preview).getByText('Sourdough')).not.toHaveAttribute('style');
  });

  it.each(['light', 'dark'] as const)('edits and saves the method and notes, showing steps under their headings (%s, FB-11)', async (colorScheme) => {
    const saved = good({ recipeMethod: '## Dough\nMix the flour.\nRest 1 hour.', recipeNotes: 'Freezes well' });
    const shop = stubShop({ 'goods.list': ok(data([good()])), 'goods.saveRecipeText': ok({ ...data([saved]), goodId: 'g1' }) });
    renderAt('/admin/good?id=g1&tab=recipe', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByText('No method or notes yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit method and notes' }));
    await user.type(screen.getByRole('textbox', { name: 'Method' }), '## Dough{enter}Mix the flour.{enter}Rest 1 hour.');
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'Freezes well');
    await user.click(screen.getByRole('button', { name: 'Save method and notes' }));

    await screen.findByText('Method and notes saved', {}, { timeout: 4000 });
    expect(sentRequests(shop).find((request) => request.action === 'goods.saveRecipeText')?.payload).toEqual({
      goodId: 'g1', method: '## Dough\nMix the flour.\nRest 1 hour.', notes: 'Freezes well',
    });
    expect(screen.getByRole('heading', { name: 'Dough' })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Dough' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Mix the flour.', 'Rest 1 hour.']);
    expect(within(screen.getByRole('list', { name: 'Notes' })).getByText('Freezes well')).toBeInTheDocument();
  });

  it('keeps the steps in an older Doc safe until the one-time copy step has run (FB-11)', async () => {
    stubShop({ 'goods.list': ok(data([good({ recipeDocId: DOC_ID, recipeUrl: `https://docs.google.com/document/d/${DOC_ID}/edit` })])) });
    renderAt('/admin/good?id=g1&tab=recipe');

    expect(await screen.findByText('The steps are still in the old Google Doc')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit method and notes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Print recipe' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Update Google Doc' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Copy from Google Doc' })).not.toBeInTheDocument();
  });

  it('prints by updating the Doc, then offers its PDF (FB-11)', async () => {
    const withDoc = good({ recipeDocId: DOC_ID, recipeUrl: `https://docs.google.com/document/d/${DOC_ID}/edit`, recipeMethod: 'Mix' });
    const shop = stubShop({ 'goods.list': ok(data([withDoc])), 'goods.createRecipeDoc': ok({ ...data([withDoc]), goodId: 'g1' }) });
    renderAt('/admin/good?id=g1&tab=recipe', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Print recipe' }));
    const pdf = await screen.findByRole('link', { name: 'Open the PDF' }, { timeout: 4000 });
    expect(pdf).toHaveAttribute('href', `https://docs.google.com/document/d/${DOC_ID}/export?format=pdf`);
    expect(pdf).toHaveAttribute('target', '_blank');
    expect(sentRequests(shop).filter((request) => request.action === 'goods.createRecipeDoc')).toHaveLength(1);
  });

  it('offers Try again when the preview can’t load', async () => {
    stubShop({
      'goods.list': ok(data([good({ recipeDocId: DOC_ID, recipeUrl: `https://docs.google.com/document/d/${DOC_ID}/edit` })])),
      'goods.recipePreview': fail('BAD_REQUEST', 'This recipe is too long to preview. Open it in Google Docs.'),
    });
    renderAt('/admin/good?id=g1&tab=recipe');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Show preview' }));
    expect(await screen.findByText('This recipe is too long to preview. Open it in Google Docs.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

const FILE_ID = 'f'.repeat(33);
const photo = () => new File(['x'], 'cake.jpg', { type: 'image/jpeg' });

describe('GoodPhoto', () => {
  it('asks to save a new good before adding a photo', async () => {
    stubShop({ 'goods.list': ok(data([])) });
    renderAt('/admin/goods/new');
    expect(await screen.findByText('Save the good first, then you can add a photo.')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('shows a new photo at once and keeps it on the phone until it uploads (%s, D-215)', async (colorScheme) => {
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'goods.addImage': ok({ ...twoGoods, goodId: 'g1' }) });
    const { container } = renderAt('/admin/good?id=g1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    expect(await screen.findByText('No photo yet.')).toBeInTheDocument();
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, photo());
    expect(await screen.findByRole('img', { name: 'New photo 1 of Sourdough' })).toBeInTheDocument();
    expect(screen.getByText('Waiting to upload when you’re back online')).toBeInTheDocument();
    expect(screen.getByText('1 of 6 photos')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'goods.addImage', payload: { goodId: 'g1', photoKey: expect.any(String) }, items: ['goods:g1'] }]);
    expect(sentRequests(shop).some((request) => request.action === 'goods.addImage')).toBe(false);

    online.mockReturnValue(true);
    saveQueue.resume(SHOP);
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'goods.addImage')?.payload).toEqual({ goodId: 'g1', image: '/9j/AAAA' }));
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toEqual([]));
  });

  it('waits for a just-uploaded photo instead of showing a broken image', async () => {
    const withPhoto = data([good({ imageUrl: `https://drive.google.com/thumbnail?id=${FILE_ID}&sz=w1000`, imageFileId: FILE_ID })]);
    stubShop({ 'goods.list': ok(withPhoto) });
    renderAt('/admin/good?id=g1');

    fireEvent.error(await screen.findByRole('img', { name: 'Photo of Sourdough' }));
    expect(await screen.findByText('Getting your photo ready…')).toBeInTheDocument();
  });

  it('lists a photo the shop refuses with the changes that didn’t save', async () => {
    stubShop({ 'goods.list': ok(twoGoods), 'goods.addImage': fail('BAD_REQUEST', 'That photo is too big. Try a smaller one.') });
    const { container } = renderAt('/admin/good?id=g1');
    const user = userEvent.setup();

    await screen.findByText('No photo yet.');
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, photo());
    await waitFor(() => expect(saveQueue.status(SHOP).failed).toMatchObject([
      { action: 'goods.addImage', label: 'Add a photo to Sourdough', message: 'That photo is too big. Try a smaller one.' },
    ]));
  });
});

describe('admin photo galleries', () => {
  const images = [1, 2, 3].map((number) => ({ fileId: `${'p'.repeat(23)}${number}`, url: `https://example.com/${number}.jpg` }));
  const withImages = (photos = images) => data([good({ images: photos, imageUrl: photos[0]?.url ?? '', imageFileId: photos[0]?.fileId ?? '' })]);

  it('reorders and removes photos while preserving unfinished text edits', async () => {
    const reordered = [images[1]!, images[0]!, images[2]!];
    const shop = stubShop({
      'goods.list': ok(withImages()),
      'goods.reorderImages': ok({ ...withImages(reordered), goodId: 'g1' }),
      'goods.removeImage': ok({ ...withImages(reordered.slice(1)), goodId: 'g1' }),
    });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    const name = await screen.findByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'Unsaved name');
    await user.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'goods.reorderImages')?.payload).toEqual({
      goodId: 'g1', expected: images.map((image) => image.url), urls: reordered.map((image) => image.url),
    }));
    expect(name).toHaveValue('Unsaved name');
    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this photo?' });
    expect(within(dialog).getByText(/stays in Drive/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remove photo' }));
    expect(await screen.findByText('2 of 6 photos')).toBeInTheDocument();
    expect(name).toHaveValue('Unsaved name');
    expect(sentRequests(shop).some((request) => request.action === 'goods.save')).toBe(false);
  });

  it('caps the list, disables offline writes and keeps photos after a refused change', async () => {
    const six = Array.from({ length: 6 }, (_, index) => ({ fileId: '', url: `https://example.com/${index}.jpg` }));
    stubShop({ 'goods.list': ok(withImages(six)), 'goods.reorderImages': fail('CONFLICT', 'These photos changed. Refresh and try again.') });
    renderAt('/admin/good?id=g1');
    expect(await screen.findByText('6 of 6 photos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }));
    expect(await screen.findByText('These photos changed. Refresh and try again.')).toBeInTheDocument();
    expect(screen.getByText('6 of 6 photos')).toBeInTheDocument();
    goOffline();
    fireEvent(window, new Event('offline'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeDisabled());
  });

  it('does not call new photo actions on an older shop script', async () => {
    stubShop({ 'goods.list': ok({ ...withImages(), photoGallery: undefined }) });
    renderAt('/admin/good?id=g1');
    expect(await screen.findByText(/Update your shop script.*manage multiple photos/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeDisabled();
  });
});

describe('PhotoCheckScreen', () => {
  it('asks for a photo first when no good has one', async () => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/goods/photo-check');
    expect(await screen.findByText(/Add a photo to a good first/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Goods' })).toHaveAttribute('href', '/admin/goods');
  });

  it.each(['light', 'dark'] as const)('shows both link styles and whether each loaded (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok(data([good({ imageFileId: FILE_ID, imageUrl: 'x' })])) });
    renderAt('/admin/goods/photo-check', { colorScheme, accent: '#2255aa' });

    const styleA = await screen.findByRole('img', { name: 'Sourdough, Style A' });
    const styleB = screen.getByRole('img', { name: 'Sourdough, Style B' });
    expect(styleA).toHaveAttribute('src', `https://drive.google.com/thumbnail?id=${FILE_ID}&sz=w1000`);
    expect(styleB).toHaveAttribute('src', `https://lh3.googleusercontent.com/d/${FILE_ID}=w1000`);
    expect(screen.getAllByText('Loading…')).toHaveLength(2);
    fireEvent.load(styleA);
    fireEvent.error(styleB);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(screen.getByText('Didn’t load')).toBeInTheDocument();
  });

  it('offers Try again when the goods can’t load', async () => {
    stubShop({ 'goods.list': fail('SERVER', 'The Goods tab is missing.') });
    renderAt('/admin/goods/photo-check');
    expect(await screen.findByText('The Goods tab is missing.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('Bulk edit (GOODS-BULK-01)', () => {
  const tagged: GoodsData = { ...twoGoods, tags: [{ tagId: 'gf', name: 'Gluten free' }, { tagId: 'nuts', name: 'Contains nuts' }] };
  const bulkReply = (skipped: { goodId: string; name: string; reason: string }[] = []) =>
    ok({ ...tagged, changed: ['g1', 'g2'].filter((id) => !skipped.some((skip) => skip.goodId === id)), skipped });

  async function pickBoth(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Select' }));
    expect(screen.queryByRole('link', { name: 'Sourdough' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Feature Sourdough' })).not.toBeInTheDocument();
    const bar = screen.getByRole('region', { name: 'Selected goods' });
    expect(within(bar).getByRole('button', { name: 'Edit selected' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select Sourdough' }));
    expect(within(bar).getByText('1 selected')).toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: 'Select all shown' }));
    expect(within(bar).getByText('2 selected')).toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: 'Edit selected' }));
  }

  it.each(['light', 'dark'] as const)('selects goods and changes only the fields that were set (%s)', async (colorScheme) => {
    const shop = stubShop({ 'goods.list': ok(tagged), 'goods.bulkUpdate': bulkReply() });
    renderAt('/admin/goods', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    await pickBoth(user);

    expect(await screen.findByRole('heading', { name: 'Editing 2 goods' })).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Add or take off' }));
    const add = screen.getByRole('group', { name: 'Add these tags' });
    const takeOff = screen.getByRole('group', { name: 'Take off these tags' });
    await user.click(within(takeOff).getByRole('checkbox', { name: 'Gluten free' }));
    await user.click(within(add).getByRole('checkbox', { name: 'Gluten free' }));
    expect(within(takeOff).getByRole('checkbox', { name: 'Gluten free' })).not.toBeChecked();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'Breads');
    await user.click(within(screen.getByRole('radiogroup', { name: 'Featured' })).getByRole('radio', { name: 'On' }));
    await user.type(screen.getByRole('textbox', { name: 'Order in steps of' }), '2');

    await user.click(save);
    await user.click(await screen.findByRole('button', { name: 'Change 2 goods' }));
    expect(await screen.findByText('2 goods changed')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Select' })).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'goods.bulkUpdate')?.payload).toEqual({
        goodIds: ['g1', 'g2'],
        changes: { tags: { mode: 'addRemove', add: ['gf'], remove: [] }, categoryId: 'bread', featured: true, qtyStep: 2 },
      }),
    );
    expect(saveQueue.status(SHOP).failed).toEqual([]);
  });

  it('asks for a missing price before saving, then lists goods that can’t take the change', async () => {
    const withMinimum: GoodsData = { ...tagged, goods: [good(), { ...(tagged.goods[1] as GoodRecord), minQty: 6 }] };
    const shop = stubShop({
      'goods.list': ok(withMinimum),
      'goods.bulkUpdate': bulkReply([{ goodId: 'g2', name: 'Vanilla frosting', reason: 'Its smallest order (6) would be more than its largest order (4).' }]),
    });
    renderAt('/admin/goods');
    const user = userEvent.setup();
    await pickBoth(user);
    await user.selectOptions(await screen.findByRole('combobox', { name: 'How it’s priced' }), 'Fixed price');
    await user.type(screen.getByRole('textbox', { name: 'Largest order' }), '4');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Add a price, or choose “Set per order”.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Price' }), '4');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Change 2 goods' }));
    expect(screen.getByText('Changed 1. 1 couldn’t be changed')).toBeInTheDocument();
    expect(screen.getByText(/smallest order \(6\) would be more than its largest order \(4\)/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Editing 2 goods' })).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).some((request) => request.action === 'goods.bulkUpdate')).toBe(true));
    expect(saveQueue.status(SHOP).pending).toEqual([]);
  });

  it('changes many goods while offline and holds the change to send later', async () => {
    const shop = stubShop({ 'goods.list': ok(tagged) });
    renderAt('/admin/goods');
    const user = userEvent.setup();
    await pickBoth(user);
    const forSale = await screen.findByRole('radiogroup', { name: 'For sale' });
    goOffline();
    await user.click(within(forSale).getByRole('radio', { name: 'Off' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Change 2 goods' }));
    expect(await screen.findByText('2 goods changed')).toBeInTheDocument();
    expect(within(await screen.findByRole('link', { name: 'Sourdough' })).getByText('Not for sale')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'goods.bulkUpdate', items: ['goods:g1', 'goods:g2'] }]);
    expect(sentRequests(shop).some((request) => request.action === 'goods.bulkUpdate')).toBe(false);
  });

  it('says when no goods were selected', async () => {
    stubShop({ 'goods.list': ok(tagged) });
    renderAt('/admin/goods/bulk');
    expect(await screen.findByText(/No goods selected/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Goods' })).toHaveAttribute('href', '/admin/goods');
  });
});

describe('Boxes (BOX-01)', () => {
  const chip = good({ goodId: 'c1', name: 'Chocolate chip', allergens: 'Wheat, Milk' });
  const snick = good({ goodId: 'c2', name: 'Snickerdoodle', allergens: 'Wheat, Eggs' });
  const box = good({ kind: 'box', goodId: 'b1', name: 'Cookie box', allergens: '' });
  const ingredients: GoodsData['ingredients'] = [
    { goodId: 'c1', lineNo: 1, ingredient: 'Flour', qty: 200, unit: 'g', note: '' },
    { goodId: 'c1', lineNo: 2, ingredient: 'Butter', qty: 100, unit: 'g', note: '' },
    { goodId: 'c2', lineNo: 1, ingredient: 'flour ', qty: 250, unit: 'g', note: '' },
    { goodId: 'c2', lineNo: 2, ingredient: 'Cinnamon', qty: 5, unit: 'g', note: '' },
  ];
  const shop = (boxContents: GoodsData['boxContents'] = []): GoodsData => ({ ...data([chip, snick, box], ingredients), boxContents });

  it.each(['light', 'dark'] as const)('lists boxes on their own tab (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok(shop()) });
    renderAt('/admin/goods', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByRole('link', { name: 'Chocolate chip' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cookie box' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Boxes' }));
    const boxCard = await screen.findByRole('link', { name: 'Cookie box' });
    expect(boxCard.querySelector('[data-stand-in="box"]')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Chocolate chip' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a box' })).toHaveAttribute('href', '/admin/goods/new?kind=box');
  });

  it('adds a new box as a box, with Contents instead of Recipe', async () => {
    const saved = { ...shop(), goodId: 'b2' };
    const sent = stubShop({ 'goods.list': ok(shop()), 'goods.save': ok(saved) });
    renderAt('/admin/goods/new?kind=box&tab=contents');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'New box' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Boxes' })).toHaveAttribute('href', '/admin/goods?type=boxes');
    expect(screen.queryByRole('tab', { name: 'Recipe' })).not.toBeInTheDocument();
    expect(screen.getByText('Save the box first, then you can choose the goods in it.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Holiday box');
    await user.click(screen.getByRole('tab', { name: 'Sale settings' }));
    await user.type(screen.getByRole('textbox', { name: /^Price/ }), '24');
    await user.click(screen.getByRole('button', { name: 'Save box' }));
    await waitFor(() =>
      expect(sentRequests(sent).find((request) => request.action === 'goods.save')?.payload).toEqual({
        good: expect.objectContaining({ kind: 'box', name: 'Holiday box' }),
      }),
    );
  });

  it.each(['light', 'dark'] as const)('adds goods to a box and shows their combined ingredients and allergens (%s)', async (colorScheme) => {
    const after = { ...shop([
      { boxId: 'b1', lineNo: 1, goodId: 'c1', qty: 4 },
      { boxId: 'b1', lineNo: 2, goodId: 'c2', qty: 2 },
    ]), goodId: 'b1' };
    const sent = stubShop({ 'goods.list': ok(shop([{ boxId: 'b1', lineNo: 1, goodId: 'c1', qty: 4 }])), 'goods.saveBox': ok(after) });
    renderAt('/admin/good?id=b1&tab=contents', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByRole('textbox', { name: /Chocolate chip/ })).toHaveValue('4');
    expect(screen.getByText('Flour, Butter')).toBeInTheDocument();
    const picker = await openGoodsPicker(user, 'Add goods');
    expect(offeredGoods()).not.toContain('Cookie box');
    expect(picker.getByRole('checkbox', { name: /^Chocolate chip/ })).toBeDisabled();
    await closeGoodsPicker(user);
    await addGoods(user, ['Snickerdoodle']);
    expect(screen.getByRole('button', { name: 'Save box' })).toBeDisabled();
    const snickQty = screen.getByRole('textbox', { name: /Snickerdoodle/ });
    await user.clear(snickQty);
    await user.type(snickQty, '2');
    await user.click(screen.getByRole('button', { name: 'Save contents' }));

    expect(await screen.findByText('Cookie box contents saved', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(sentRequests(sent).find((request) => request.action === 'goods.saveBox')?.payload).toEqual({
      goodId: 'b1',
      contents: [
        { goodId: 'c1', qty: 4 },
        { goodId: 'c2', qty: 2 },
      ],
    });
    expect(screen.getByText('Flour, Butter, Cinnamon')).toBeInTheDocument();
    expect(screen.getByText('Wheat, Milk, Eggs')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Other allergens' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save contents' })).not.toBeInTheDocument();
  });

  it('takes a good out of the box', async () => {
    stubShop({ 'goods.list': ok(shop([{ boxId: 'b1', lineNo: 1, goodId: 'c1', qty: 4 }])) });
    renderAt('/admin/good?id=b1&tab=contents');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Take Chocolate chip out of the box' }));
    expect(screen.getByText('Nothing in this box yet. Add the goods that go in it.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('textbox', { name: /Chocolate chip/ })).toHaveValue('4');
  });
});

describe('Goods in a drop (BOX-03)', () => {
  const holiday: DropsListData = {
    today: '2026-11-30',
    drops: [
      {
        dropId: 'd1', name: 'Holiday cookies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05',
        goods: [{ goodId: 'g2', minQty: null, maxQty: null, qty: null, featured: false }], ended: false, photoUrl: '', colors: null, ordered: {},
      },
    ],
  };

  it.each(['light', 'dark'] as const)('shows the drop and locks the fields it sets, in %s mode', async (colorScheme) => {
    stubShop({ 'goods.list': ok(twoGoods), 'drops.list': ok(holiday) });
    renderAt('/admin/good?id=g2', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));

    const card = await screen.findByRole('region', { name: 'In a drop' });
    expect(within(card).getByText('Holiday cookies')).toBeInTheDocument();
    expect(within(card).getByText('Open')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Open the drop' })).toHaveAttribute('href', '/admin/drop?id=d1');
    expect(screen.getByRole('switch', { name: /^For sale/ })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /^Status/ })).toBeDisabled();
    expect(screen.queryByRole('combobox', { name: 'Offer it on' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Set by the drop “Holiday cookies” until it’s over.').length).toBeGreaterThan(0);
  });

  it('leaves a good outside the drop as it was', async () => {
    stubShop({ 'goods.list': ok(twoGoods), 'drops.list': ok(holiday) });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Sale settings' }));
    expect(screen.getByRole('switch', { name: /^For sale/ })).toBeEnabled();
    expect(screen.queryByRole('region', { name: 'In a drop' })).not.toBeInTheDocument();
  });

  it('bulk edit skips goods in a drop when the change sets their status', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'drops.list': ok(holiday), 'goods.bulkUpdate': ok({ ...twoGoods, changed: ['g1'], skipped: [] }) });
    renderAt('/admin/goods', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Select' }));
    const bar = screen.getByRole('region', { name: 'Selected goods' });
    await user.click(within(bar).getByRole('button', { name: 'Select all shown' }));
    await user.click(within(bar).getByRole('button', { name: 'Edit selected' }));

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Status' }), 'Active');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Change 2 goods' }));
    expect(await screen.findByText('Changed 1. 1 couldn’t be changed')).toBeInTheDocument();
    expect(screen.getByText(/in the drop “Holiday cookies”/)).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).some((request) => request.action === 'goods.bulkUpdate')).toBe(true));
  });
});

describe('Add-ons (ADDON-01)', () => {
  const cookie = good({ goodId: 'c1', name: 'Cookie box', kind: 'box', addOnIds: ['a1'] });
  const gift = good({ goodId: 'a1', name: 'Gift box', kind: 'addon', sellable: false, categoryId: '', price: 200, unitLabel: '' });
  const card = good({ goodId: 'a2', name: 'Card', kind: 'addon', sellable: false, categoryId: '', price: 0, unitLabel: '', status: 'Hidden' });
  const bread = good();
  const shop = data([bread, cookie, gift, card]);

  it.each(['light', 'dark'] as const)('lists add-ons on their own tab, without the star, Select or Reorder (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok(shop), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/goods?type=addons', { colorScheme, accent: '#2255aa' });

    const giftCard = await screen.findByRole('link', { name: 'Gift box' });
    expect(within(giftCard).getByText('$2.00')).toBeInTheDocument();
    expect(within(giftCard).getByText('On 1 good')).toBeInTheDocument();
    const cardCard = screen.getByRole('link', { name: 'Card' });
    expect(within(cardCard).getByText('Free')).toBeInTheDocument();
    expect(within(cardCard).getByText('Not on any good yet')).toBeInTheDocument();
    expect(within(cardCard).queryByText('Not for sale')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sourdough' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Feature/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reorder' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an add-on' })).toHaveAttribute('href', '/admin/goods/new?kind=addon');
  });

  it('invites the baker to make the first add-on', async () => {
    stubShop({ 'goods.list': ok(data([bread])), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/goods?type=addons');
    expect(await screen.findByText(/No add-ons yet\. An add-on is an extra customers can tick/)).toBeInTheDocument();
  });

  it('adds an add-on with only its own settings, asking for a price', async () => {
    const sent = stubShop({ 'goods.list': ok(shop), 'goods.save': ok({ ...shop, goodId: 'a3' }) });
    renderAt('/admin/goods/new?kind=addon');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'New add-on' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Add-ons' })).toHaveAttribute('href', '/admin/goods?type=addons');
    expect(screen.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Recipe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Featured/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /For sale/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Add-on options' })).not.toBeInTheDocument();
    expect(screen.getByText('Not on any good yet. Open a good or box and add it under Add-on options.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Ribbon');
    await user.click(screen.getByRole('button', { name: 'Save add-on' }));
    expect(screen.getByText('Add a price for this add-on. Use 0 if it’s free.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Price/ }), '0');
    await user.click(screen.getByRole('button', { name: 'Save add-on' }));
    await waitFor(() =>
      expect(sentRequests(sent).find((request) => request.action === 'goods.save')?.payload).toEqual({
        good: expect.objectContaining({ kind: 'addon', name: 'Ribbon', price: 0, priceType: 'fixed', sellable: false }),
      }),
    );
    expect(sentRequests(sent).find((request) => request.action === 'goods.save')?.payload).not.toHaveProperty('good.addOnIds');
  });

  it.each(['light', 'dark'] as const)('saves an Always included add-on as a free gift at $0 and labels its card (ADDON-02, %s)', async (colorScheme) => {
    const ornament = good({ goodId: 'a4', name: 'Ornament', kind: 'addon', sellable: false, categoryId: '', price: 0, unitLabel: '', alwaysIncluded: true });
    const withGift = data([bread, cookie, gift, card, ornament]);
    const sent = stubShop({ 'goods.list': ok(withGift), 'goods.save': ok({ ...withGift, goodId: 'a1' }), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/good?id=a1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    const always = await screen.findByRole('switch', { name: /Always included \(free gift\)/ });
    expect(always).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: /^Price/ })).toBeInTheDocument();
    await user.click(always);
    expect(screen.queryByRole('textbox', { name: /^Price/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save add-on' }));
    await waitFor(() =>
      expect(sentRequests(sent).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
        good: { goodId: 'a1', price: 0, alwaysIncluded: true },
      }),
    );
  });

  it('shows an Always included add-on as a free gift on the Add-ons tab', async () => {
    const ornament = good({ goodId: 'a4', name: 'Ornament', kind: 'addon', sellable: false, categoryId: '', price: 0, unitLabel: '', alwaysIncluded: true });
    stubShop({ 'goods.list': ok(data([bread, ornament])), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/goods?type=addons');
    expect(within(await screen.findByRole('link', { name: 'Ornament' })).getByText('Free gift, always included')).toBeInTheDocument();
  });

  it('lists the goods that offer an add-on', async () => {
    stubShop({ 'goods.list': ok(shop) });
    renderAt('/admin/good?id=a1');
    const offered = await screen.findByRole('region', { name: 'Offered on' });
    expect(within(offered).getByRole('link', { name: 'Cookie box' })).toHaveAttribute('href', '/admin/good?id=c1');
  });

  it('picks add-ons for a good and saves them with the good', async () => {
    const sent = stubShop({ 'goods.list': ok(shop), 'goods.save': ok({ ...shop, goodId: 'g1' }) });
    renderAt('/admin/good?id=g1');
    const user = userEvent.setup();

    const section = await screen.findByRole('region', { name: 'Add-on options' });
    await user.click(within(section).getByLabelText('Choose add-ons'));
    await user.click(await screen.findByRole('option', { name: 'Card', hidden: true }));
    await user.click(screen.getByRole('option', { name: 'Gift box', hidden: true }));
    const offered = within(section).getByRole('list', { name: 'Add-ons offered, in order' });
    expect(within(offered).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['+ CardHiddenFree', '+ Gift box$2.00']);
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() =>
      expect(sentRequests(sent).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
        good: { goodId: 'g1', addOnIds: ['a2', 'a1'] },
      }),
    );
  });

  it('points to the Add-ons tab when the shop has none', async () => {
    stubShop({ 'goods.list': ok(data([bread])) });
    renderAt('/admin/good?id=g1');
    const section = await screen.findByRole('region', { name: 'Add-on options' });
    expect(within(section).getByRole('link', { name: 'Go to Add-ons' })).toHaveAttribute('href', '/admin/goods?type=addons');
  });
});
