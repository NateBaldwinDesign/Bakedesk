import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { DropsListData } from '../../logic/dropContracts';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { DropEditorScreen } from './DropEditorScreen';
import { DropsScreen } from './DropsScreen';

const SHOP = `AKfycb${'d'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  goodId: 'g1', name: 'Apple pie', categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 2600, unitLabel: 'pie',
  piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, options: [], availableDates: [], availableWeekdays: [], stockMode: 'none',
  stock: null, description: '', allergens: '', internalNotes: '', instantInvoice: false, allowInspirationPhotos: false, featured: false,
  sort: 1, imageUrl: '', imageFileId: '', recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '', tagIds: [], showIngredients: false, ...changes,
});
const goods: GoodsData = {
  goods: [good(), good({ goodId: 'g2', name: 'Custom cake', priceType: 'variable', price: null })],
  ingredients: [],
  categories: [],
  tags: [],
};
const drop = { dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05', goods: [{ goodId: 'g1', minQty: null, maxQty: 2, qty: 30 }], ended: false, ordered: { g1: 4 } };
const list = (drops: DropsListData['drops'] = [drop]): DropsListData => ({ drops, today: '2026-11-30' });

const renderAt = (path: string, options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/drops" element={<DropsScreen />} />
          <Route path="/admin/more/drops/new" element={<DropEditorScreen />} />
          <Route path="/admin/more/drops/:dropId" element={<DropEditorScreen />} />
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Drops (BK-02)', () => {
  it.each(['light', 'dark'] as const)('lists drops with their state in words, in %s mode', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([drop, { ...drop, dropId: 'd0', name: 'Fall bread', ended: true, ordered: {} }])) });
    renderAt('/admin/more/drops', { colorScheme, accent: '#2255aa' });
    const open = await screen.findByRole('link', { name: 'Holiday pies' });
    expect(within(open).getByText('Open')).toBeInTheDocument();
    expect(within(open).getByText(/4 ordered/)).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Fall bread' })).getByText('Closed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
  });

  it('says when there are no drops yet, and asks for a script update when drops are unknown', async () => {
    stubShop({ 'drops.list': ok(list([])) });
    const { unmount } = renderAt('/admin/more/drops');
    expect(await screen.findByText(/No drops yet/)).toBeInTheDocument();
    unmount();
    stubShop({ 'drops.list': fail('NOT_FOUND', 'Unknown action') });
    renderAt('/admin/more/drops');
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('creates a drop with a good and its limits, offering only goods with a set price', async () => {
    const shop = stubShop({ 'drops.list': ok(list([])), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/more/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Holiday pies');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Add at least one good.')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: /^Add a good/ });
    expect(within(picker).queryByRole('option', { name: 'Custom cake' })).not.toBeInTheDocument();
    await userEvent.selectOptions(picker, 'g1');
    await userEvent.type(screen.getByRole('textbox', { name: 'Most' }), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({
      dropId: '',
      name: 'Holiday pies',
      opensOn: '2026-11-30',
      closesOn: '2026-12-06',
      pickupDate: '2026-12-07',
      goods: [{ goodId: 'g1', minQty: null, maxQty: 2, qty: null }],
      ended: false,
    });
  });

  it('ends an open drop after asking', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/more/drops/d1');
    await userEvent.click(await screen.findByRole('button', { name: 'End drop now' }));
    await userEvent.click(await screen.findByRole('button', { name: 'End drop' }));
    expect(await screen.findByText('Drop ended')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', ended: true });
  });
});
