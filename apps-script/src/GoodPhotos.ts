/** Ordered item photos in the baker's Drive, including legacy cover replacement. */
import { drivePhotoUrl } from '../../src/logic/drive';
import { goodsRemoveImagePayload, goodsReorderImagesPayload, goodsUploadImagePayload, type GoodsSaveData } from '../../src/logic/goodsContracts';
import { goodPhotoCellSchema, goodPhotoListSchema, MAX_GOOD_PHOTOS, photosOf, type GoodPhoto } from '../../src/logic/goodPhotos';
import { ShopError, type ShopEnv } from './Env';
import { goodsData } from './Goods';
import { clearStorefrontCache } from './Settings';
import { goodPhotosFolder } from './DriveFolders';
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
  return saveImage(payload, env, false);
}

export function addGoodImage(payload: unknown, env: ShopEnv): GoodsSaveData {
  return saveImage(payload, env, true);
}

function readImages(row: Record<string, string>): readonly GoodPhoto[] {
  const parsed = goodPhotoCellSchema.safeParse(row.images_json ?? '');
  if (!parsed.success) throw new ShopError('BAD_REQUEST', 'The saved photo list cannot be read. Correct images_json in the Sheet before changing photos.');
  const images = photosOf({ images: parsed.data, imageUrl: row.image_url ?? '', imageFileId: row.image_file_id ?? '' });
  if (!goodPhotoListSchema.safeParse(images).success) {
    throw new ShopError('BAD_REQUEST', 'The saved photo link cannot be read. Correct it in the Sheet before adding photos.');
  }
  return images;
}

function writeImages(env: ShopEnv, goodId: string, images: readonly GoodPhoto[]) {
  updateRow(env, 'Goods', 'good_id', goodId, {
    images_json: JSON.stringify(images),
    image_file_id: images[0]?.fileId ?? '',
    image_url: images[0]?.url ?? '',
    updated_at: env.now().toISOString(),
  });
}

function checkCapacity(images: readonly GoodPhoto[]) {
  if (images.length >= MAX_GOOD_PHOTOS) throw new ShopError('BAD_REQUEST', `An item can have up to ${MAX_GOOD_PHOTOS} photos. Remove one before adding another.`);
}

function saveImage(payload: unknown, env: ShopEnv, append: boolean): GoodsSaveData {
  const { goodId, image } = parsePayload(goodsUploadImagePayload, payload);
  const { folderId, name } = env.withLock(() => {
    const row = goodRow(env, goodId) ?? notFound();
    const images = readImages(row);
    if (append) checkCapacity(images);
    return { folderId: goodPhotosFolder(env, goodId), name: fileName(row.name ?? '', goodId) };
  });

  const fileId = env.drive.saveImage(folderId, name, image);
  let oldFileId = '';
  try {
    env.withLock(() => {
      const row = goodRow(env, goodId) ?? notFound();
      const images = readImages(row);
      if (append) checkCapacity(images);
      oldFileId = append ? '' : images[0]?.fileId ?? (row.images_json?.trim() ? '' : row.image_file_id?.trim() ?? '');
      const photo = { fileId, url: drivePhotoUrl(fileId) };
      writeImages(env, goodId, append ? [...images, photo] : [photo, ...images.slice(1)]);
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
  return { ...goodsData(env, append ? 'goods.addImage' : 'goods.uploadImage'), goodId };
}

function checkExpected(images: readonly GoodPhoto[], expected: readonly string[]) {
  if (images.length !== expected.length || images.some((photo, index) => photo.url !== expected[index])) {
    throw new ShopError('CONFLICT', 'These photos changed on another device. Refresh and try again.');
  }
}

export function removeGoodImage(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, url, expected } = parsePayload(goodsRemoveImagePayload, payload);
  env.withLock(() => {
    const images = readImages(goodRow(env, goodId) ?? notFound());
    checkExpected(images, expected);
    if (!images.some((photo) => photo.url === url)) throw new ShopError('CONFLICT', 'That photo is no longer on this item. Refresh and try again.');
    writeImages(env, goodId, images.filter((photo) => photo.url !== url));
  });
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.removeImage'), goodId };
}

export function reorderGoodImages(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, urls, expected } = parsePayload(goodsReorderImagesPayload, payload);
  env.withLock(() => {
    const images = readImages(goodRow(env, goodId) ?? notFound());
    checkExpected(images, expected);
    const byUrl = new Map(images.map((photo) => [photo.url, photo]));
    if (urls.length !== images.length || urls.some((url) => !byUrl.has(url))) {
      throw new ShopError('CONFLICT', 'Reorder only the photos saved on this item. Refresh and try again.');
    }
    writeImages(env, goodId, urls.flatMap((url) => byUrl.get(url) ?? []));
  });
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.reorderImages'), goodId };
}
