import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { addGoods, closeGoodsPicker, offeredGoods, openGoodsPicker } from '../../../tests/goodsPicker';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { DropsListData } from '../../logic/dropContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { DropEditorScreen } from './DropEditorScreen';
import { DropScreen } from './DropScreen';
import { DropsScreen } from './DropsScreen';

vi.mock('../../components/photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../components/photo')>()),
  shrinkPhoto: vi.fn(async () => '/9j/AAAA'),
}));

const SHOP = `AKfycb${'d'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1', name: 'Apple pie', categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 2600, unitLabel: 'pie',
  piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, availableDates: [], availableWeekdays: [], stockMode: 'none',
  stock: null, description: '', allergens: '', internalNotes: '', instantInvoice: false, allowInspirationPhotos: false, featured: false,
  sort: 1, imageUrl: '', imageFileId: '', recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '', tagIds: [], showIngredients: false, ...changes,
});
const goods: GoodsData = {
  goods: [good(), good({ goodId: 'g2', name: 'Custom cake', priceType: 'variable', price: null })],
  ingredients: [],
  boxContents: [],
  categories: [],
  tags: [],
};
const drop = { dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05', goods: [{ goodId: 'g1', minQty: null, maxQty: 2, qty: 30, featured: false }], ended: false, photoUrl: '', colors: null, ordered: { g1: 4 } };
const list = (drops: DropsListData['drops'] = [drop]): DropsListData => ({ drops, today: '2026-11-30' });

const shopSettings = (values: Record<string, string>): SettingsData => ({
  settings: values,
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderAt = (path: string, options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/drops" element={<DropsScreen />} />
          <Route path="/admin/drops/new" element={<DropEditorScreen />} />
          <Route path="/admin/drop" element={<DropScreen />} />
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
});

describe('Drops (BK-02)', () => {
  it.each(['light', 'dark'] as const)('shows a good’s cover photo beside its editable drop settings in %s mode', async (colorScheme) => {
    const imageUrl = 'https://lh3.googleusercontent.com/d/coverPhoto=w1000';
    const shop = stubShop({
      'drops.list': ok(list()),
      'goods.list': ok({ ...goods, goods: [good({ imageUrl })] }),
      'drops.save': ok(list()),
    });
    renderAt('/admin/drop?id=d1', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('img', { name: 'Apple pie' })).toHaveAttribute('src', 'https://lh3.googleusercontent.com/d/coverPhoto=w200');
    expect(screen.getByRole('textbox', { name: 'Most' })).toHaveValue('2');
    expect(screen.getByRole('textbox', { name: 'In all' })).toHaveValue('30');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Most' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Most' }), '3');
    await userEvent.click(screen.getByRole('switch', { name: /Feature it/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'drops.save')?.payload).toMatchObject({
      goods: [{ goodId: 'g1', minQty: null, maxQty: 3, qty: 30, featured: true }],
    }));
  });

  it.each([
    { name: 'Apple pie', record: good(), kind: 'pie' },
    { name: 'Gift box', record: good({ kind: 'box', name: 'Gift box' }), kind: 'box' },
    { name: 'A good that was removed', record: undefined, kind: 'bakery' },
  ])('uses the existing placeholder for $name without a photo and still removes the item', async ({ name, record, kind }) => {
    stubShop({ 'drops.list': ok(list()), 'goods.list': ok({ ...goods, goods: record ? [record] : [] }) });
    const { container } = renderAt('/admin/drop?id=d1');
    const itemName = await screen.findByText(name);
    expect(itemName).toBeInTheDocument();
    expect(container.querySelector(`[data-stand-in="${kind}"]`)).toBeInTheDocument();
    const remove = screen.getByRole('button', { name: `Take ${record?.name ?? 'this good'} out of the drop` });
    await userEvent.click(remove);
    expect(itemName).not.toBeInTheDocument();
    expect(container.querySelector('[data-stand-in]')).not.toBeInTheDocument();
  });

  it('saves a pickup time range, and explains one that ends before it starts (DROP-PICKUP-01)', async () => {
    const shop = stubShop({
      'drops.list': ok(list([{ ...drop, pickupFrom: '14:00', pickupUntil: '' }])),
      'goods.list': ok(goods),
      'drops.save': ok(list()),
    });
    renderAt('/admin/drop?id=d1');
    expect(await screen.findByLabelText('Pickup from')).toHaveValue('14:00');
    expect(screen.getByText(/^Pickup .*, 2:00 PM$/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pickup until'), { target: { value: '13:00' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(sentRequests(shop).some((request) => request.action === 'drops.save')).toBe(false);
    fireEvent.change(screen.getByLabelText('Pickup until'), { target: { value: '16:00' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'drops.save')?.payload).toMatchObject({ pickupFrom: '14:00', pickupUntil: '16:00' }),
    );
    expect(await screen.findByText(/^Pickup .*, 2:00 PM to 4:00 PM$/)).toBeInTheDocument();
  });

  it('gives a drop its own pickup instructions and delivery choices (DELIVERY-01)', async () => {
    const shop = stubShop({
      'drops.list': ok(list()),
      'goods.list': ok(goods),
      'settings.get': ok(shopSettings({ pickup_instructions: 'Please knock.', delivery_on: 'FALSE' })),
      'drops.save': ok(list()),
    });
    renderAt('/admin/drop?id=d1');
    expect(await screen.findByText('Your shop instructions: Please knock.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Delivery fee' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Write my own for this drop' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Instructions for this drop' }), 'Use the side gate.');
    await userEvent.click(screen.getByRole('radio', { name: 'Offer delivery' }));
    expect(screen.getByText(/until you draw your delivery area/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Delivery fee' }), '0');
    fireEvent.change(screen.getByLabelText('Delivery from'), { target: { value: '15:00' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'drops.save')?.payload).toMatchObject({
        ownPickupInstructions: true,
        pickupInstructions: 'Use the side gate.',
        delivery: 'offer',
        deliveryFee: 0,
        deliveryLimit: null,
        deliveryFrom: '15:00',
      }),
    );
  });

  it('shows or hides coming soon drops on the storefront from the Drops page (VIS-01)', async () => {
    const shop = stubShop({
      'drops.list': ok(list([drop])),
      'settings.get': ok(shopSettings({ section_upcoming_drop_on: 'FALSE' })),
      'settings.save': ok(shopSettings({})),
    });
    renderAt('/admin/drops');
    const toggle = await screen.findByRole('switch', { name: /Show coming soon drops on storefront/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'settings.save')?.payload).toEqual({ values: { section_upcoming_drop_on: 'TRUE' } }),
    );
  });

  it.each(['light', 'dark'] as const)('lists drops with their state in words, in %s mode', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([{ ...drop, sales: 41250 }, { ...drop, dropId: 'd0', name: 'Fall bread', ended: true, ordered: {} }])) });
    renderAt('/admin/drops', { colorScheme, accent: '#2255aa' });
    const open = await screen.findByRole('link', { name: 'Holiday pies' });
    expect(within(open).getByText('Open')).toBeInTheDocument();
    expect(within(open).getByText(/4 ordered/)).toBeInTheDocument();
    expect(within(open).getByText('Total sales $412.50')).toBeInTheDocument();
    const fall = screen.getByRole('link', { name: 'Fall bread' });
    expect(within(fall).getByText('Closed')).toBeInTheDocument();
    // An older shop script sends no sales, so the line stays hidden.
    expect(within(fall).queryByText(/Total sales/)).not.toBeInTheDocument();
    // Drops is a main tab now (NAV-DROPS-01), with no way back to Settings.
    expect(screen.getByRole('heading', { level: 1, name: 'Drops' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to Settings' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New drop' })).toHaveAttribute('href', '/admin/drops/new');
    expect(screen.getByText(/Review each order in Requests, then send its invoice/)).toBeInTheDocument();
  });

  it('says when there are no drops yet, and asks for a script update when drops are unknown', async () => {
    stubShop({ 'drops.list': ok(list([])) });
    const { unmount } = renderAt('/admin/drops');
    expect(await screen.findByText(/No drops yet/)).toBeInTheDocument();
    expect(screen.getByText(/customers pay after you review their order and send an invoice/)).toBeInTheDocument();
    unmount();
    stubShop({ 'drops.list': fail('NOT_FOUND', 'Unknown action') });
    renderAt('/admin/drops');
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('creates a drop with a good and its limits, offering only goods with a set price', async () => {
    let newId = '';
    const added = () => list(newId ? [{ ...drop, dropId: newId }] : []);
    const shop = stubShop({
      'drops.list': () => ok(added()),
      'goods.list': ok(goods),
      'drops.save': () => {
        newId = (sentRequests(shop).at(-1)?.payload as { dropId: string }).dropId;
        return ok(added());
      },
    });
    renderAt('/admin/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Holiday pies');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Add at least one good.')).toBeInTheDocument();
    await openGoodsPicker(userEvent, 'Add goods');
    expect(offeredGoods()).toEqual(['Apple pie']);
    await closeGoodsPicker(userEvent);
    await addGoods(userEvent, ['Apple pie']);
    await userEvent.type(screen.getByRole('textbox', { name: 'Most' }), '2');
    await userEvent.click(screen.getByRole('switch', { name: /Feature it/ }));
    expect(screen.getByText('Save the drop first, then you can add a photo.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    // It opens as the new drop right away, with an ID made on this device (D-215), so the photo can be added.
    expect(await screen.findByText('Add photo')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).some((r) => r.action === 'drops.save')).toBe(true));
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({
      dropId: expect.stringMatching(/^drop_[a-z0-9]{10}$/),
      isNew: true,
      name: 'Holiday pies',
      opensOn: '2026-11-30',
      closesOn: '2026-12-06',
      pickupDate: '2026-12-07',
      goods: [{ goodId: 'g1', minQty: null, maxQty: 2, qty: null, featured: true }],
      ended: false,
    });
  });

  it('ends an open drop after asking', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/drop?id=d1&tab=details');
    await userEvent.click(await screen.findByRole('button', { name: 'End drop now' }));
    await userEvent.click(await screen.findByRole('button', { name: 'End drop' }));
    expect(await screen.findByText('Drop ended')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', ended: true }));
  });

  it('reopens a drop ended early when its close date moves, or with Reopen drop', async () => {
    const ended = { ...drop, ended: true };
    let shop = stubShop({ 'drops.list': ok(list([ended])), 'goods.list': ok(goods), 'drops.save': ok(list([drop])) });
    const { unmount } = renderAt('/admin/drop?id=d1&tab=details');
    expect(await screen.findByText(/You ended this drop early/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End drop now' })).not.toBeInTheDocument();
    const close = screen.getByLabelText('Orders close');
    await userEvent.clear(close);
    await userEvent.type(close, '2026-12-06');
    await userEvent.click(screen.getAllByRole('button', { name: 'Save drop' })[0]!);
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ closesOn: '2026-12-06', ended: false }));
    unmount();

    saveQueue.clear(SHOP);
    notifications.clean();
    shop = stubShop({ 'drops.list': ok(list([ended])), 'goods.list': ok(goods), 'drops.save': ok(list([drop])) });
    renderAt('/admin/drop?id=d1&tab=details');
    await userEvent.click(await screen.findByRole('button', { name: 'Reopen drop' }));
    expect(await screen.findByText('Drop reopened')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', ended: false }));
  });

  it('adds, replaces and removes a saved drop’s photo (DR-01)', async () => {
    const withPhoto = list([{ ...drop, photoUrl: 'https://lh3.googleusercontent.com/d/abc' }]);
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.uploadPhoto': ok(withPhoto), 'drops.removePhoto': ok(list()) });
    const user = userEvent.setup();
    const { container, unmount } = renderAt('/admin/drop?id=d1&tab=details');
    expect(await screen.findByRole('button', { name: 'Add photo' })).toBeInTheDocument();
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'pie.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('img', { name: 'New photo for Holiday pies' })).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.uploadPhoto')?.payload).toEqual({ dropId: 'd1', image: '/9j/AAAA' }));
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toEqual([]));
    // Until the reload brings the saved photo, the new one stays on screen.
    expect(screen.getByRole('img', { name: 'New photo for Holiday pies' })).toBeInTheDocument();
    unmount();
    stubShop({ 'drops.list': ok(withPhoto), 'goods.list': ok(goods), 'drops.removePhoto': ok(list()) });
    renderAt('/admin/drop?id=d1&tab=details');
    expect(await screen.findByRole('img', { name: 'Photo for Holiday pies' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove photo' }));
    expect(await screen.findByText('Photo removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeInTheDocument();
  });

  it('lists an overlap the shop refuses with the changes that didn’t save (DR-01, D-134)', async () => {
    const message = 'These dates overlap “Fall bread”. Run one drop at a time: open this one after that drop’s pickup day.';
    stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': fail('CONFLICT', message) });
    renderAt('/admin/drop?id=d1&tab=details');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), '!');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() => expect(saveQueue.status(SHOP).failed).toMatchObject([{ action: 'drops.save', message }]));
  });

  it('saves changes to a drop while offline and holds them to send later', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods) });
    renderAt('/admin/drop?id=d1&tab=details');
    const name = await screen.findByRole('textbox', { name: /^Name/ });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await userEvent.type(name, ' two');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'drops.save', items: ['drops:d1'] }]);
    expect(sentRequests(shop).some((r) => r.action === 'drops.save')).toBe(false);
  });
});

describe('Deleting drops and the Past tab (DROP-DELETE-01)', () => {
  const pastDrop = { ...drop, dropId: 'd0', name: 'Fall bread', pickupDate: '2026-10-10', opensOn: '2026-10-01', closesOn: '2026-10-08', ordered: {} };

  it.each(['light', 'dark'] as const)('shows current and upcoming drops first, and past drops on their own tab, in %s mode', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([drop, pastDrop])) });
    renderAt('/admin/drops', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('link', { name: 'Holiday pies' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fall bread' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Past (1)' }));
    expect(await screen.findByRole('link', { name: 'Fall bread' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Holiday pies' })).not.toBeInTheDocument();
  });

  it('says when there are no current or upcoming drops', async () => {
    stubShop({ 'drops.list': ok(list([pastDrop])) });
    renderAt('/admin/drops');
    expect(await screen.findByText(/No current or upcoming drops/)).toBeInTheDocument();
  });

  it('deletes a drop after asking, then goes back to the Drops list', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.delete': ok(list([])) });
    renderAt('/admin/drop?id=d1&tab=details');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete drop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Holiday pies?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete drop' }));
    expect(await screen.findByText('Holiday pies deleted')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.delete')?.payload).toEqual({ dropId: 'd1' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Drops' })).toBeInTheDocument();
  });

  it('explains why a drop with orders can’t be deleted', async () => {
    const message = 'Holiday pies has 1 order that isn’t canceled. Cancel it first, or end the drop instead.';
    stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.delete': fail('CONFLICT', message) });
    renderAt('/admin/drop?id=d1&tab=details');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete drop' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete drop' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});

describe('Drop colors in the editor (DR-02)', () => {
  it('loads the color choices only when the switch is on, and saves them', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/drop?id=d1&tab=details');
    const colorSwitch = await screen.findByRole('switch', { name: /Use special colors for this drop/ });
    expect(colorSwitch).not.toBeChecked();
    expect(screen.queryByRole('textbox', { name: /^Accent color/ })).not.toBeInTheDocument();
    await userEvent.click(colorSwitch);
    expect(await screen.findByRole('textbox', { name: /^Accent color/ })).toHaveValue('#A4462A');
    await userEvent.click(screen.getByRole('button', { name: 'Use Walnut' }));
    await userEvent.click(screen.getByRole('button', { name: 'Use the None tint' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({
        dropId: 'd1',
        colors: { accent: '#7A4A2B', tint: 'none', exactLight: false, exactDark: false },
      }),
    );
  });

  it('goes back to the shop’s own colors when the switch is turned off', async () => {
    const colored = { ...drop, colors: { accent: '#2A6F4E', tint: 'none' as const, exactLight: false, exactDark: true, secondary: 'none' } };
    const shop = stubShop({ 'drops.list': ok(list([colored])), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/drop?id=d1&tab=details');
    expect(await screen.findByRole('textbox', { name: /^Accent color/ })).toHaveValue('#2A6F4E');
    await userEvent.click(screen.getByRole('switch', { name: /Use special colors for this drop/ }));
    expect(screen.queryByRole('textbox', { name: /^Accent color/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', colors: null }));
  });
});

describe('Drop hero icons in the editor (SF-HEROICONS-01)', () => {
  it.each(['light', 'dark'] as const)('shows the icon picker only when the switch is on, and saves the picks (%s mode)', async (colorScheme) => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/drop?id=d1&tab=details', { colorScheme });
    const iconSwitch = await screen.findByRole('switch', { name: /Use special hero icons for this drop/ });
    expect(iconSwitch).not.toBeChecked();
    expect(screen.queryByRole('combobox', { name: 'Left icon' })).not.toBeInTheDocument();
    await userEvent.click(iconSwitch);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Left icon' }), 'Jack-o’-lantern');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Right icon' }), 'Jack-o’-lantern');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({
        dropId: 'd1',
        heroIcons: ['pumpkin-scary', 'wheat', 'pumpkin-scary'],
      }),
    );
  });
});

describe('Test mode on the Drops page (TEST-01)', () => {
  const CODE = 'c'.repeat(32);

  it.each(['light', 'dark'] as const)('marks test drops and shows the test link to copy (%s)', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([{ ...drop, test: true }])), 'settings.get': ok(shopSettings({ test_link_code: CODE })) });
    renderAt('/admin/drops', { colorScheme });
    expect(await screen.findByText('Test')).toBeInTheDocument();
    expect(await screen.findByText(new RegExp(`#/\\?test=${CODE}$`))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy test link' })).toBeInTheDocument();
  });

  it('makes a test link, and a new one only after asking', async () => {
    const NEW = 'n'.repeat(32);
    const codes = [CODE, NEW];
    stubShop({
      'drops.list': ok(list()),
      'settings.get': ok(shopSettings({})),
      'settings.newTestLink': () => ok(shopSettings({ test_link_code: codes.shift() ?? '' })),
    });
    renderAt('/admin/drops');
    await userEvent.click(await screen.findByRole('button', { name: 'Make a test link' }));
    expect(await screen.findByText(new RegExp(`test=${CODE}$`))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Make a new link' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make a new link' }));
    expect(await screen.findByText(new RegExp(`test=${NEW}$`))).toBeInTheDocument();
  });

  it('saves the Test drop switch', async () => {
    let newId = '';
    const added = () => list(newId ? [{ ...drop, dropId: newId }] : []);
    const shop = stubShop({
      'drops.list': () => ok(added()),
      'goods.list': ok(goods),
      'drops.save': () => {
        newId = (sentRequests(shop).at(-1)?.payload as { dropId: string }).dropId;
        return ok(added());
      },
    });
    renderAt('/admin/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Trial run');
    await addGoods(userEvent, ['Apple pie']);
    await userEvent.click(screen.getByRole('switch', { name: /Test drop/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ name: 'Trial run', test: true });
  });

  it('saves “Hide farmstand while this drop is open”, off by default (SF-DROP-FARMSTAND-01)', async () => {
    let newId = '';
    const added = () => list(newId ? [{ ...drop, dropId: newId }] : []);
    const shop = stubShop({
      'drops.list': () => ok(added()),
      'goods.list': ok(goods),
      'drops.save': () => {
        newId = (sentRequests(shop).at(-1)?.payload as { dropId: string }).dropId;
        return ok(added());
      },
    });
    renderAt('/admin/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Holiday');
    await addGoods(userEvent, ['Apple pie']);
    const hide = screen.getByRole('switch', { name: /Hide farmstand while this drop is open/ });
    expect(hide).not.toBeChecked();
    await userEvent.click(hide);
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ name: 'Holiday', hideFarmstand: true });
  });
});

