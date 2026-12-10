import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { IngredientsScreen } from './IngredientsScreen';

const SHOP = `AKfycb${'i'.repeat(60)}`;

const good = (goodId: string, name: string): GoodRecord => ({
  addOnIds: [], kind: 'good', goodId, name, categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 1000,
  unitLabel: 'each', piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, availableDates: [], availableWeekdays: [],
  stockMode: 'none', stock: null, description: '', allergens: '', internalNotes: '', instantInvoice: false,
  allowInspirationPhotos: false, featured: false, sort: 1, imageUrl: '', imageFileId: '', recipeDocId: '', recipeUrl: '',
  yieldQty: null, yieldUnit: '', tagIds: [], showIngredients: false,
});
const line = (goodId: string, ingredient: string, lineNo = 1) => ({ goodId, lineNo, ingredient, qty: 1, unit: 'g', note: '' });
const data = (ingredients: GoodsData['ingredients']): GoodsData => ({
  photoGallery: true,
  goods: [good('g1', 'Sourdough'), good('g2', 'Bagels')],
  ingredients,
  boxContents: [],
  categories: [],
  tags: [],
});
const twoSpellings = data([line('g1', 'AP flour'), line('g1', 'Salt', 2), line('g2', 'All-purpose flour')]);

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/ingredients']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/ingredients" element={<IngredientsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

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

describe('IngredientsScreen (INGREDIENTS-01)', () => {
  it.each(['light', 'dark'] as const)('lists each ingredient with the goods using it, in %s mode', async (colorScheme) => {
    stubShop({ 'goods.list': ok(twoSpellings) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const flour = (await screen.findByText('AP flour')).closest('li')!;
    expect(within(flour).getByText('Used in 1 good: Sourdough')).toBeInTheDocument();
    expect(screen.getByText('3 ingredients')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();

    await userEvent.setup().type(screen.getByRole('textbox', { name: 'Find an ingredient' }), 'salt');
    expect(screen.queryByText('AP flour')).not.toBeInTheDocument();
    expect(screen.getByText('Salt')).toBeInTheDocument();
  });

  it('merges two spellings after the baker confirms', async () => {
    const merged = { ...data([line('g1', 'All-purpose flour'), line('g1', 'Salt', 2), line('g2', 'All-purpose flour')]), changedGoods: 1 };
    const shop = stubShop({ 'goods.list': ok(twoSpellings), 'goods.renameIngredient': ok(merged) });
    renderScreen();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Rename “AP flour”' }));
    const name = await screen.findByRole('combobox', { name: 'New name' });
    await user.clear(name);
    await user.type(name, 'All-purpose flour');
    await user.click(screen.getByRole('button', { name: 'Rename ingredient' }));
    expect(await screen.findByText('“All-purpose flour” is already used, so they become one ingredient.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByText('Renamed to All-purpose flour in 1 good', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'goods.renameIngredient')?.payload).toEqual({ from: 'AP flour', to: 'All-purpose flour' });
    expect(screen.queryByText('AP flour')).not.toBeInTheDocument();
  });

  it('shows the shop’s message when the rename fails', async () => {
    stubShop({ 'goods.list': ok(twoSpellings), 'goods.renameIngredient': fail('NOT_FOUND', 'No recipe uses “Salt” any more.') });
    renderScreen();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Rename “Salt”' }));
    const name = await screen.findByRole('combobox', { name: 'New name' });
    await user.clear(name);
    await user.type(name, 'Sea salt');
    await user.click(screen.getByRole('button', { name: 'Rename ingredient' }));
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    expect(await screen.findByText('No recipe uses “Salt” any more.', {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('turns off Rename while offline', async () => {
    stubShop({ 'goods.list': ok(twoSpellings) });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Rename “Salt”' })).toBeDisabled();
    expect(screen.getByText('You’re offline. Connect to the internet to rename an ingredient.')).toBeInTheDocument();
  });

  it('points to Goods when no recipe has ingredients yet', async () => {
    stubShop({ 'goods.list': ok(data([])) });
    renderScreen();
    expect(await screen.findByText('No ingredients yet. Add them on a good’s Recipe tab.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Goods' })).toHaveAttribute('href', '/admin/goods');
  });

  it('offers Try again when the ingredients can’t load', async () => {
    stubShop({ 'goods.list': fail('SERVER', 'The shop couldn’t read your goods.') });
    renderScreen();
    expect(await screen.findByText('The shop couldn’t read your goods.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
