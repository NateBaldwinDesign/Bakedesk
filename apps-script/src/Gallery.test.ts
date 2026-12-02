import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { galleryListDataSchema } from '../../src/logic/galleryContracts';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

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
