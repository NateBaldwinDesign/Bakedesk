import { describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { galleryListDataSchema } from '../../src/logic/galleryContracts';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';
import { base64Length } from '../../src/logic/drive';
import { MAX_PHOTO_BYTES } from '../../src/logic/goodsContracts';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function shop() {
  const { env, call } = await signedInShop();
  env.tabs.appendRows(
    'Goods',
    [1, 2, 3, 4, 5, 6, 7].map((n) => ({ good_id: `g${n}`, name: `Good ${n}`, price: '8', sort: String(n), image_url: `https://lh3.googleusercontent.com/d/p${n}` })),
  );
  env.tabs.appendRows('Goods', [
    { good_id: 'nophoto', name: 'Plain', price: '8', sort: '8' },
    { good_id: 'old', name: 'Old', price: '8', sort: '9', status: 'Archived', image_url: 'https://lh3.googleusercontent.com/d/old' },
  ]);
  const items = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return galleryListDataSchema.parse(reply.data).items;
  };
  const add = (goodId: string, image = '') => call('gallery.add', { goodId, image });
  const storefront = () => {
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get', payload: {} }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    return storefrontDataSchema.parse(reply.data).gallery;
  };
  return { env, call, items, add, storefront };
}

describe('gallery.* (SF-R03)', () => {
  it('uploads standalone photos into the gallery folder without any goods and shows their captions', async () => {
    const { env, call, items, storefront } = await shop();
    env.sheet.get('Goods')!.rows = [];
    for (const caption of ['Our farm', 'At the farmstand', 'Harvest morning']) {
      const reply = call('gallery.add', { goodId: '', image: JPEG, caption });
      expect(reply.ok).toBe(true);
    }
    const list = items(call('gallery.list'));
    expect(list.map((item) => item.goodName)).toEqual(['Our farm', 'At the farmstand', 'Harvest morning']);
    expect(list.every((item) => item.goodId === '' && !item.ownPhoto)).toBe(true);
    const row = env.tabs.readRows('Gallery')[0]!;
    expect(row.caption).toBe('Our farm');
    const file = env.files.get(row.image_file_id!)!;
    expect(file).toMatchObject({ linkShared: true, trashed: false });
    expect(env.files.get(file.parentId!)?.name).toBe('Gallery');
    expect(storefront().map((photo) => photo.goodName)).toEqual(list.map((item) => item.goodName));
  });

  it('validates standalone uploads before writing and keeps captions from becoming Sheet formulas', async () => {
    const { env, call, items } = await shop();
    for (const payload of [
      { goodId: '', image: JPEG },
      { goodId: '', image: '', caption: 'Our farm' },
      { goodId: '', image: 'not an image', caption: 'Our farm' },
      { goodId: '', image: JPEG, caption: 'a'.repeat(161) },
    ]) {
      expect(errorOf(call('gallery.add', payload))?.code).toBe('BAD_REQUEST');
    }
    expect(env.tabs.readRows('Gallery')).toEqual([]);
    expect(call('gallery.add', { goodId: '', image: JPEG, caption: '=Farm' }).ok).toBe(true);
    expect(env.tabs.readRows('Gallery')[0]?.caption).toBe("'=Farm");
    const caption = `@${'a'.repeat(159)}`;
    expect(call('gallery.add', { goodId: '', image: JPEG, caption }).ok).toBe(true);
    expect(items(call('gallery.list')).map((item) => item.goodName)).toEqual(['=Farm', caption]);
  });

  it('requires a valid admin session for standalone uploads', async () => {
    const { env } = await shop();
    for (const token of [undefined, 'wrong']) {
      const reply = handleRequest(JSON.stringify({ action: 'gallery.add', token, payload: { goodId: '', image: JPEG, caption: 'Our farm' } }), env);
      expect(errorOf(reply)?.code).toBe('UNAUTHORIZED');
    }
    expect(env.tabs.readRows('Gallery')).toEqual([]);
  });

  it('rejects oversized uploads and logs malformed standalone rows instead of publishing them', async () => {
    const { env, call, items } = await shop();
    const image = `/9j/${'A'.repeat(base64Length(MAX_PHOTO_BYTES))}`;
    expect(errorOf(call('gallery.add', { goodId: '', caption: 'Our farm', image }))?.code).toBe('BAD_REQUEST');
    expect(env.tabs.readRows('Gallery')).toEqual([]);
    env.tabs.appendRows('Gallery', [
      { gallery_id: 'no-caption', good_id: '', image_file_id: 'photo', caption: '' },
      { gallery_id: 'no-photo', good_id: '', image_file_id: '', caption: 'Our farm' },
    ]);
    expect(items(call('gallery.list'))).toEqual([]);
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toContain('caption');
  });

  it('trashes a standalone upload if another save fills the gallery before its final write', async () => {
    const { env, call } = await shop();
    const saveImage = env.drive.saveImage.bind(env.drive);
    let fileId = '';
    vi.spyOn(env.drive, 'saveImage').mockImplementation((folder, name, image) => {
      fileId = saveImage(folder, name, image);
      env.tabs.appendRows('Gallery', [1, 2, 3, 4, 5, 6].map((n) => ({
        gallery_id: `existing${n}`, good_id: `g${n}`, sort: String(n),
      })));
      return fileId;
    });
    expect(errorOf(call('gallery.add', { goodId: '', caption: 'Our farm', image: JPEG }))?.code).toBe('CONFLICT');
    expect(env.files.get(fileId)?.trashed).toBe(true);
    expect(env.tabs.readRows('Gallery')).toHaveLength(6);
  });

  it('keeps standalone photos when a linked good is archived and removes only the selected upload', async () => {
    const { env, call, items, add, storefront } = await shop();
    add('g1');
    call('gallery.add', { goodId: '', image: JPEG, caption: 'Our farm' });
    call('gallery.add', { goodId: '', image: JPEG, caption: 'At the farmstand' });
    call('gallery.add', { goodId: '', image: JPEG, caption: 'Harvest morning' });
    env.tabs.updateCells('Goods', 0, { status: 'Archived' });
    expect(storefront().map((photo) => photo.goodName)).toEqual(['Our farm', 'At the farmstand', 'Harvest morning']);
    const rows = env.tabs.readRows('Gallery');
    call('gallery.remove', { galleryId: items(call('gallery.list'))[1]!.galleryId });
    expect(env.files.get(rows[1]!.image_file_id!)?.trashed).toBe(true);
    expect(env.files.get(rows[2]!.image_file_id!)?.trashed).toBe(false);
  });

  it('adds a good’s own photo or an upload, and the storefront shows them once there are 3', async () => {
    const { env, call, items, add, storefront } = await shop();
    expect(items(add('g1'))).toEqual([expect.objectContaining({ goodName: 'Good 1', imageUrl: 'https://lh3.googleusercontent.com/d/p1', ownPhoto: true })]);
    const uploaded = items(add('g2', JPEG))[1];
    const fileId = env.tabs.readRows('Gallery')[1]?.image_file_id ?? '';
    expect(env.files.get(fileId)).toMatchObject({ linkShared: true, trashed: false });
    expect(uploaded).toMatchObject({ goodName: 'Good 2', ownPhoto: false });
    expect(uploaded?.imageUrl).toContain(fileId);
    expect(storefront()).toEqual([]);
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
    add('g3');
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(storefront().map((photo) => photo.goodName)).toEqual(['Good 1', 'Good 2', 'Good 3']);
    expect(items(call('gallery.list'))).toHaveLength(3);
  });

  it('refuses a 7th photo, a good that isn’t Active and a good with no photo of its own', async () => {
    const { add } = await shop();
    for (const n of [1, 2, 3, 4, 5, 6]) expect(add(`g${n}`).ok).toBe(true);
    expect(errorOf(add('g7'))?.code).toBe('CONFLICT');
    const fresh = await shop();
    expect(errorOf(fresh.add('old'))?.code).toBe('NOT_FOUND');
    expect(errorOf(fresh.add('nope'))?.code).toBe('NOT_FOUND');
    expect(errorOf(fresh.add('nophoto'))?.message).toContain('has no photo yet');
    expect(fresh.add('nophoto', JPEG).ok).toBe(true);
  });

  it('removes a photo and trashes only its upload', async () => {
    const { env, call, items, add } = await shop();
    add('g1');
    const list = items(add('g2', JPEG));
    const fileId = env.tabs.readRows('Gallery')[1]?.image_file_id ?? '';
    expect(items(call('gallery.remove', { galleryId: list[1]?.galleryId }))).toHaveLength(1);
    expect(env.files.get(fileId)?.trashed).toBe(true);
    expect(items(call('gallery.remove', { galleryId: list[0]?.galleryId }))).toHaveLength(0);
    expect(errorOf(call('gallery.remove', { galleryId: 'nope' }))?.code).toBe('NOT_FOUND');
  });

  it('reorders, and refuses a stale order', async () => {
    const { call, items, add } = await shop();
    add('g1');
    add('g2');
    const ids = items(add('g3')).map((item) => item.galleryId);
    const reordered = items(call('gallery.reorder', { galleryIds: [ids[2], ids[0], ids[1]] }));
    expect(reordered.map((item) => item.goodName)).toEqual(['Good 3', 'Good 1', 'Good 2']);
    expect(errorOf(call('gallery.reorder', { galleryIds: [ids[0], ids[1]] }))?.code).toBe('CONFLICT');
    expect(errorOf(call('gallery.reorder', { galleryIds: [ids[0], ids[0], ids[1]] }))?.code).toBe('BAD_REQUEST');
  });

  it('hides archived goods on the storefront, and the whole gallery below 3', async () => {
    const { env, add, items, call, storefront } = await shop();
    for (const n of [1, 2, 3]) add(`g${n}`);
    env.tabs.updateCells('Goods', 0, { status: 'Archived' });
    expect(storefront()).toEqual([]);
    expect(items(call('gallery.list'))[0]?.goodName).toBe('');
  });
});
