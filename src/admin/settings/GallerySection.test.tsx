import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { closeGoodsPicker, offeredGoods, openGoodsPicker, pickGood } from '../../../tests/goodsPicker';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { GalleryItem } from '../../logic/galleryContracts';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { GallerySection } from './GallerySection';
import { shrinkPhoto } from '../../components/photo';

const SHOP = `AKfycb${'g'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();
const JPEG = '/9j/AAAA';
vi.mock('../../components/photo', async (original) => ({
  ...(await original<typeof import('../../components/photo')>()),
  shrinkPhoto: vi.fn(async () => JPEG),
}));

const item = (n: number, changes: Partial<GalleryItem> = {}): GalleryItem => ({
  galleryId: `p${n}`, goodId: `g${n}`, goodName: `Loaf ${n}`, imageUrl: `https://example.com/${n}.jpg`, ownPhoto: true, ...changes,
});

const good = (changes: Partial<GoodRecord>): GoodRecord => ({
  addOnIds: [], kind: 'good',
  goodId: 'g1', name: 'Sourdough', categoryId: '', status: 'Active', sellable: true, priceType: 'fixed', price: 1250, unitLabel: 'loaf',
  piecesPerUnit: null, minQty: null, maxQty: null, qtyStep: null, availableDates: [], availableWeekdays: [], stockMode: 'none', stock: null,
  description: '', allergens: '', internalNotes: '', instantInvoice: false, allowInspirationPhotos: false, featured: false, sort: 1,
  imageUrl: 'https://example.com/sourdough.jpg', imageFileId: 'f1', recipeDocId: '', recipeUrl: '', yieldQty: null, yieldUnit: '',
  tagIds: [], showIngredients: false, ...changes,
});
const goods = (list: GoodRecord[]): GoodsData => ({ goods: list, ingredients: [], boxContents: [], categories: [], tags: [] });

