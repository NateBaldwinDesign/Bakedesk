import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { DropsListData } from '../../logic/dropContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { DropEditorScreen } from './DropEditorScreen';
import { DropsScreen } from './DropsScreen';

vi.mock('../../components/photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../components/photo')>()),
  shrinkPhoto: vi.fn(async () => '/9j/AAAA'),
}));

const SHOP = `AKfycb${'d'.repeat(60)}`;

const good = (changes: Partial<GoodRecord> = {}): GoodRecord => ({
  kind: 'good',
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
          <Route path="/admin/schedule/drops" element={<DropsScreen />} />
          <Route path="/admin/schedule/drops/new" element={<DropEditorScreen />} />
          <Route path="/admin/schedule/drop" element={<DropEditorScreen />} />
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
  it('shows or hides coming soon drops on the storefront from the Drops page (VIS-01)', async () => {
    const shop = stubShop({
      'drops.list': ok(list([drop])),
      'settings.get': ok(shopSettings({ section_upcoming_drop_on: 'FALSE' })),
      'settings.save': ok(shopSettings({})),
    });
    renderAt('/admin/schedule/drops');
    const toggle = await screen.findByRole('switch', { name: /Show coming soon drops on storefront/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'settings.save')?.payload).toEqual({ values: { section_upcoming_drop_on: 'TRUE' } }),
    );
  });

  it.each(['light', 'dark'] as const)('lists drops with their state in words, in %s mode', async (colorScheme) => {
    stubShop({ 'drops.list': ok(list([drop, { ...drop, dropId: 'd0', name: 'Fall bread', ended: true, ordered: {} }])) });
    renderAt('/admin/schedule/drops', { colorScheme, accent: '#2255aa' });
    const open = await screen.findByRole('link', { name: 'Holiday pies' });
    expect(within(open).getByText('Open')).toBeInTheDocument();
    expect(within(open).getByText(/4 ordered/)).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Fall bread' })).getByText('Closed')).toBeInTheDocument();
    // Drops is a page of Schedule now (SC-01), with Schedule's page switch instead of a way back to Settings.
    expect(screen.getByRole('heading', { level: 1, name: 'Schedule' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Drops' })).toBeChecked();
    expect(screen.queryByRole('link', { name: 'Back to Settings' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New drop' })).toHaveAttribute('href', '/admin/schedule/drops/new');
    expect(screen.getByText(/Review each order in Requests, then send its invoice/)).toBeInTheDocument();
  });

  it('says when there are no drops yet, and asks for a script update when drops are unknown', async () => {
    stubShop({ 'drops.list': ok(list([])) });
    const { unmount } = renderAt('/admin/schedule/drops');
    expect(await screen.findByText(/No drops yet/)).toBeInTheDocument();
    expect(screen.getByText(/customers pay after you review their order and send an invoice/)).toBeInTheDocument();
    unmount();
    stubShop({ 'drops.list': fail('NOT_FOUND', 'Unknown action') });
    renderAt('/admin/schedule/drops');
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('creates a drop with a good and its limits, offering only goods with a set price', async () => {
    const shop = stubShop({ 'drops.list': ok(list([])), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/schedule/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Holiday pies');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Add at least one good.')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: /^Add a good/ });
    expect(within(picker).queryByRole('option', { name: 'Custom cake' })).not.toBeInTheDocument();
    await userEvent.selectOptions(picker, 'g1');
    await userEvent.type(screen.getByRole('textbox', { name: 'Most' }), '2');
    await userEvent.click(screen.getByRole('switch', { name: /Feature it/ }));
    expect(screen.getByText('Save the drop first, then you can add a photo.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({
      dropId: '',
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
    renderAt('/admin/schedule/drop?id=d1');
    await userEvent.click(await screen.findByRole('button', { name: 'End drop now' }));
    await userEvent.click(await screen.findByRole('button', { name: 'End drop' }));
    expect(await screen.findByText('Drop ended')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', ended: true }));
  });

  it('reopens a drop ended early when its close date moves, or with Reopen drop', async () => {
    const ended = { ...drop, ended: true };
    let shop = stubShop({ 'drops.list': ok(list([ended])), 'goods.list': ok(goods), 'drops.save': ok(list([drop])) });
    const { unmount } = renderAt('/admin/schedule/drop?id=d1');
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
    renderAt('/admin/schedule/drop?id=d1');
    await userEvent.click(await screen.findByRole('button', { name: 'Reopen drop' }));
    expect(await screen.findByText('Drop reopened')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ dropId: 'd1', ended: false }));
  });

  it('adds, replaces and removes a saved drop’s photo (DR-01)', async () => {
    const withPhoto = list([{ ...drop, photoUrl: 'https://lh3.googleusercontent.com/d/abc' }]);
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.uploadPhoto': ok(withPhoto), 'drops.removePhoto': ok(list()) });
    const user = userEvent.setup();
    const { container } = renderAt('/admin/schedule/drop?id=d1');
    expect(await screen.findByRole('button', { name: 'Add photo' })).toBeInTheDocument();
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'pie.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('img', { name: 'Photo for Holiday pies' })).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.uploadPhoto')?.payload).toEqual({ dropId: 'd1', image: '/9j/AAAA' });
    await user.click(screen.getByRole('button', { name: 'Remove photo' }));
    expect(await screen.findByText('Photo removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeInTheDocument();
  });

  it('lists an overlap the shop refuses with the changes that didn’t save (DR-01, D-134)', async () => {
    const message = 'These dates overlap “Fall bread”. Run one drop at a time: open this one after that drop’s pickup day.';
    stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': fail('CONFLICT', message) });
    renderAt('/admin/schedule/drop?id=d1');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), '!');
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    await waitFor(() => expect(saveQueue.status(SHOP).failed).toMatchObject([{ action: 'drops.save', message }]));
  });

  it('saves changes to a drop while offline and holds them to send later', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods) });
    renderAt('/admin/schedule/drop?id=d1');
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

describe('Drop colors in the editor (DR-02)', () => {
  it('loads the color choices only when the switch is on, and saves them', async () => {
    const shop = stubShop({ 'drops.list': ok(list()), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/schedule/drop?id=d1');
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
    renderAt('/admin/schedule/drop?id=d1');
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
    renderAt('/admin/schedule/drop?id=d1', { colorScheme });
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
    renderAt('/admin/schedule/drops', { colorScheme });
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
    renderAt('/admin/schedule/drops');
    await userEvent.click(await screen.findByRole('button', { name: 'Make a test link' }));
    expect(await screen.findByText(new RegExp(`test=${CODE}$`))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Make a new link' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make a new link' }));
    expect(await screen.findByText(new RegExp(`test=${NEW}$`))).toBeInTheDocument();
  });

  it('saves the Test drop switch', async () => {
    const shop = stubShop({ 'drops.list': ok(list([])), 'goods.list': ok(goods), 'drops.save': ok(list()) });
    renderAt('/admin/schedule/drops/new');
    await userEvent.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Trial run');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /^Add a good/ }), 'g1');
    await userEvent.click(screen.getByRole('switch', { name: /Test drop/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save drop' }));
    expect(await screen.findByText('Drop saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'drops.save')?.payload).toMatchObject({ name: 'Trial run', test: true });
  });
});
