/**
 * One-time hand-over of an older account's Drive files (ACCOUNT-MOVE-01). The script can only use files made while
 * it ran as the same account (`drive.file`), so files from before an account move are out of its reach. Run once
 * from the editor with the temporary `drive.readonly` permission: it copies each file the shop uses that this account
 * doesn't own into this account's folders and points the Sheet at the copy. The old files stay where they are.
 * Copies run outside the lock; each Sheet change is made inside it after re-reading the row. Safe to run again.
 */
import { goodPhotoCellSchema } from '../../src/logic/goodPhotos';
import { recipeDocUrl } from '../../src/logic/recipe';
import type { ShopEnv } from './Env';
import { goodFolder, goodPhotosFolder, readSetting, shopFolder, shopFolderKey, writeSetting, type ShopFolder } from './DriveFolders';
import { goodPhotoIds, ids } from './FileCheck';
import { clearStorefrontCache } from './Settings';
import { updateRow } from './Table';

export interface AdoptResult {
  /** How many files of each kind were copied. */
  copied: Record<string, number>;
  /** How many old folders were replaced with new ones. */
  folders: number;
  /** One plain-English line for each file that couldn't be copied. */
  failed: string[];
}

/** Parents before children, so each new folder is made inside a folder this account owns. */
const FOLDER_ORDER: ShopFolder[] = ['root', 'goods', 'customerPhotos', 'storefront', 'backups', 'drops', 'gallery'];

const STOREFRONT_PICTURES = /_file_id$/;

const swap = (text: string | undefined, from: string, to: string) => (text ?? '').split(from).join(to);

/** The good's row with one photo file swapped for its copy, in the photo list and the older single-photo columns. */
function swapGoodPhoto(row: Record<string, string>, from: string, to: string): Record<string, string> {
  const parsed = goodPhotoCellSchema.safeParse(row.images_json ?? '');
  const changes: Record<string, string> = {
    image_file_id: (row.image_file_id ?? '').trim() === from ? to : row.image_file_id ?? '',
    image_url: (row.image_file_id ?? '').trim() === from ? swap(row.image_url, from, to) : row.image_url ?? '',
  };
  if (parsed.success && parsed.data) {
    changes.images_json = JSON.stringify(
      parsed.data.map((photo) => (photo.fileId === from ? { fileId: to, url: swap(photo.url, from, to) } : photo)),
    );
  }
  return changes;
}

export function adoptOldFiles(env: ShopEnv): AdoptResult {
  const result: AdoptResult = { copied: {}, folders: 0, failed: [] };
  const isOld = (id: string) => id !== '' && !env.drive.ownedByMe(id);
  const count = (kind: string) => {
    result.copied[kind] = (result.copied[kind] ?? 0) + 1;
  };
  /** Copies one file and saves the copy's ID; any failure is listed and the rest carry on. */
  const adopt = (kind: string, label: string, id: string, folder: () => string, name: string | null, shared: boolean, save: (copy: string) => void) => {
    try {
      const target = env.withLock(folder);
      const copy = env.drive.copyFile(id, target, name, shared);
      env.withLock(() => save(copy));
      count(kind);
    } catch (error) {
      result.failed.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  for (const kind of ['recipe Docs', 'goods photos', 'storefront pictures', 'drop photos', 'gallery photos']) result.copied[kind] = 0;

  for (const folder of FOLDER_ORDER) {
    const key = shopFolderKey(folder);
    if (!isOld(readSetting(env, key))) continue;
    env.withLock(() => {
      writeSetting(env, key, '');
      shopFolder(env, folder);
    });
    result.folders += 1;
  }

  for (const row of env.tabs.readRows('Goods')) {
    const goodId = (row.good_id ?? '').trim();
    const name = (row.name ?? '').trim() || 'a good';
    for (const column of ['folder_id', 'photos_folder_id'] as const) {
      if (!isOld((row[column] ?? '').trim())) continue;
      // Cleared here; goodFolder and goodPhotosFolder make a new one when a file needs it.
      env.withLock(() => updateRow(env, 'Goods', 'good_id', goodId, { [column]: '' }));
      result.folders += 1;
    }
    const doc = (row.recipe_doc_id ?? '').trim();
    if (isOld(doc)) {
      adopt('recipe Docs', `Recipe Doc for ${name}`, doc, () => goodFolder(env, goodId), `Recipe: ${name}`, false, (copy) => {
        const now = env.tabs.readRows('Goods').find((item) => (item.good_id ?? '').trim() === goodId);
        if ((now?.recipe_doc_id ?? '').trim() !== doc) return;
        updateRow(env, 'Goods', 'good_id', goodId, { recipe_doc_id: copy, recipe_url: recipeDocUrl(copy), updated_at: env.now().toISOString() });
      });
    }
    for (const photo of goodPhotoIds(row).filter(isOld)) {
      adopt('goods photos', `Photo of ${name}`, photo, () => goodPhotosFolder(env, goodId), null, true, (copy) => {
        const now = env.tabs.readRows('Goods').find((item) => (item.good_id ?? '').trim() === goodId);
        if (!now) return;
        updateRow(env, 'Goods', 'good_id', goodId, { ...swapGoodPhoto(now, photo, copy), updated_at: env.now().toISOString() });
      });
    }
  }

  for (const row of env.tabs.readRows('Settings')) {
    const key = (row.key ?? '').trim();
    const id = (row.value ?? '').trim();
    if (!STOREFRONT_PICTURES.test(key) || !isOld(id)) continue;
    adopt('storefront pictures', `Storefront picture ${key}`, id, () => shopFolder(env, 'storefront'), null, true, (copy) => {
      if (readSetting(env, key) === id) writeSetting(env, key, copy);
    });
  }

  for (const row of env.tabs.readRows('Drops')) {
    const dropId = (row.drop_id ?? '').trim();
    for (const id of ids(row.photo_file_id).filter(isOld)) {
      adopt('drop photos', `Photo of the drop ${(row.name ?? '').trim() || dropId}`, id, () => shopFolder(env, 'drops'), null, true, (copy) => {
        updateRow(env, 'Drops', 'drop_id', dropId, { photo_file_id: copy, updated_at: env.now().toISOString() });
      });
    }
  }

  for (const row of env.tabs.readRows('Gallery')) {
    const galleryId = (row.gallery_id ?? '').trim();
    for (const id of ids(row.image_file_id).filter(isOld)) {
      adopt('gallery photos', 'Gallery photo', id, () => shopFolder(env, 'gallery'), null, true, (copy) => {
        updateRow(env, 'Gallery', 'gallery_id', galleryId, { image_file_id: copy, updated_at: env.now().toISOString() });
      });
    }
  }

  clearStorefrontCache(env);
  return result;
}

const joined = (items: readonly string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1] ?? ''}`;

export function describeAdopt(result: AdoptResult, runAs: string): string {
  const copied = Object.entries(result.copied)
    .filter(([, total]) => total > 0)
    .map(([kind, total]) => `${total} ${kind}`);
  const actions = [
    ...(copied.length > 0 ? [`copied ${joined(copied)}`] : []),
    ...(result.folders > 0 ? [`replaced ${result.folders} old folders`] : []),
  ];
  const sentence = joined(actions);
  const done = sentence === '' ? 'Nothing needed copying.' : `${sentence[0]?.toUpperCase() ?? ''}${sentence.slice(1)}. The old files were left where they were.`;
  return [
    `Ran as ${runAs}. ${done}`,
    result.failed.length === 0 ? 'Everything the shop uses now belongs to this account.' : `Couldn’t copy:\n${result.failed.join('\n')}`,
  ].join('\n');
}
