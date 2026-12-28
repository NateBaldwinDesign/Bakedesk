/**
 * Copies the blog's Drive photos into the site at build time (BLOG-06, D-233), so readers and share previews load
 * them from the blog's own address instead of Google Drive. A photo that can't be copied keeps its Drive address:
 * nothing here may stop the deploy.
 */
import { directPhotoUrl } from '../src/logic/drive.ts';

/** Where the copies go, under the built site. */
export const BLOG_PHOTOS_DIR = 'blog/photos';
/** Wide enough for a full-width cover on a large screen, and for share previews (1200 px). */
export const BLOG_PHOTO_WIDTH = 1600;
const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export interface Photo {
  bytes: Uint8Array;
  type: string;
}
export type DownloadPhoto = (url: string) => Promise<Photo | null>;
export type SavePhoto = (path: string, bytes: Uint8Array) => Promise<void>;

/** The Drive file ID of a Drive photo link, or null for any other address. */
export function drivePhotoId(url: string): string | null {
  return /\/d\/([A-Za-z0-9_-]+)=w\d+$/.exec(directPhotoUrl(url, BLOG_PHOTO_WIDTH))?.[1] ?? null;
}

/**
 * Downloads each Drive photo once and saves it as `blog/photos/{id}.{jpg|png|webp}`. Returns each copied link's site
 * path ('/blog/photos/...'); links that aren't Drive photos, or fail to download, are left out.
 */
export async function copyBlogPhotos(urls: Iterable<string>, download: DownloadPhoto, save: SavePhoto): Promise<Map<string, string>> {
  const paths = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const url of new Set(urls)) {
    const id = drivePhotoId(url);
    if (!id) continue;
    if (!byId.has(id)) {
      const photo = await download(directPhotoUrl(url, BLOG_PHOTO_WIDTH)).catch(() => null);
      const extension = photo && photo.bytes.length > 0 && photo.bytes.length <= MAX_BYTES ? EXTENSIONS[photo.type.split(';')[0]!.trim()] : undefined;
      let path = '';
      if (photo && extension) {
        path = `${BLOG_PHOTOS_DIR}/${id}.${extension}`;
        try {
          await save(path, photo.bytes);
        } catch {
          path = '';
        }
      }
      if (!path) console.warn(`Blog photo ${id} couldn't be copied, so the page uses its Drive address.`);
      byId.set(id, path ? `/${path}` : '');
    }
    const path = byId.get(id);
    if (path) paths.set(url, path);
  }
  return paths;
}

/** Downloads a photo with Node's fetch; null on any failure. */
export const fetchPhoto: DownloadPhoto = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) return null;
  return { bytes: new Uint8Array(await response.arrayBuffer()), type: response.headers.get('content-type') ?? '' };
};
