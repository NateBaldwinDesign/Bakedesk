/**
 * The storefront Gallery (SF-R03, D-116): 3 to 6 photos the baker picks, each named after one of her goods.
 * A photo is the good's own photo or one she uploads for the gallery. Saved on the Gallery tab.
 */
import { z } from 'zod';
import { base64Length, JPEG_BASE64 } from './drive';
import { MAX_PHOTO_BYTES } from './goodsContracts';

export const GALLERY_MIN = 3;
export const GALLERY_MAX = 6;

export const galleryItemSchema = z.object({
  galleryId: z.string(),
  goodId: z.string(),
  /** The good's name now, or '' when the good is gone or not Active (the storefront then skips it). */
  goodName: z.string(),
  imageUrl: z.string(),
  /** True when the photo is the good's own photo rather than one uploaded for the gallery. */
  ownPhoto: z.boolean(),
});
export type GalleryItem = z.infer<typeof galleryItemSchema>;

export const galleryListDataSchema = z.object({ items: z.array(galleryItemSchema) });
export type GalleryListData = z.infer<typeof galleryListDataSchema>;

export const galleryAddPayload = z.object({
  goodId: z.string().trim().min(1, 'Please pick a good.').max(64),
  /** A JPEG for the gallery, or '' to use the good's own photo. */
  image: z.union([
    z.literal(''),
    z
      .string()
      .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
      .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
  ]),
});
export type GalleryAddInput = z.infer<typeof galleryAddPayload>;

export const galleryRemovePayload = z.object({ galleryId: z.string().trim().min(1).max(64) });
export const galleryReorderPayload = z.object({ galleryIds: z.array(z.string().trim().min(1)).max(GALLERY_MAX) });

/** What the storefront shows: only photos of Active goods, and nothing until at least 3 are left. */
export const publicGalleryPhotoSchema = z.object({ goodName: z.string(), imageUrl: z.string() });
export type PublicGalleryPhoto = z.infer<typeof publicGalleryPhotoSchema>;

export function publicGallery(items: readonly GalleryItem[]): PublicGalleryPhoto[] {
  const showing = items
    .filter((item) => item.goodName.trim() !== '' && item.imageUrl !== '')
    .slice(0, GALLERY_MAX)
    .map(({ goodName, imageUrl }) => ({ goodName, imageUrl }));
  return showing.length >= GALLERY_MIN ? showing : [];
}
