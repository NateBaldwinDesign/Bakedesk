import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, SESSION_TOKEN, sentRequests, stubShop } from '../../../tests/fakeShop';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { GoodEditorScreen } from './GoodEditorScreen';
import { GoodsScreen } from './GoodsScreen';
import { PhotoCheckScreen } from './PhotoCheckScreen';

vi.mock('./photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./photo')>()),
  shrinkPhoto: vi.fn(async () => '/9j/AAAA'),
}));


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
  imageFileId: '',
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
          <Route path="/admin/goods/photo-check" element={<PhotoCheckScreen />} />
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

const FILE_ID = 'f'.repeat(33);
const photo = () => new File(['x'], 'cake.jpg', { type: 'image/jpeg' });

describe('GoodPhoto', () => {
  it('asks to save a new good before adding a photo', async () => {
    stubShop({ 'goods.list': ok(data([])) });
    renderAt('/admin/goods/new');
    expect(await screen.findByText('Save the good first, then you can add a photo.')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('adds a photo and shows it (%s)', async (colorScheme) => {
    const withPhoto = data([good({ imageUrl: `https://drive.google.com/thumbnail?id=${FILE_ID}&sz=w1000`, imageFileId: FILE_ID })]);
    const shop = stubShop({ 'goods.list': ok(twoGoods), 'goods.uploadImage': ok({ ...withPhoto, goodId: 'g1' }) });
    const { container } = renderAt('/admin/goods/g1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByText('No photo yet.')).toBeInTheDocument();
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, photo());
    expect(await screen.findByRole('img', { name: 'Photo of Sourdough' }, { timeout: 4000 })).toBeInTheDocument();
    expect(await screen.findByText('Photo saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Test photo links' })).toHaveAttribute('href', '/admin/goods/photo-check');
    expect(sentRequests(shop).find((request) => request.action === 'goods.uploadImage')?.payload).toEqual({ goodId: 'g1', image: '/9j/AAAA' });
  });

  it('shows the shop’s refusal when the photo can’t be saved', async () => {
    stubShop({ 'goods.list': ok(twoGoods), 'goods.uploadImage': fail('BAD_REQUEST', 'That photo is too big. Try a smaller one.') });
    const { container } = renderAt('/admin/goods/g1');
    const user = userEvent.setup();

    await screen.findByText('No photo yet.');
    await user.upload(container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement, photo());
    expect(await screen.findByText('That photo is too big. Try a smaller one.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('Couldn’t save the photo')).toBeInTheDocument();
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
