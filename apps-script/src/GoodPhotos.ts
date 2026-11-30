/** Goods photos in the baker's Drive: `goods.uploadImage` and the folders it needs (plan Section 7, P3-T01 part 2). */
import { drivePhotoUrl } from '../../src/logic/drive';
import { goodsUploadImagePayload, type GoodsSaveData } from '../../src/logic/goodsContracts';
import { ShopError, type ShopEnv } from './Env';
import { goodsData } from './Goods';
import { clearStorefrontCache } from './Settings';
import { shopFolder } from './DriveFolders';
import { logLine, parsePayload, updateRow } from './Table';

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
    return { folderId: shopFolder(env, 'drive_goods_photos_id', ['Photos', 'Goods']), name: fileName(row.name ?? '', goodId) };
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
