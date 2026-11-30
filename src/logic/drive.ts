/** Drive photo links (plan Section 7, spike P0-S5). Shared by the shop script and the photo link test. */

/** Drive file IDs are long runs of letters, digits, `-` and `_`. */
export const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{20,200}$/;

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

export const driveFileUrl = (fileId: string): string => `https://drive.google.com/file/d/${fileId}/view`;
