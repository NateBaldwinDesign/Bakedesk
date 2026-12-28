/**
 * BakeDesk's folders in the baker's Drive (plan Section 7, D-120). Folder IDs live in Settings and on each good's
 * row; nothing searches Drive by name. Each folder is made once, the first time it's needed, inside its parent:
 *
 *   BakeDesk - {shop}/
 *     Goods/{good}/            the good's recipe Doc
 *       Photos/                the baker's photos of that good
 *     Customer inspiration/{order number}/
 *     Storefront/              logo, hero and Our story pictures
 *       Drops/  Gallery/
 *     Blog/                  blog post covers and photos
 *     Backups/
 */
import type { ShopEnv } from './Env';
import { appendRow, logLine, updateRow } from './Table';

export function readSetting(env: ShopEnv, key: string): string {
  return (env.tabs.readRows('Settings').find((row) => (row.key ?? '').trim() === key)?.value ?? '').trim();
}

export function writeSetting(env: ShopEnv, key: string, value: string): void {
  if (!updateRow(env, 'Settings', 'key', key, { value })) appendRow(env, 'Settings', { key, value, public: 'FALSE' });
}

export type ShopFolder = 'root' | 'goods' | 'customerPhotos' | 'storefront' | 'drops' | 'gallery' | 'blog' | 'backups';

const FOLDERS: Record<Exclude<ShopFolder, 'root'>, { key: string; name: string; parent: ShopFolder }> = {
  goods: { key: 'drive_goods_id', name: 'Goods', parent: 'root' },
  customerPhotos: { key: 'drive_customer_photos_id', name: 'Customer inspiration', parent: 'root' },
  storefront: { key: 'drive_storefront_id', name: 'Storefront', parent: 'root' },
  drops: { key: 'drive_storefront_drops_id', name: 'Drops', parent: 'storefront' },
  gallery: { key: 'drive_storefront_gallery_id', name: 'Gallery', parent: 'storefront' },
  blog: { key: 'drive_blog_id', name: 'Blog', parent: 'root' },
  backups: { key: 'drive_backups_id', name: 'Backups', parent: 'root' },
};

/** The Settings key that holds the folder's ID. */
export const shopFolderKey = (folder: ShopFolder): string => (folder === 'root' ? 'drive_root_id' : FOLDERS[folder].key);

/** "BakeDesk - Annathan Farms", following the shop name in Settings > Brand. */
export const rootFolderName = (shopName: string): string => `BakeDesk - ${shopName.trim() || 'Your shop'}`;

/**
 * The folder's ID, making it (and any missing parent) when Settings has no usable one: the first use, or the baker
 * trashed it. Call inside the script lock.
 */
export function shopFolder(env: ShopEnv, folder: ShopFolder): string {
  const key = shopFolderKey(folder);
  const saved = readSetting(env, key);
  if (saved && env.drive.folderUsable(saved)) return saved;
  const made =
    folder === 'root'
      ? env.drive.createFolder(rootFolderName(readSetting(env, 'business_name')), null)
      : env.drive.createFolder(FOLDERS[folder].name, shopFolder(env, FOLDERS[folder].parent));
  writeSetting(env, key, made);
  return made;
}

const folderName = (name: string, fallback: string) => name.trim() || fallback;

/** The good's own folder in Goods/, made when it has none yet. Its ID is kept on the good's row. Call inside the lock. */
export function goodFolder(env: ShopEnv, goodId: string): string {
  const row = env.tabs.readRows('Goods').find((item) => (item.good_id ?? '').trim() === goodId);
  const saved = (row?.folder_id ?? '').trim();
  if (saved && env.drive.folderUsable(saved)) return saved;
  const made = env.drive.createFolder(folderName(row?.name ?? '', 'Good'), shopFolder(env, 'goods'));
  updateRow(env, 'Goods', 'good_id', goodId, { folder_id: made });
  return made;
}

/** The Photos folder inside the good's folder. Call inside the lock. */
export function goodPhotosFolder(env: ShopEnv, goodId: string): string {
  const row = env.tabs.readRows('Goods').find((item) => (item.good_id ?? '').trim() === goodId);
  const saved = (row?.photos_folder_id ?? '').trim();
  if (saved && env.drive.folderUsable(saved)) return saved;
  const made = env.drive.createFolder('Photos', goodFolder(env, goodId));
  updateRow(env, 'Goods', 'good_id', goodId, { photos_folder_id: made });
  return made;
}

/** A new folder for one order's inspiration photos, named after the order number. Call inside the lock. */
export function orderPhotosFolder(env: ShopEnv, orderNumber: string): string {
  return env.drive.createFolder(orderNumber, shopFolder(env, 'customerPhotos'));
}

/**
 * Renames a BakeDesk folder to match a new shop or good name. Best effort: the baker may have trashed or moved it,
 * and a rename never stops the save that caused it.
 */
export function renameFolder(env: ShopEnv, folderId: string, name: string, action: string): void {
  if (!folderId || !env.drive.folderUsable(folderId)) return;
  try {
    env.drive.renameFolder(folderId, name);
  } catch (error) {
    logLine(env, 'warn', action, `The Drive folder ${folderId} couldn't be renamed to "${name}" (${String(error)}).`);
  }
}
