import { z } from 'zod';
import { DRIVE_FILE_ID } from './drive';

export const MAX_GOOD_PHOTOS = 6;

const PHOTO_URL = /^https:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::(\d{1,5}))?(?:[/?#][^\s\\\p{Cc}]*)?$/u;

// Apps Script has no URL global, so Zod's .url() rejects valid Drive links there.
export const photoUrlSchema = z.string().trim().max(2048).refine((value) => {
  const match = PHOTO_URL.exec(value);
  return match !== null && (match[1] === undefined || Number(match[1]) <= 65535);
}, 'Use an https photo link.');
export const photoUrlsSchema = z.array(photoUrlSchema).max(MAX_GOOD_PHOTOS)
  .refine((urls) => new Set(urls).size === urls.length, 'Each photo can be added once.');
export const goodPhotoSchema = z.object({
  fileId: z.string().refine((id) => id === '' || DRIVE_FILE_ID.test(id), 'That photo file ID is not valid.'),
  url: photoUrlSchema,
});
export type GoodPhoto = z.infer<typeof goodPhotoSchema>;

export const goodPhotoListSchema = z.array(goodPhotoSchema).max(MAX_GOOD_PHOTOS, `An item can have up to ${MAX_GOOD_PHOTOS} photos.`)
  .refine((photos) => new Set(photos.map((photo) => photo.url)).size === photos.length, 'Each photo can be added once.')
  .refine((photos) => {
    const ids = photos.map((photo) => photo.fileId).filter(Boolean);
    return new Set(ids).size === ids.length;
  }, 'Each photo file can be added once.');

/** Blank means an older row; [] means the baker removed every photo. */
export const goodPhotoCellSchema = z.string().transform((text, ctx) => {
  if (!text.trim()) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    ctx.addIssue({ code: 'custom', message: 'The photo list must be valid JSON.' });
    return z.NEVER;
  }
  const parsed = goodPhotoListSchema.safeParse(value);
  if (!parsed.success) {
    ctx.addIssue({ code: 'custom', message: 'The photo list must contain up to 6 different photos with https links and valid file IDs.' });
    return z.NEVER;
  }
  return parsed.data;
});

export function photosOf(good: { images?: readonly GoodPhoto[]; imageUrl: string; imageFileId?: string }): readonly GoodPhoto[] {
  return good.images ?? (good.imageUrl ? [{ fileId: DRIVE_FILE_ID.test(good.imageFileId ?? '') ? good.imageFileId ?? '' : '', url: good.imageUrl }] : []);
}
