import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsSaveDataSchema, MAX_PHOTO_BYTES } from '../../src/logic/goodsContracts';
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
