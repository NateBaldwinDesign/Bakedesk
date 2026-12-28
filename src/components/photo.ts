/**
 * Shrinks a photo in the browser before upload (plan Section 7): JPEG at 0.8, at most 1,600 px on the long side
 * for goods photos, or the size passed in (1,280 px for customers' inspiration photos).
 */

import { LOGO_MASK_MAX_CHARS } from '../logic/headerLogo';

export const PHOTO_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.8;

/** A problem preparing the photo on this device; its message is written for the person using it. */
export class PhotoError extends Error {}

/** The size that fits inside `max` on the long side, keeping the shape. Never enlarges. */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new PhotoError('That file isn’t a photo this phone can open.'));
    image.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}

/** A part of a photo, in the photo's own pixels. */
export interface PhotoArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

function drawAsBase64(
  image: HTMLImageElement,
  size: { width: number; height: number },
  type: 'image/jpeg' | 'image/png',
  area?: PhotoArea,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError('This phone couldn’t prepare the photo. Try again.');
  if (area) context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height);
  else context.drawImage(image, 0, 0, size.width, size.height);
  return canvas.toDataURL(type, JPEG_QUALITY).replace(/^data:image\/(jpeg|png);base64,/, '');
}

/** The photo as JPEG base64 without the `data:` prefix, ready to send to the shop script. */
export async function shrinkPhoto(file: Blob, maxSide = PHOTO_MAX_SIDE): Promise<string> {
  const image = await loadImage(file);
  return drawAsBase64(image, fitWithin(image.naturalWidth, image.naturalHeight, maxSide), 'image/jpeg');
}

/** Keeps a crop inside the photo, in whole pixels, at least 1 px each way. */
export function clampArea(area: PhotoArea, width: number, height: number): PhotoArea {
  const x = Math.min(Math.max(0, Math.round(area.x)), width - 1);
  const y = Math.min(Math.max(0, Math.round(area.y)), height - 1);
  return { x, y, width: Math.max(1, Math.min(Math.round(area.width), width - x)), height: Math.max(1, Math.min(Math.round(area.height), height - y)) };
}

/** Just the chosen part of the photo (BLOG-09), shrunk like `shrinkPhoto`, as JPEG base64. */
export async function cropPhoto(file: Blob, area: PhotoArea, maxSide = PHOTO_MAX_SIDE): Promise<string> {
  const image = await loadImage(file);
  const part = clampArea(area, image.naturalWidth, image.naturalHeight);
  return drawAsBase64(image, fitWithin(part.width, part.height, maxSide), 'image/jpeg', part);
}

/** Big enough for the storefront header and an iPhone Home Screen icon. */
export const LOGO_MAX_SIDE = 512;
export const LOGO_ACCEPT = 'image/jpeg,image/png,image/svg+xml';

/** How a logo file is sent: JPEG stays JPEG; PNG and SVG become PNG so see-through parts stay see-through. */
export function logoOutputType(fileType: string): 'image/jpeg' | 'image/png' | null {
  switch (fileType) {
    case 'image/jpeg':
      return 'image/jpeg';
    case 'image/png':
    case 'image/svg+xml':
      return 'image/png';
    default:
      return null;
  }
}

/** An SVG without its own width and height reports 0 × 0; draw it as a square. */
export function logoSize(width: number, height: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: LOGO_MAX_SIDE, height: LOGO_MAX_SIDE };
  return fitWithin(width, height, LOGO_MAX_SIDE);
}

/** The header shows logos 48 px tall, so a 96 px outline stays sharp on iPhone screens (SF-HEADER-03). */
export const LOGO_MASK_HEIGHT = 96;

/** The outline's size: 96 px tall at most and no more than 4 times as wide, keeping the shape. */
export function logoMaskSize(width: number, height: number, maxHeight = LOGO_MASK_HEIGHT): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: maxHeight, height: maxHeight };
  const scale = Math.min(1, maxHeight / height, (maxHeight * 4) / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The logo as JPEG or PNG base64 without the `data:` prefix. SVG logos are drawn into a PNG here. */
export async function prepareLogo(file: Blob): Promise<{ image: string; mask?: string }> {
  const type = logoOutputType(file.type);
  if (!type) throw new PhotoError('The logo must be a JPEG, PNG or SVG image.');
  const image = await loadImage(file);
  const base64 = drawAsBase64(image, logoSize(image.naturalWidth, image.naturalHeight), type);
  if (file.type !== 'image/svg+xml') return { image: base64 };
  // An SVG also gets a small see-through outline, so the header can show it in one color.
  for (const height of [LOGO_MASK_HEIGHT, LOGO_MASK_HEIGHT / 2]) {
    const mask = drawAsBase64(image, logoMaskSize(image.naturalWidth, image.naturalHeight, height), 'image/png');
    if (mask.length <= LOGO_MASK_MAX_CHARS) return { image: base64, mask };
  }
  return { image: base64 };
}
