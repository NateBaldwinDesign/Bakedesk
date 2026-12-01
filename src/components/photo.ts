/**
 * Shrinks a photo in the browser before upload (plan Section 7): JPEG at 0.8, at most 1,600 px on the long side
 * for goods photos, or the size passed in (1,280 px for customers' inspiration photos).
 */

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

/** The photo as JPEG base64 without the `data:` prefix, ready to send to the shop script. */
export async function shrinkPhoto(file: Blob, maxSide = PHOTO_MAX_SIDE): Promise<string> {
  const image = await loadImage(file);
  const size = fitWithin(image.naturalWidth, image.naturalHeight, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError('This phone couldn’t prepare the photo. Try again.');
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY).replace(/^data:image\/jpeg;base64,/, '');
}
