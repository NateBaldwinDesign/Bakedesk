/**
 * The storefront Gallery (SF-R03, D-116): `gallery.list`, `gallery.add`, `gallery.remove` and `gallery.reorder`.
 * A row points at a good or stores a standalone upload with its own caption. Uploads live in Drive
 * `Storefront/Gallery`; removing a row trashes its upload.
 */
import { z } from 'zod';
import { photoUrlFor } from '../../src/logic/drive';
import {
  GALLERY_MAX,
  GALLERY_CAPTION_MAX,
  galleryAddPayload,
  galleryListDataSchema,
  galleryRemovePayload,
  galleryReorderPayload,
  publicGallery,
  type GalleryItem,
  type GalleryListData,
  type PublicGalleryPhoto,
} from '../../src/logic/galleryContracts';
import type { GoodRecord } from '../../src/logic/goodsContracts';
import { textCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { shopFolder } from './DriveFolders';
import { readGoods } from './Goods';
import { clearStorefrontCache } from './Settings';
import { appendRow, checkTab, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const galleryRow = z.object({
  gallery_id: textCell.pipe(z.string().min(1, 'is empty')),
  good_id: textCell,
  image_file_id: textCell,
  caption: textCell.transform((text) => text.replace(/^'(?=[=+\-@])/, '')).pipe(z.string().max(GALLERY_CAPTION_MAX)),
  sort: textCell,
}).superRefine((row, ctx) => {
  if (row.good_id !== '') return;
  if (!row.caption) ctx.addIssue({ code: 'custom', path: ['caption'], message: 'needs a caption for a standalone photo' });
  if (!row.image_file_id) ctx.addIssue({ code: 'custom', path: ['image_file_id'], message: 'needs an uploaded photo when no good is selected' });
});
type GalleryRow = z.infer<typeof galleryRow>;

const httpsOnly = (url: string) => (/^https:\/\/\S+$/.test(url.trim()) ? url.trim() : '');

function readRows(env: ShopEnv, action: string): GalleryRow[] {
  const read = readTable(env, 'Gallery', galleryRow);
  logSkipped(env, action, read);
  return read.rows.sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));
}

function toItem(row: GalleryRow, goods: ReadonlyMap<string, GoodRecord>): GalleryItem {
  const good = goods.get(row.good_id);
  const active = good?.status === 'Active';
  return {
    galleryId: row.gallery_id,
    goodId: row.good_id,
    goodName: row.good_id === '' ? row.caption : active ? good.name : '',
    imageUrl: row.image_file_id ? photoUrlFor(row.image_file_id) : httpsOnly(good?.imageUrl ?? ''),
    ownPhoto: row.image_file_id === '',
  };
}

function items(env: ShopEnv, action: string): GalleryItem[] {
  const goods = new Map(readGoods(env, action).rows.map((good) => [good.goodId, good]));
  return readRows(env, action).map((row) => toItem(row, goods));
}

export const listGallery = (env: ShopEnv): GalleryListData => galleryListDataSchema.parse({ items: items(env, 'gallery.list') });

/** What the storefront shows; none until setup has added the Gallery tab. */
export const storefrontGallery = (env: ShopEnv): PublicGalleryPhoto[] =>
  env.tabs.headers('Gallery') === null ? [] : publicGallery(items(env, 'storefront.get'));

function trashUpload(env: ShopEnv, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    env.drive.trash(fileId);
  } catch {
    // BakeDesk can only trash files it made; a photo added by hand stays where it is.
    logLine(env, 'warn', action, `The old gallery photo (${fileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
  }
}

/** Checks there's room and any selected good can be shown. Call inside the lock. */
function checkAdd(env: ShopEnv, goodId: string): GoodRecord | null {
  if (readRows(env, 'gallery.add').length >= GALLERY_MAX) {
    throw new ShopError('CONFLICT', `Your gallery already has ${GALLERY_MAX} photos. Remove one first.`);
  }
  if (goodId === '') return null;
  const good = readGoods(env, 'gallery.add').rows.find((row) => row.goodId === goodId);
  if (!good || good.status !== 'Active' || good.kind === 'addon') throw new ShopError('NOT_FOUND', 'That good isn’t on your menu anymore. Pick another.');
  return good;
}

export function addGalleryPhoto(payload: unknown, env: ShopEnv): GalleryListData {
  const input = parsePayload(galleryAddPayload, payload);
  const folderId = env.withLock(() => {
    const found = checkAdd(env, input.goodId);
    if (found && input.image === '' && httpsOnly(found.imageUrl) === '') {
      throw new ShopError('BAD_REQUEST', `${found.name} has no photo yet. Upload one for the gallery instead.`);
    }
    return input.image === '' ? '' : shopFolder(env, 'gallery');
  });
  const galleryId = newId(env, 'gal');
  const fileId = input.image === '' ? '' : env.drive.saveImage(folderId, `${galleryId}.jpg`, input.image);
  try {
    env.withLock(() => {
      checkAdd(env, input.goodId);
      const last = readRows(env, 'gallery.add').reduce((max, row) => Math.max(max, Number(row.sort) || 0), 0);
      const now = env.now().toISOString();
      appendRow(env, 'Gallery', { gallery_id: galleryId, good_id: input.goodId, image_file_id: fileId, caption: input.goodId === '' ? input.caption : '', sort: last + 1, created_at: now, updated_at: now });
    });
  } catch (error) {
    if (fileId) env.drive.trash(fileId);
    throw error;
  }
  clearStorefrontCache(env);
  return listGallery(env);
}

export function removeGalleryPhoto(payload: unknown, env: ShopEnv): GalleryListData {
  const { galleryId } = parsePayload(galleryRemovePayload, payload);
  let fileId = '';
  env.withLock(() => {
    checkTab(env, 'Gallery');
    const rows = env.tabs.readRows('Gallery');
    const index = rows.findIndex((row) => (row.gallery_id ?? '').trim() === galleryId);
    if (index < 0) throw new ShopError('NOT_FOUND', 'That photo isn’t in your gallery anymore.');
    fileId = (rows[index]?.image_file_id ?? '').trim();
    env.tabs.deleteRow('Gallery', index);
  });
  trashUpload(env, 'gallery.remove', fileId);
  clearStorefrontCache(env);
  return listGallery(env);
}

export function reorderGallery(payload: unknown, env: ShopEnv): GalleryListData {
  const { galleryIds } = parsePayload(galleryReorderPayload, payload);
  if (new Set(galleryIds).size !== galleryIds.length) throw new ShopError('BAD_REQUEST', 'A photo appears twice in the new order.');
  env.withLock(() => {
    const existing = readRows(env, 'gallery.reorder').map((row) => row.gallery_id);
    if (existing.length !== galleryIds.length || !existing.every((id) => galleryIds.includes(id))) {
      throw new ShopError('CONFLICT', 'Your gallery has changed since you opened this screen. Refresh and try again.');
    }
    const now = env.now().toISOString();
    galleryIds.forEach((id, index) => updateRow(env, 'Gallery', 'gallery_id', id, { sort: index + 1, updated_at: now }));
  });
  clearStorefrontCache(env);
  return listGallery(env);
}