describe('Drop page and Drops list (NAV-DROPS-01, ADMIN-ORDERS-02)', () => {
  it.each(['light', 'dark'] as const)('opens a drop on its details, with a link to its orders, in %s mode', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([{ ...drop, sales: 0 }])), 'goods.list': ok(goods), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/drop?id=d1', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('textbox', { name: /^Name/ })).toHaveValue('Holiday pies');
    expect(screen.getByText('Pickup Mon, Dec 7')).toBeInTheDocument();
    expect(screen.getByText(/4 ordered/)).toBeInTheDocument();
    const sales = screen.getByRole('group', { name: 'Total sales' });
    expect(within(sales).getByText('$0.00')).toBeInTheDocument();
    expect(within(sales).getByText('Based on recorded payments, less refunds')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See orders' })).toHaveAttribute('href', '/admin/orders?drop=d1');
    expect(screen.queryByRole('radio', { name: 'Bake & print' })).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('shows the drop page address to copy, but not for a test drop (SITE-02, %s mode)', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([{ ...drop, slug: 'holiday-pies-2026', sales: 0 }])), 'goods.list': ok(goods), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/drop?id=d1', { colorScheme });
    const page = await screen.findByRole('group', { name: 'Drop page' });
    expect(within(page).getByText(`${window.location.origin}/drops/holiday-pies-2026`)).toBeInTheDocument();
    expect(within(page).getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('saves a page address the baker types, and stops one another drop already uses (SITE-02)', async () => {
    const other = { ...drop, dropId: 'd2', name: 'Fall pies', pickupDate: '2026-10-01', slug: 'fall-pies', sales: 0 };
    const shop = stubShop({ 'drops.list': ok(list([{ ...drop, slug: 'holiday-pies-2026', sales: 0 }, other])), 'goods.list': ok(goods), 'settings.get': ok(shopSettings({})), 'drops.save': ok(list()) });
    renderAt('/admin/drop?id=d1');
    const address = await screen.findByRole('textbox', { name: /^Page address/ });
    expect(address).toHaveValue('holiday-pies-2026');
    await userEvent.clear(address);
    await userEvent.type(address, 'fall-pies');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Another drop already uses that page address. Choose a different one.')).toBeInTheDocument();
    await userEvent.clear(address);
    await userEvent.type(address, 'Holiday-2026');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ slug: 'holiday-2026' }));
  });

  it('turns ended drop pages off from the Drops page, sending their links home (SITE-02)', async () => {
    const shop = stubShop({ 'drops.list': ok(list([drop])), 'settings.get': ok(shopSettings({})), 'settings.save': ok(shopSettings({})) });
    renderAt('/admin/drops');
    const toggle = await screen.findByRole('switch', { name: /Keep ended drop pages up/ });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'settings.save')?.payload).toEqual({ values: { ended_drop_pages_on: 'FALSE' } }),
    );
  });

  it('leaves the drop page address off a test drop (SITE-02)', async () => {
    stubShop({ 'drops.list': ok(list([{ ...drop, slug: 'holiday-pies-2026', test: true, sales: 0 }])), 'goods.list': ok(goods), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/drop?id=d1');
    expect(await screen.findByRole('textbox', { name: /^Name/ })).toHaveValue('Holiday pies');
    expect(screen.queryByRole('group', { name: 'Drop page' })).toBeNull();
  });

  it('says so when the drop is gone, with a way back', async () => {
    stubShop({ 'drops.list': ok(list()) });
    renderAt('/admin/drop?id=gone');
    expect(await screen.findByRole('heading', { level: 1, name: 'Drop not found' })).toBeInTheDocument();
    expect(screen.getByText('This drop isn’t in your Sheet anymore.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Drops/ })).toHaveAttribute('href', '/admin/drops');
  });

  it('lists drops with a thumbnail, and no order search', async () => {
    stubShop({ 'drops.list': ok(list()), 'settings.get': ok(shopSettings({})) });
    renderAt('/admin/drops');
    const card = await screen.findByRole('link', { name: 'Holiday pies' });
    expect(card.querySelector('[data-drop-thumbnail]')).not.toBeNull();
    expect(screen.queryByRole('searchbox', { name: 'Find an order' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Orders without a drop' })).not.toBeInTheDocument();
  });
});