const renderSection = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(<GallerySection shopId={SHOP} />, options);

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Gallery in Storefront content (SF-R03)', () => {
  it.each(['light', 'dark'] as const)('uploads a standalone photo with its caption without selecting a good (%s mode)', async (colorScheme) => {
    const mock = stubShop({
      'gallery.list': ok({ items: [] }),
      'goods.list': ok(goods([])),
      'gallery.add': ok({ items: [item(1, { goodId: '', goodName: 'Our farm', ownPhoto: false })] }),
    });
    renderSection({ colorScheme, accent: '#2255aa' });
    await userEvent.click(await screen.findByRole('button', { name: 'Add a photo' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a gallery photo' });
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Upload a photo not tied to a good' }));
    expect(within(sheet).queryByRole('combobox', { name: /^Good/ })).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Please add a caption.');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Caption' }), 'Our farm');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Please choose a photo to upload.');
    const upload = sheet.querySelector('input[type="file"]');
    if (!(upload instanceof HTMLInputElement)) throw new Error('Photo upload input is missing');
    const file = new File(['photo'], 'farm.jpg', { type: 'image/jpeg' });
    await userEvent.upload(upload, file);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(await screen.findByLabelText('Gallery photo: Our farm')).toBeInTheDocument();
    expect(shrinkPhoto).toHaveBeenCalledWith(file);
    expect(sentRequests(mock).find((r) => r.action === 'gallery.add')?.payload).toEqual({ goodId: '', caption: 'Our farm', image: JPEG });
    expect(screen.queryByText('Hidden: not on your menu')).toBeNull();
  });

  it('counts standalone photos toward the gallery minimum and keeps their remove and reorder controls', async () => {
    stubShop({ 'gallery.list': ok({ items: [1, 2, 3].map((n) => item(n, { goodId: '', goodName: `Farm photo ${n}`, ownPhoto: false })) }) });
    renderSection();
    expect(await screen.findByLabelText('Gallery photo: Farm photo 1')).toBeInTheDocument();
    expect(screen.queryByText(/Not shown yet/)).toBeNull();
    expect(screen.queryByText('Hidden: not on your menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Move Farm photo 1 down' })).toBeEnabled();
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(3);
  });

  it('keeps the standalone upload form open with its caption when the save fails', async () => {
    stubShop({ 'gallery.list': ok({ items: [] }), 'goods.list': ok(goods([])), 'gallery.add': fail('SERVER', 'Could not save the photo.') });
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a photo' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a gallery photo' });
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Upload a photo not tied to a good' }));
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Caption' }), 'Our farm');
    const upload = sheet.querySelector('input[type="file"]');
    if (!(upload instanceof HTMLInputElement)) throw new Error('Photo upload input is missing');
    await userEvent.upload(upload, new File(['photo'], 'farm.jpg', { type: 'image/jpeg' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Could not save the photo.');
    expect(within(sheet).getByRole('textbox', { name: 'Caption' })).toHaveValue('Our farm');
    expect(within(sheet).getByRole('button', { name: 'Add photo' })).toBeEnabled();
  });

  it.each(['light', 'dark'] as const)('lists the photos in order and moves one, in %s mode', async (colorScheme) => {
    const mock = stubShop({
      'gallery.list': ok({ items: [item(1), item(2, { goodName: LONG }), item(3, { goodName: '' })] }),
      'gallery.reorder': ok({ items: [item(2), item(1), item(3)] }),
    });
    renderSection({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByLabelText('Gallery photo: Loaf 1')).toBeInTheDocument();
    expect(screen.getByLabelText(`Gallery photo: ${LONG}`)).toBeInTheDocument();
    expect(screen.getByText('Hidden: not on your menu')).toBeInTheDocument();
    expect(screen.getByText(/add 1 more to show the gallery/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move Loaf 1 down' }));
    expect(screen.getAllByRole('listitem').map((card) => card.getAttribute('aria-label'))).toEqual([
      `Gallery photo: ${LONG}`,
      'Gallery photo: Loaf 1',
      'Gallery photo: A good that’s no longer on your menu',
    ]);
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === 'gallery.reorder')?.payload).toEqual({ galleryIds: ['p2', 'p1', 'p3'] }));
  });

  it('removes a photo', async () => {
    const mock = stubShop({ 'gallery.list': ok({ items: [item(1)] }), 'gallery.remove': ok({ items: [] }) });
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(await screen.findByText(/No photos yet/)).toBeInTheDocument();
    expect(sentRequests(mock).find((r) => r.action === 'gallery.remove')?.payload).toEqual({ galleryId: 'p1' });
  });

  it('adds a photo using the good’s own photo, and only offers Active goods', async () => {
    const mock = stubShop({
      'gallery.list': ok({ items: [] }),
      'goods.list': ok(goods([good({}), good({ goodId: 'g9', name: 'Old scone', status: 'Archived' })])),
      'gallery.add': ok({ items: [item(1, { goodId: 'g1', goodName: 'Sourdough' })] }),
    });
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a photo' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a gallery photo' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Please pick a good.');
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Good: Pick a good' })).toBeEnabled());
    await openGoodsPicker(userEvent, 'Good');
    expect(offeredGoods()).toEqual(['Sourdough']);
    await closeGoodsPicker(userEvent);
    await pickGood(userEvent, 'Good', 'Sourdough');
    expect(within(sheet).getByRole('button', { name: 'Good: Sourdough' })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add photo' }));
    expect(await screen.findByLabelText('Gallery photo: Sourdough')).toBeInTheDocument();
    expect(sentRequests(mock).find((r) => r.action === 'gallery.add')?.payload).toEqual({ goodId: 'g1', image: '' });
  });

  it('stops adding at 6 photos', async () => {
    stubShop({ 'gallery.list': ok({ items: [1, 2, 3, 4, 5, 6].map((n) => item(n)) }) });
    renderSection();
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeDisabled();
    expect(screen.getByText(/The gallery is full/)).toBeInTheDocument();
  });

  it('shows loading, then asks to update an old shop script', async () => {
    stubShop({ 'gallery.list': fail('NOT_FOUND', 'Unknown action: gallery.list') });
    renderSection();
    expect(screen.getByLabelText('Loading your gallery')).toBeInTheDocument();
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('waits to add or remove photos while offline, but still moves them (D-134)', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const mock = stubShop({ 'gallery.list': ok({ items: [item(1), item(2)] }) });
    renderSection();
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Remove' })[0]).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move Loaf 2 up' }));
    expect(await screen.findByText('Order saved')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveAccessibleName('Gallery photo: Loaf 2');
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'gallery.reorder', payload: { galleryIds: ['p2', 'p1'] } });
    expect(sentRequests(mock).some((r) => r.action === 'gallery.reorder')).toBe(false);
  });
});
