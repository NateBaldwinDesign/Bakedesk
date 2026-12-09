import { describe, expect, it } from 'vitest';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { photosOf } from '../../src/logic/goodPhotos';
import { goodsDataSchema } from '../../src/logic/goodsContracts';
import { SHOP_DATA_PATH } from '../../src/logic/publishedMenu';
import { browserEnv, runLocalRead } from '../../src/admin/local/localReads';
import { copyTabs, MIRRORED_TABS } from './Mirror';
import { memoryDocStore, signedInShop } from './testEnv';

const JPEG = '/9j/AAAA';

describe('photo list publishing', () => {
  it('keeps older rows readable when their original photo link is malformed', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'g1', name: 'Cookies', price: '3', image_url: 'https://[' }]);
    const reply = call('storefront.get');
    expect(reply.ok).toBe(true);
    if (!reply.ok) throw new Error(reply.error.message);
    const data = storefrontDataSchema.parse(reply.data);
    expect(data.goods[0]?.imageUrls).toEqual([]);
  });

  it('projects photos for goods, boxes, nested goods, add-ons and drops, and refreshes after a photo edit', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [
      { good_id: 'g1', name: 'Cookies', price: '3', sort: '1' },
      { good_id: 'b1', name: 'Cookie box', kind: 'box', price: '20', addon_ids: 'a1', sort: '2' },
      { good_id: 'a1', name: 'Gift wrap', kind: 'addon', price: '2', sort: '3' },
    ]);
    env.tabs.appendRows('BoxContents', [{ box_id: 'b1', line_no: '1', good_id: 'g1', qty: '4' }]);
    for (const goodId of ['g1', 'b1', 'a1']) {
      expect(call('goods.addImage', { goodId, image: JPEG }).ok).toBe(true);
      expect(call('goods.addImage', { goodId, image: JPEG }).ok).toBe(true);
    }
    const saved = call('goods.list');
    if (!saved.ok) throw new Error(saved.error.message);
    const goods = goodsDataSchema.parse(saved.data);
    const urls = (id: string) => photosOf(goods.goods.find((good) => good.goodId === id)!).map((photo) => photo.url);
    const visit = () => {
      const reply = call('storefront.get');
      if (!reply.ok) throw new Error(reply.error.message);
      return storefrontDataSchema.parse(reply.data);
    };
    const normal = visit();
    expect(normal.goods.find((good) => good.goodId === 'g1')?.imageUrls).toEqual(urls('g1'));
    const box = normal.goods.find((good) => good.goodId === 'b1');
    expect(box?.imageUrls).toEqual(urls('b1'));
    expect(box?.boxContents[0]?.imageUrls).toEqual(urls('g1'));
    expect(box?.addOns[0]?.imageUrls).toEqual(urls('a1'));
    expect(JSON.stringify(normal)).not.toMatch(/images_json|imageFileId|photos_folder_id|internalNotes/);

    expect(call('goods.reorderImages', { goodId: 'g1', expected: urls('g1'), urls: [...urls('g1')].reverse() }).ok).toBe(true);
    expect(visit().goods.find((good) => good.goodId === 'g1')?.imageUrls).toEqual([...urls('g1')].reverse());

    expect(call('drops.save', {
      dropId: '', name: 'Cookie day', message: '', pickupDate: '2026-12-10', opensOn: '2026-11-29', closesOn: '2026-12-09',
      goods: [{ goodId: 'b1', minQty: null, maxQty: null, qty: null }], ended: false,
    }).ok).toBe(true);
    const dropBox = visit().drops?.[0]?.goods[0];
    expect(dropBox?.imageUrls).toEqual(urls('b1'));
    expect(dropBox?.boxContents[0]?.imageUrls).toEqual([...urls('g1')].reverse());
    expect(dropBox?.addOns[0]?.imageUrls).toEqual(urls('a1'));
  });

  it('reads the same ordered photos from the device Firestore copy', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'g1', name: 'Cookies', price: '3' }]);
    call('goods.addImage', { goodId: 'g1', image: JPEG });
    call('goods.addImage', { goodId: 'g1', image: JPEG });
    const store = memoryDocStore();
    copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
    const reply = call('goods.list');
    if (!reply.ok) throw new Error(reply.error.message);
    expect(runLocalRead('goods.list', undefined, browserEnv(store, env.now))).toEqual(reply.data);
  });

  it('refuses an older device copy so the normal read fallback asks the deployed script', async () => {
    const { env } = await signedInShop();
    const headers = env.tabs.headers('Goods')!.filter((header) => header !== 'images_json');
    env.sheet.set('Goods', { headers, rows: [] });
    const store = memoryDocStore();
    copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
    expect(() => runLocalRead('goods.list', undefined, browserEnv(store, env.now))).toThrow(/images_json.*setup/);
  });
});
