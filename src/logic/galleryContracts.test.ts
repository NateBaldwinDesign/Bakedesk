import { describe, expect, it } from 'vitest';
import { galleryAddPayload, publicGallery, type GalleryItem } from './galleryContracts';

const item = (n: number, changes: Partial<GalleryItem> = {}): GalleryItem => ({
  galleryId: `gal${n}`,
  goodId: `g${n}`,
  goodName: `Good ${n}`,
  imageUrl: `https://photo/${n}`,
  ownPhoto: true,
  ...changes,
});

describe('publicGallery (SF-R03)', () => {
  it('includes standalone captions alongside good photos in the existing public shape', () => {
    expect(publicGallery([item(1), item(2, { goodId: '', goodName: 'Our farm', ownPhoto: false }), item(3)]))
      .toContainEqual({ goodName: 'Our farm', imageUrl: 'https://photo/2' });
  });
  it('keeps the order and shows only the name and photo', () => {
    expect(publicGallery([item(1), item(2), item(3)])).toEqual([
      { goodName: 'Good 1', imageUrl: 'https://photo/1' },
      { goodName: 'Good 2', imageUrl: 'https://photo/2' },
      { goodName: 'Good 3', imageUrl: 'https://photo/3' },
    ]);
  });

  describe('standalone gallery uploads', () => {
    const image = '/9j/AAAA';
    it('accepts an upload with a trimmed caption and no good', () => {
      expect(galleryAddPayload.parse({ goodId: '', image, caption: '  Our farm  ' })).toMatchObject({ goodId: '', caption: 'Our farm' });
    });

    it.each([
      { goodId: '', image },
      { goodId: '', image, caption: ' ' },
      { goodId: '', image: '', caption: 'Our farm' },
      { goodId: '', image, caption: 'a'.repeat(161) },
    ])('refuses incomplete standalone photos or oversized captions', (payload) => {
      expect(galleryAddPayload.safeParse(payload).success).toBe(false);
    });
  });

  it('skips photos of gone goods or with no photo, and hides the gallery below 3', () => {
    const items = [item(1), item(2, { goodName: '' }), item(3, { imageUrl: '' }), item(4)];
    expect(publicGallery(items)).toEqual([]);
    expect(publicGallery([...items, item(5)]).map((photo) => photo.goodName)).toEqual(['Good 1', 'Good 4', 'Good 5']);
  });

  it('shows at most 6', () => {
    expect(publicGallery([1, 2, 3, 4, 5, 6, 7].map((n) => item(n)))).toHaveLength(6);
  });
});
