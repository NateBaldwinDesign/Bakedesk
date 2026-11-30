/** Goods photos in the baker's Drive: `goods.uploadImage` and the folders it needs (plan Section 7, P3-T01 part 2). */
import { drivePhotoUrl } from '../../src/logic/drive';
import { goodsUploadImagePayload, type GoodsSaveData } from '../../src/logic/goodsContracts';
import { ShopError, type ShopEnv } from './Env';
import { goodsData } from './Goods';
import { clearStorefrontCache } from './Settings';
import { appendRow, logLine, parsePayload, updateRow } from './Table';

function readSetting(env: ShopEnv, key: string): string {
  return (env.tabs.readRows('Settings').find((row) => (row.key ?? '').trim() === key)?.value ?? '').trim();
}

function writeSetting(env: ShopEnv, key: string, value: string): void {
  if (!updateRow(env, 'Settings', 'key', key, { value })) appendRow(env, 'Settings', { key, value, public: 'FALSE' });
}

/**
 * The `Photos/Goods` folder, making `BakeDesk - {shop}/Photos/Goods` first when Settings has no usable one
 * (for example the first photo, or the baker trashed the folder). Call inside the script lock.
 */
function goodsPhotoFolder(env: ShopEnv): string {
  const saved = readSetting(env, 'drive_goods_photos_id');
  if (saved && env.drive.folderUsable(saved)) return saved;
  let root = readSetting(env, 'drive_root_id');
  if (!root || !env.drive.folderUsable(root)) {
    root = env.drive.createFolder(`BakeDesk - ${env.shopName()}`, null);
    writeSetting(env, 'drive_root_id', root);
  }
  const folder = env.drive.createFolder('Goods', env.drive.createFolder('Photos', root));
  writeSetting(env, 'drive_goods_photos_id', folder);
  return folder;
}

const goodRow = (env: ShopEnv, goodId: string) =>
  env.tabs.readRows('Goods').find((row) => (row.good_id ?? '').trim() === goodId);

const fileName = (goodName: string, goodId: string) => {
  const slug = goodName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `${slug || 'good'}-${goodId}.jpg`;
};

function notFound(): never {
  throw new ShopError('NOT_FOUND', 'That good is no longer in the Sheet. Refresh and try again.');
}

/**
 * Saves the photo in Drive, then points the good at it and trashes the photo it replaced.
 * The upload runs outside the lock so a slow upload doesn't hold up other saves.
 */
export function uploadGoodImage(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, image } = parsePayload(goodsUploadImagePayload, payload);
  const { folderId, name } = env.withLock(() => {
    const row = goodRow(env, goodId) ?? notFound();
    return { folderId: goodsPhotoFolder(env), name: fileName(row.name ?? '', goodId) };
  });

  const fileId = env.drive.saveImage(folderId, name, image);
  let oldFileId = '';
  try {
    env.withLock(() => {
      oldFileId = (goodRow(env, goodId) ?? notFound()).image_file_id?.trim() ?? '';
      updateRow(env, 'Goods', 'good_id', goodId, {
        image_file_id: fileId,
        image_url: drivePhotoUrl(fileId),
        updated_at: env.now().toISOString(),
      });
    });
  } catch (error) {
    env.drive.trash(fileId);
    throw error;
  }

  if (oldFileId && oldFileId !== fileId) {
    try {
      env.drive.trash(oldFileId);
    } catch {
      // BakeDesk can only trash files it made; a photo added by hand stays where it is.
      logLine(env, 'warn', 'goods.uploadImage', `The old photo (${oldFileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
    }
  }
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.uploadImage'), goodId };
}
