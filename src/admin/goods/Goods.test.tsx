import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, SESSION_TOKEN, sentRequests, stubShop } from '../../../tests/fakeShop';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { GoodEditorScreen } from './GoodEditorScreen';
import { GoodsScreen } from './GoodsScreen';

const SHOP = `AKfycb${'g'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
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
  options: [],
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
  ...changes,
});

const data = (goods: GoodRecord[]): GoodsData => ({ goods, categories: [{ categoryId: 'bread', name: 'Breads' }] });
const twoGoods = data([
  good(),
  good({ goodId: 'g2', name: 'Vanilla frosting with a very long name that has to wrap on a phone', categoryId: '', sellable: false, status: 'Hidden', priceType: 'none', price: null }),
]);

function renderAt(path: string, options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/goods" element={<GoodsScreen />} />
          <Route path="/admin/goods/new" element={<GoodEditorScreen />} />
          <Route path="/admin/goods/:goodId" element={<GoodEditorScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );
}

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  notifications.clean();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GoodsScreen', () => {
  it.each(['light', 'dark'] as const)('lists goods with price, status in words and filters (%s)', async (colorScheme) => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/goods', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    const sourdough = await screen.findByRole('link', { name: 'Sourdough' });
    expect(sourdough).toHaveAttribute('href', '/admin/goods/g1');
    expect(within(sourdough).getByText('$12.50 per loaf')).toBeInTheDocument();
    expect(within(sourdough).getByText('Breads')).toBeInTheDocument();
    const frosting = screen.getByRole('link', { name: /Vanilla frosting/ });
    expect(within(frosting).getByText('Hidden')).toBeInTheDocument();
    expect(within(frosting).getByText('Not for sale')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Only goods for sale' }));
    expect(screen.queryByText(/Vanilla frosting/)).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search goods' }), 'rye');
    expect(screen.getByText('No goods match these filters.')).toBeInTheDocument();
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
  it('adds a good with an option, going back to the tab with a missing field', async () => {
    const saved = data([good({ goodId: 'new1', name: 'Cookies' })]);
    let savedYet = false;
    const shop = stubShop({
      'goods.list': () => ok(savedYet ? saved : data([])),
      'goods.save': () => {
        savedYet = true;
        return ok({ ...saved, goodId: 'new1' });
      },
    });
    renderAt('/admin/goods/new', { colorScheme: 'dark', accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'New good' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Goods' })).toHaveAttribute('href', '/admin/goods');
    await user.click(screen.getByRole('tab', { name: 'Sale settings' }));
    await user.type(screen.getByRole('textbox', { name: /^Price/ }), '18');
    await user.click(screen.getByRole('button', { name: 'Add an option' }));
    await user.type(screen.getByRole('textbox', { name: 'Option name' }), 'Flavor');
    await user.type(screen.getByRole('textbox', { name: 'Choice' }), 'Chocolate');
    await user.type(screen.getByRole('textbox', { name: 'Price change' }), '2');
    await user.click(screen.getByRole('checkbox', { name: 'Fri' }));

    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Add a name.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'goods.save')).toBe(false);

    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Cookies');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(await screen.findByRole('link', { name: 'Cookies' }, { timeout: 4000 })).toBeInTheDocument();
    expect(await screen.findByText('Cookies saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toEqual({
      good: expect.objectContaining({
        name: 'Cookies',
        price: 1800,
        options: [{ name: 'Flavor', required: true, choices: [{ label: 'Chocolate', priceChange: 200 }] }],
        availableWeekdays: [5],
      }),
    });
  });

  it('edits a good and shows the shop’s refusal, keeping what was typed', async () => {
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'goods.save': fail('BAD_REQUEST', 'Another good is already called Rye.') });
    renderAt('/admin/goods/g1');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Edit Sourdough' })).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'Rye');
    await user.click(screen.getByRole('button', { name: 'Save good' }));
    expect(await screen.findByText('Another good is already called Rye.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(name).toHaveValue('Rye');
    expect(sentRequests(shop).find((request) => request.action === 'goods.save')?.payload).toMatchObject({
      good: { goodId: 'g1', categoryId: 'bread', allergens: 'Wheat', price: 1250 },
    });
  });

  it('says when the good isn’t in the Sheet', async () => {
    stubShop({ 'goods.list': ok(twoGoods) });
    renderAt('/admin/goods/gone');
    expect(await screen.findByText('Good not found')).toBeInTheDocument();
  });
});
