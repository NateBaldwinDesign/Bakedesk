/**
 * The storefront Gallery: 3 to 6 good photos or standalone uploads with their own captions, saved on the Gallery tab.
 */
import { z } from 'zod';
import { base64Length, JPEG_BASE64 } from './drive';
import { MAX_PHOTO_BYTES } from './goodsContracts';

export const GALLERY_MIN = 3;
export const GALLERY_MAX = 6;
export const GALLERY_CAPTION_MAX = 160;

export const galleryItemSchema = z.object({
  galleryId: z.string(),
  goodId: z.string(),
  /** The current good name or standalone caption; '' hides a linked good that is no longer Active. */
  goodName: z.string(),
  imageUrl: z.string(),
  /** True when the photo is the good's own photo rather than one uploaded for the gallery. */
  ownPhoto: z.boolean(),
});
export type GalleryItem = z.infer<typeof galleryItemSchema>;

export const galleryListDataSchema = z.object({ items: z.array(galleryItemSchema) });
export type GalleryListData = z.infer<typeof galleryListDataSchema>;

export const galleryAddPayload = z.object({
  /** Blank for a standalone upload. */
  goodId: z.string().trim().max(64),
  caption: z.string().trim().max(GALLERY_CAPTION_MAX, 'Keep the caption to 160 characters or fewer.').optional(),
  /** A JPEG for the gallery, or '' to use the good's own photo. */
  image: z.union([
    z.literal(''),
    z
      .string()
      .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
      .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
  ]),
}).superRefine((input, ctx) => {
  if (input.goodId !== '') return;
  if (!input.caption) ctx.addIssue({ code: 'custom', path: ['caption'], message: 'Please add a caption.' });
  if (input.image === '') ctx.addIssue({ code: 'custom', path: ['image'], message: 'Please choose a photo to upload.' });
});
export type GalleryAddInput = z.infer<typeof galleryAddPayload>;

export const galleryRemovePayload = z.object({ galleryId: z.string().trim().min(1).max(64) });
export const galleryReorderPayload = z.object({ galleryIds: z.array(z.string().trim().min(1)).max(GALLERY_MAX) });

/** The existing public shape uses goodName for both good names and standalone captions. */
export const publicGalleryPhotoSchema = z.object({ goodName: z.string(), imageUrl: z.string() });
export type PublicGalleryPhoto = z.infer<typeof publicGalleryPhotoSchema>;

export function publicGallery(items: readonly GalleryItem[]): PublicGalleryPhoto[] {
  const showing = items
    .filter((item) => item.goodName.trim() !== '' && item.imageUrl !== '')
    .slice(0, GALLERY_MAX)
    .map(({ goodName, imageUrl }) => ({ goodName, imageUrl }));
  return showing.length >= GALLERY_MIN ? showing : [];
}
