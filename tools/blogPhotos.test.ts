import { describe, expect, it } from 'vitest';
import { copyBlogPhotos, drivePhotoId, type DownloadPhoto } from './blogPhotos';

const ID = 'a'.repeat(33);
const OTHER = 'b'.repeat(33);
const thumb = (id: string) => `https://drive.google.com/thumbnail?id=${id}&sz=w1000`;
const jpeg = { bytes: new Uint8Array([255, 216, 255]), type: 'image/jpeg' };

describe('copying blog photos (BLOG-06)', () => {
  it('knows Drive photo links and nothing else', () => {
    expect(drivePhotoId(thumb(ID))).toBe(ID);
    expect(drivePhotoId(`https://lh3.googleusercontent.com/d/${ID}=w640`)).toBe(ID);
    expect(drivePhotoId('https://example.com/bread.jpg')).toBeNull();
  });

  it('downloads each Drive photo once, at full width, and skips other links', async () => {
    const asked: string[] = [];
    const saved: string[] = [];
    const download: DownloadPhoto = async (url) => {
      asked.push(url);
      return url.includes(OTHER) ? { bytes: new Uint8Array([1]), type: 'image/png' } : jpeg;
    };
    const paths = await copyBlogPhotos([thumb(ID), `https://lh3.googleusercontent.com/d/${ID}=w640`, thumb(OTHER), 'https://example.com/x.jpg'], download, async (path) => {
      saved.push(path);
    });
    expect(asked).toEqual([`https://lh3.googleusercontent.com/d/${ID}=w1600`, `https://lh3.googleusercontent.com/d/${OTHER}=w1600`]);
    expect(saved).toEqual([`blog/photos/${ID}.jpg`, `blog/photos/${OTHER}.png`]);
    expect([...paths]).toEqual([
      [thumb(ID), `/blog/photos/${ID}.jpg`],
      [`https://lh3.googleusercontent.com/d/${ID}=w640`, `/blog/photos/${ID}.jpg`],
      [thumb(OTHER), `/blog/photos/${OTHER}.png`],
    ]);
  });

  it('keeps the Drive link when a download fails, is not a photo, or cannot be saved', async () => {
    const failing: DownloadPhoto = async (url) => {
      if (url.includes(ID)) throw new Error('offline');
      return { bytes: new Uint8Array([60]), type: 'text/html' };
    };
    expect((await copyBlogPhotos([thumb(ID), thumb(OTHER)], failing, async () => undefined)).size).toBe(0);
    const unsaved = await copyBlogPhotos([thumb(ID)], async () => jpeg, async () => {
      throw new Error('disk full');
    });
    expect(unsaved.size).toBe(0);
  });
});
