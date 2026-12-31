/** Drive photo links (plan Section 7, spike P0-S5). Shared by the shop script and the photo link test. */

/** Drive file IDs are long runs of letters, digits, `-` and `_`. */
export const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{20,200}$/;

/** JPEG as base64 without the `data:` prefix. JPEG base64 always starts with `/9j/`. */
export const JPEG_BASE64 = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
/** PNG as base64 without the `data:` prefix. PNG base64 always starts with `iVBORw0KGgo`. */
export const PNG_BASE64 = /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/;
/** How many base64 characters a file of `bytes` takes. */
export const base64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

export const PHOTO_LINK_STYLES = ['thumbnail', 'lh3'] as const;
export type PhotoLinkStyle = (typeof PHOTO_LINK_STYLES)[number];

/** The style saved in `image_url` until the photo link test (P0-S5) picks one. */
export const PHOTO_LINK_STYLE: PhotoLinkStyle = 'thumbnail';

export function drivePhotoUrl(fileId: string, style: PhotoLinkStyle = PHOTO_LINK_STYLE): string {
  if (!DRIVE_FILE_ID.test(fileId)) throw new Error('Not a Drive file ID.');
  switch (style) {
    case 'thumbnail':
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
    case 'lh3':
      return `https://lh3.googleusercontent.com/d/${fileId}=w1000`;
  }
}

/** Photo widths in pixels: cards fill half a phone screen at 3× sharpness, thumbnails are tiny squares, `full` spans the page. */
export const PHOTO_WIDTH = { card: 640, thumb: 200, full: 1600 } as const;

const THUMBNAIL_SIZE = /^(https:\/\/drive\.google\.com\/thumbnail\?id=[A-Za-z0-9_-]+&sz=w)\d+$/;
const LH3_SIZE = /^(https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+=w)\d+$/;

/** The same Drive photo at a smaller width, so cards and lists download less. Other links are returned unchanged. */
export function photoAtWidth(url: string, width: number): string {
  const match = THUMBNAIL_SIZE.exec(url) ?? LH3_SIZE.exec(url);
  return match ? `${match[1]}${width}` : url;
}

/**
 * The same Drive photo straight from Google's image server, at `width`. The usual thumbnail link redirects first, and
 * the redirect doesn't let a page read the picture; this one does. '' for a link that isn't a Drive photo.
 */
export function directPhotoUrl(url: string, width: number): string {
  const id = /[?&]id=([A-Za-z0-9_-]+)/.exec(THUMBNAIL_SIZE.test(url) ? url : '')?.[1] ?? /\/d\/([A-Za-z0-9_-]+)=w/.exec(LH3_SIZE.test(url) ? url : '')?.[1];
  return id ? `https://lh3.googleusercontent.com/d/${id}=w${width}` : '';
}

export const driveFileUrl = (fileId: string): string => `https://drive.google.com/file/d/${fileId}/view`;

/** A photo link for a Drive file ID from the Sheet, or '' when the cell is blank or isn't a file ID. */
export const photoUrlFor = (fileId: string | undefined): string =>
  fileId && DRIVE_FILE_ID.test(fileId.trim()) ? drivePhotoUrl(fileId.trim()) : '';

/** The Drive file IDs of every photo in some HTML, each once, from either kind of photo link. */
export function photoIdsIn(html: string): string[] {
  const links = html.matchAll(/drive\.google\.com\/thumbnail\?id=([A-Za-z0-9_-]{20,200})|lh3\.googleusercontent\.com\/d\/([A-Za-z0-9_-]{20,200})/g);
  return [...new Set([...links].map((match) => match[1] ?? match[2] ?? ''))];
}
