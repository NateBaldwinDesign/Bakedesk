import { describe, expect, it } from 'vitest';
import { goodsSaveDataSchema } from '../../src/logic/goodsContracts';
import { orderPhotosFolder, shopFolder } from './DriveFolders';
import { signedInShop } from './testEnv';

async function shop() {
  const signedIn = await signedInShop();
  const setting = (key: string) => signedIn.env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
  const folderNames = () => [...signedIn.env.files.values()].filter((item) => item.folder && !item.trashed).map((item) => item.name);
  return { ...signedIn, setting, folderNames };
}

describe('Drive folder layout (D-120)', () => {
  it('shares one parent folder: Drops and Gallery sit in a single Storefront folder', async () => {
    const { env, setting, folderNames } = await shop();
    const drops = shopFolder(env, 'drops');
    const gallery = shopFolder(env, 'gallery');
    const storefront = shopFolder(env, 'storefront');
    expect(env.files.get(drops)).toMatchObject({ name: 'Drops', parentId: storefront });
    expect(env.files.get(gallery)).toMatchObject({ name: 'Gallery', parentId: storefront });
    expect(env.files.get(storefront)).toMatchObject({ name: 'Storefront', parentId: setting('drive_root_id') });
    expect(folderNames().sort()).toEqual(['BakeDesk - Your shop', 'Drops', 'Gallery', 'Storefront']);
  });

  it('names the main folder after the shop name and makes one folder per order under Customer inspiration', async () => {
    const { env, call, setting } = await shop();
    call('settings.save', { values: { business_name: 'Annathan Farms' } });
    const first = orderPhotosFolder(env, '2026-0001');
    const second = orderPhotosFolder(env, '2026-0002');
    expect(env.files.get(setting('drive_root_id'))?.name).toBe('BakeDesk - Annathan Farms');
    expect(env.files.get(first)?.parentId).toBe(setting('drive_customer_photos_id'));
    expect(env.files.get(second)).toMatchObject({ name: '2026-0002', parentId: setting('drive_customer_photos_id') });
  });

  it('renames the main folder when the shop name changes', async () => {
    const { env, call, setting } = await shop();
    shopFolder(env, 'root');
    call('settings.save', { values: { business_name: 'Annathan Farms' } });
    expect(env.files.get(setting('drive_root_id'))?.name).toBe('BakeDesk - Annathan Farms');
  });

  it("renames a good's folder when the good is renamed, and still saves when the folder is gone", async () => {
    const { env, call } = await shop();
    const saved = call('goods.save', { good: { name: 'Bread', priceType: 'variable' } });
    const { goodId } = goodsSaveDataSchema.parse((saved as { data: unknown }).data);
    call('goods.createRecipeDoc', { goodId });
    const folderId = env.tabs.readRows('Goods').find((row) => row.good_id === goodId)?.folder_id ?? '';
    expect(env.files.get(folderId)?.name).toBe('Bread');

    call('goods.save', { good: { goodId, name: 'Sourdough bread', priceType: 'variable' } });
    expect(env.files.get(folderId)?.name).toBe('Sourdough bread');

    env.drive.trash(folderId);
    expect(call('goods.save', { good: { goodId, name: 'Rye', priceType: 'variable' } }).ok).toBe(true);
  });
});
