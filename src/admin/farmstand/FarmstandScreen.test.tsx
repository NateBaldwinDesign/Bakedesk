import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { addGoods, closeGoodsPicker, offeredGoods, openGoodsPicker } from '../../../tests/goodsPicker';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { dateIn, endOfDayIn } from '../../logic/farmstand';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { FarmstandScreen } from './FarmstandScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1', name: 'Apple pie', categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 2600, unitLabel: 'pie',
  piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, availableDates: [], availableWeekdays: [], stockMode: 'none',
  stock: null, description: '', allergens: '', internalNotes: '', instantInvoice: false, allowInspirationPhotos: false, featured: false,
  sort: 1, imageUrl: '', imageFileId: '', recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '', tagIds: [], showIngredients: false, ...changes,
});
const goods: GoodsData = {
  goods: [
    good(),
    good({ goodId: 'g2', name: 'Sourdough loaf', price: 900, unitLabel: 'loaf' }),
    good({ goodId: 'g3', name: 'Custom cake', priceType: 'variable', price: null }),
    good({ goodId: 'g4', name: 'Old scone', status: 'Hidden' }),
  ],
  ingredients: [],
  boxContents: [],
  categories: [],
  tags: [],
};

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { timezone: 'America/Denver', farmstand_close_time: '18:00', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/farmstand']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/farmstand" element={<FarmstandScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const payloadOf = (shop: ReturnType<typeof stubShop>, action: string) => sentRequests(shop).find((r) => r.action === action)?.payload;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('FarmstandScreen (FS-02)', () => {
  it.each(['light', 'dark'] as const)('adds goods, sets their status and count, and saves, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'goods.list': ok(goods), 'settings.save': ok(settings()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByText(/Nothing on the farmstand yet/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Farmstand' })).toBeInTheDocument();

    // Only Active goods with a set price can go on the farmstand.
    await openGoodsPicker(userEvent, 'Add goods');
    expect(offeredGoods()).toEqual(['Apple pie', 'Sourdough loaf']);
    await closeGoodsPicker(userEvent);
    await addGoods(userEvent, ['Apple pie', 'Sourdough loaf']);

    await userEvent.click(screen.getAllByRole('radio', { name: 'Coming soon' })[1]!);
    await userEvent.type(screen.getAllByRole('textbox', { name: /^How many/ })[0]!, '6');
    await userEvent.type(screen.getByRole('textbox', { name: /^Where to find us/ }), '  Red stand by the road  ');
    await userEvent.click(screen.getByRole('button', { name: 'Move Sourdough loaf up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save farmstand' }));

    expect(await screen.findByText('Farmstand saved')).toBeInTheDocument();
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toBeDefined());
    const { values } = payloadOf(shop, 'settings.save') as { values: Record<string, string> };
    expect(values).toMatchObject({ section_farmstand_on: 'TRUE', farmstand_close_time: '18:00', farmstand_location: 'Red stand by the road' });
    expect(JSON.parse(values.farmstand_goods_json!)).toEqual([
      { goodId: 'g2', status: 'coming_soon', qty: null },
      { goodId: 'g1', status: 'available', qty: 6 },
    ]);
  });

  it('removes a good, hides the section, and refuses a count that isn’t a whole number', async () => {
    const saved = JSON.stringify([
      { goodId: 'g1', status: 'available', qty: 4 },
      { goodId: 'g2', status: 'sold_out', qty: null },
    ]);
    const shop = stubShop({
      'settings.get': ok(settings({ farmstand_goods_json: saved })),
      'goods.list': ok(goods),
      'settings.save': ok(settings()),
    });
    renderScreen();
    const counts = await screen.findAllByRole('textbox', { name: /^How many/ });
    expect(counts[0]).toHaveValue('4');
    await userEvent.clear(counts[0]!);
    await userEvent.type(counts[0]!, '2.5');
    await userEvent.click(screen.getByRole('button', { name: 'Save farmstand' }));
    expect(await screen.findByText(/How many Apple pie: use a whole number from 0 to 999/)).toBeInTheDocument();
    expect(payloadOf(shop, 'settings.save')).toBeUndefined();

    await userEvent.click(screen.getByRole('button', { name: 'Take Apple pie off the farmstand' }));
    await userEvent.click(screen.getByRole('switch', { name: /Show on storefront/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save farmstand' }));
    await waitFor(() => expect(payloadOf(shop, 'settings.save')).toBeDefined());
    const { values } = payloadOf(shop, 'settings.save') as { values: Record<string, string> };
    expect(values.section_farmstand_on).toBe('FALSE');
    expect(JSON.parse(values.farmstand_goods_json!)).toEqual([{ goodId: 'g2', status: 'sold_out', qty: null }]);
  });

  it('opens and closes the farmstand straight away, apart from the form', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'goods.list': ok(goods), 'farmstand.setOpen': ok(settings()) });
    renderScreen();
    const card = await screen.findByRole('region', { name: 'Open or closed' });
    expect(within(card).getByText('Closed')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Open the farmstand' }));
    expect(await within(card).findByText('Open')).toBeInTheDocument();
    expect(within(card).getByText(/^Until /)).toBeInTheDocument();
    expect(screen.getByText('Farmstand open')).toBeInTheDocument();
    await waitFor(() => expect(payloadOf(shop, 'farmstand.setOpen')).toEqual({ open: true }));
    // Opening doesn't count as an unsaved change to the form.
    expect(screen.getByRole('button', { name: 'Save farmstand' })).toBeInTheDocument();
    expect(screen.queryByText(/unsaved/i)).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('closes the farmstand for weather with a reason and message, then ends it (FS-NOTICE-01, %s mode)', async (colorScheme) => {
    const today = dateIn(new Date(), 'America/Denver');
    const shop = stubShop({
      'settings.get': ok(settings({ farmstand_open_until: new Date(Date.now() + 3_600_000).toISOString() })),
      'goods.list': ok(goods),
      'farmstand.setNotice': ok(settings()),
    });
    renderScreen({ colorScheme, accent: '#2255AA' });
    const card = await screen.findByRole('region', { name: 'Open or closed' });
    await userEvent.click(within(card).getByRole('button', { name: 'Close for weather or an event' }));
    const sheet = await screen.findByRole('dialog', { name: 'Close for weather or an event' });
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Rain' }));
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Message' }), 'Too wet to keep the bread dry');
    expect(within(sheet).getByLabelText('Closed through')).toHaveValue(today);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close the farmstand' }));

    await waitFor(() =>
      expect(payloadOf(shop, 'farmstand.setNotice')).toEqual({ reason: 'rain', icon: 'rain', message: 'Too wet to keep the bread dry', through: today }),
    );
    expect(await within(card).findByText('Closed')).toBeInTheDocument();
    const notice = within(card).getByRole('group', { name: 'Closed notice' });
    expect(within(notice).getByText('Closed today: Rain')).toBeInTheDocument();
    expect(within(notice).getByText('Too wet to keep the bread dry')).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'End notice' }));
    await waitFor(() => expect(sentRequests(shop).some((r) => r.action === 'farmstand.setNotice' && 'end' in (r.payload as object))).toBe(true));
    expect(within(card).queryByRole('group', { name: 'Closed notice' })).toBeNull();
  });

  it('asks for a message and lets the baker pick an icon for Other, and extends a running notice (FS-NOTICE-01)', async () => {
    const today = dateIn(new Date(), 'America/Denver');
    const notice = {
      farmstand_notice_until: endOfDayIn(today, 'America/Denver').toISOString(),
      farmstand_notice_reason: 'away',
      farmstand_notice_icon: 'away',
      farmstand_notice_message: '',
    };
    const shop = stubShop({ 'settings.get': ok(settings(notice)), 'goods.list': ok(goods), 'farmstand.setNotice': ok(settings()) });
    renderScreen();
    const card = await screen.findByRole('region', { name: 'Open or closed' });
    expect(within(card).getByText('Closed today: We’re away')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Extend or change' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change the closed notice' });
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Other' }));
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Heart' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save notice' }));
    expect(await within(sheet).findByText('Add a short message saying why it’s closed.')).toBeInTheDocument();
    expect(payloadOf(shop, 'farmstand.setNotice')).toBeUndefined();

    const later = new Date(Date.parse(`${today}T12:00:00Z`) + 2 * 86_400_000).toISOString().slice(0, 10);
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Message' }), 'Family wedding');
    const through = within(sheet).getByLabelText('Closed through');
    await userEvent.clear(through);
    await userEvent.type(through, later);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save notice' }));
    await waitFor(() =>
      expect(payloadOf(shop, 'farmstand.setNotice')).toEqual({ reason: 'other', icon: 'heart', message: 'Family wedding', through: later }),
    );
  });

  it('says when the farmstand is hidden on the storefront', async () => {
    stubShop({ 'settings.get': ok(settings({ section_farmstand_on: 'FALSE' })), 'goods.list': ok(goods) });
    renderScreen();
    expect(await screen.findByText(/hidden on your storefront/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Show on storefront/ })).not.toBeChecked();
  });

  it('shows a way to try again when it can’t load', async () => {
    stubShop({ 'settings.get': fail('SERVER', 'The shop had a problem.'), 'goods.list': ok(goods) });
    renderScreen();
    expect(await screen.findByText('Couldn’t load the farmstand', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
