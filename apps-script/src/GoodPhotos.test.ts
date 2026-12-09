import { describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsDataSchema, goodsSaveDataSchema, MAX_PHOTO_BYTES } from '../../src/logic/goodsContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);

async function shopWithGood() {
  const shop = await signedInShop();
  const reply = shop.call('goods.save', { good: { name: 'Lemon Tart!', priceType: 'variable' } });
  const { goodId } = goodsSaveDataSchema.parse((reply as { data: unknown }).data);
  const setting = (key: string) => shop.env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
  const goodRow = () => shop.env.tabs.readRows('Goods').find((row) => row.good_id === goodId) ?? {};
  return { ...shop, goodId, setting, goodRow };
}

describe('goods.uploadImage (P3-T01 part 2)', () => {
  it('makes Goods/{good}/Photos, saves a link-shared photo there and records it on the good (D-120)', async () => {
    const { env, call, goodId, setting, goodRow } = await shopWithGood();
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    const reply = call('goods.uploadImage', { goodId, image: JPEG });
    expect(errorText(reply)).toBe('');
    const data = goodsSaveDataSchema.parse((reply as { data: unknown }).data);

    const root = env.files.get(setting('drive_root_id'));
    expect(root).toMatchObject({ name: 'BakeDesk - Your shop', parentId: null, folder: true, linkShared: false });
    expect(env.files.get(setting('drive_goods_id'))).toMatchObject({ name: 'Goods', folder: true, parentId: setting('drive_root_id') });
    expect(env.files.get(goodRow().folder_id ?? '')).toMatchObject({ name: 'Lemon Tart!', folder: true, parentId: setting('drive_goods_id') });
    expect(env.files.get(goodRow().photos_folder_id ?? '')).toMatchObject({ name: 'Photos', folder: true, parentId: goodRow().folder_id });

    const fileId = goodRow().image_file_id ?? '';
    expect(env.files.get(fileId)).toMatchObject({
      name: `lemon-tart-${goodId}.jpg`,
      parentId: goodRow().photos_folder_id,
      linkShared: true,
    });
    expect(goodRow().image_url).toBe(`https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`);
    expect(data.goods.find((good) => good.goodId === goodId)).toMatchObject({ imageFileId: fileId, imageUrl: goodRow().image_url });
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
  });

    describe('multiple item photos (GOOD-PHOTOS-01)', () => {
      it.each(['good', 'box', 'addon'])('adds six photos to a %s without replacing any and keeps the first cover', async (kind) => {
        const { env, call, goodId, goodRow } = await shopWithGood();
        env.tabs.updateCells('Goods', 0, { kind });
        for (let index = 0; index < 6; index += 1) {
          expect(errorText(call('goods.addImage', { goodId, image: JPEG }))).toBe('');
        }
        const saved = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
        const images = saved.goods[0]?.images ?? [];
        expect(images).toHaveLength(6);
        expect(goodRow().image_file_id).toBe(images[0]?.fileId);
        expect(goodRow().image_url).toBe(images[0]?.url);
        expect(images.every((image) => env.files.get(image.fileId)?.trashed === false)).toBe(true);
        const filesBefore = env.files.size;
        expect(errorText(call('goods.addImage', { goodId, image: JPEG }))).toMatch(/BAD_REQUEST: .*6 photos/);
        expect(env.files.size).toBe(filesBefore);
        expect(saved.photoGallery).toBe(true);
      });

      it('reorders and removes cover, middle and last photos without trashing their Drive files', async () => {
        const { env, call, goodId, goodRow } = await shopWithGood();
        for (let index = 0; index < 3; index += 1) call('goods.addImage', { goodId, image: JPEG });
        const saved = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
        const images = saved.goods[0]?.images ?? [];
        const urls = images.map((image) => image.url);
        const reversed = [...urls].reverse();
        env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
        expect(errorText(call('goods.reorderImages', { goodId, urls: reversed, expected: urls }))).toBe('');
        expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
        expect(goodRow().image_url).toBe(reversed[0]);
        expect(errorText(call('goods.removeImage', { goodId, url: reversed[1], expected: reversed }))).toBe('');
        const remaining = [reversed[0], reversed[2]];
        expect(errorText(call('goods.removeImage', { goodId, url: remaining[0], expected: remaining }))).toBe('');
        expect(goodRow().image_url).toBe(remaining[1]);
        expect(errorText(call('goods.removeImage', { goodId, url: remaining[1], expected: [remaining[1]] }))).toBe('');
        expect(goodRow()).toMatchObject({ images_json: '[]', image_url: '', image_file_id: '' });
        expect(images.every((image) => env.files.get(image.fileId)?.trashed === false)).toBe(true);
      });

      it('keeps a legacy URL-only cover, and ordinary saves and legacy replacement preserve the extra photos', async () => {
        const { call, env, goodId, goodRow } = await shopWithGood();
        env.tabs.updateCells('Goods', 0, { image_url: 'https://example.com/old.jpg' });
        call('goods.addImage', { goodId, image: JPEG });
        call('goods.save', { good: { goodId, name: 'Renamed tart', priceType: 'variable' } });
        let saved = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
        const extra = saved.goods[0]?.images?.[1];
        expect(saved.goods[0]?.images?.[0]).toEqual({ fileId: '', url: 'https://example.com/old.jpg' });
        call('goods.uploadImage', { goodId, image: JPEG });
        saved = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
        expect(saved.goods[0]?.images).toHaveLength(2);
        expect(saved.goods[0]?.images?.[1]).toEqual(extra);
        expect(goodRow().image_url).toBe(saved.goods[0]?.images?.[0]?.url);
      });

      it('replaces the gallery cover without trashing an extra photo when legacy fields differ', async () => {
        const { call, env, goodId } = await shopWithGood();
        call('goods.addImage', { goodId, image: JPEG });
        call('goods.addImage', { goodId, image: JPEG });
        const saved = call('goods.list');
        if (!saved.ok) throw new Error(saved.error.message);
        const [cover, extra] = goodsDataSchema.parse(saved.data).goods[0]!.images!;
        env.tabs.updateCells('Goods', 0, { image_file_id: extra!.fileId, image_url: extra!.url });
        expect(errorText(call('goods.uploadImage', { goodId, image: JPEG }))).toBe('');
        expect(env.files.get(cover!.fileId)?.trashed).toBe(true);
        expect(env.files.get(extra!.fileId)?.trashed).toBe(false);
      });

      it('refuses stale, duplicate or foreign reorder/removal lists without changing the saved list', async () => {
        const { call, goodId, goodRow } = await shopWithGood();
        call('goods.addImage', { goodId, image: JPEG });
        const before = goodRow().images_json;
        const saved = goodsDataSchema.parse((call('goods.list') as { data: unknown }).data);
        const urls = saved.goods[0]?.images?.map((image) => image.url) ?? [];
        expect(errorText(call('goods.removeImage', { goodId, url: urls[0], expected: [] }))).toMatch(/^CONFLICT/);
        expect(errorText(call('goods.reorderImages', { goodId, urls: ['https://example.com/foreign.jpg'], expected: urls }))).toMatch(/^CONFLICT/);
        expect(errorText(call('goods.removeImage', { goodId, url: 'https://example.com/foreign.jpg', expected: urls }))).toMatch(/^CONFLICT/);
        expect(errorText(call('goods.reorderImages', { goodId, urls: [urls[0], urls[0]], expected: urls }))).toMatch(/^BAD_REQUEST/);
        expect(goodRow().images_json).toBe(before);
      });

      it('rechecks capacity after upload and cleans up only the unattached new file', async () => {
        const { call, env, goodId } = await shopWithGood();
        for (let index = 0; index < 5; index += 1) call('goods.addImage', { goodId, image: JPEG });
        const originalSave = env.drive.saveImage;
        const newFiles: string[] = [];
        vi.spyOn(env.drive, 'saveImage').mockImplementation((...args) => {
          const id = originalSave(...args);
          newFiles.push(id);
          // Another upload attaches the sixth photo while this upload is outside the lock.
          if (newFiles.length === 1) call('goods.addImage', { goodId, image: JPEG });
          return id;
        });
        expect(errorText(call('goods.addImage', { goodId, image: JPEG }))).toMatch(/6 photos/);
        expect(env.files.get(newFiles[0] ?? '')?.trashed).toBe(true);
        expect(env.files.get(newFiles[1] ?? '')?.trashed).toBe(false);
      });

      it('refuses damaged photo cells and anonymous writes', async () => {
        const { call, env, goodId } = await shopWithGood();
        env.tabs.updateCells('Goods', 0, { images_json: '{bad' });
        expect(errorText(call('goods.addImage', { goodId, image: JPEG }))).toMatch(/BAD_REQUEST: .*photo/i);
        const { handleRequest } = await import('./Main');
        for (const action of ['goods.addImage', 'goods.removeImage', 'goods.reorderImages']) {
          expect(errorText(handleRequest(JSON.stringify({ action, payload: { goodId } }), env))).toMatch(/^UNAUTHORIZED/);
        }
      });
    });
  it('reuses the folders and moves the old photo to the trash when a photo is replaced', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    call('goods.uploadImage', { goodId, image: JPEG });
    const first = goodRow().image_file_id ?? '';
    const folders = [...env.files.values()].filter((item) => item.folder).length;

    expect(errorText(call('goods.uploadImage', { goodId, image: JPEG }))).toBe('');
    expect(goodRow().image_file_id).not.toBe(first);
    expect(env.files.get(first)?.trashed).toBe(true);
    expect([...env.files.values()].filter((item) => item.folder)).toHaveLength(folders);
  });

  it('makes the folders again when the baker trashed them', async () => {
    const { env, call, goodId, setting, goodRow } = await shopWithGood();
    call('goods.uploadImage', { goodId, image: JPEG });
    const oldRoot = setting('drive_root_id');
    env.drive.trash(goodRow().folder_id ?? '');
    env.drive.trash(goodRow().photos_folder_id ?? '');
    env.drive.trash(setting('drive_goods_id'));
    env.drive.trash(oldRoot);

    expect(errorText(call('goods.uploadImage', { goodId, image: JPEG }))).toBe('');
    expect(setting('drive_root_id')).not.toBe(oldRoot);
    expect(env.drive.folderUsable(goodRow().photos_folder_id ?? '')).toBe(true);
    expect(env.files.get(goodRow().folder_id ?? '')?.parentId).toBe(setting('drive_goods_id'));
    expect(env.files.get(setting('drive_goods_id'))?.parentId).toBe(setting('drive_root_id'));
  });

  it('still saves the new photo when the old one can’t be trashed, and notes it in the Log tab', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    env.tabs.updateCells('Goods', 0, { image_file_id: 'pasted_by_the_baker_000000' });

    expect(errorText(call('goods.uploadImage', { goodId, image: JPEG }))).toBe('');
    expect(goodRow().image_file_id).not.toBe('pasted_by_the_baker_000000');
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/old photo/);
  });

  it('refuses photos that aren’t JPEG, are too big, or belong to no good, and anonymous callers', async () => {
    const { env, call, goodId } = await shopWithGood();
    expect(errorText(call('goods.uploadImage', { goodId, image: 'iVBORw0KGgo=' }))).toMatch(/^BAD_REQUEST: .*JPEG/);
    const huge = `/9j/${'A'.repeat(Math.ceil(MAX_PHOTO_BYTES / 3) * 4)}`;
    expect(errorText(call('goods.uploadImage', { goodId, image: huge }))).toMatch(/^BAD_REQUEST: .*too big/);
    expect(errorText(call('goods.uploadImage', { goodId: 'good_missing', image: JPEG }))).toMatch(/^NOT_FOUND/);
    const { handleRequest } = await import('./Main');
    const anonymous = handleRequest(JSON.stringify({ action: 'goods.uploadImage', payload: { goodId, image: JPEG } }), env);
    expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    expect([...env.files.values()].some((item) => !item.folder)).toBe(false);
  });
});
