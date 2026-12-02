import { describe, expect, it } from 'vitest';
import { publicGallery, type GalleryItem } from './galleryContracts';

const item = (n: number, changes: Partial<GalleryItem> = {}): GalleryItem => ({
  galleryId: `gal${n}`,
  goodId: `g${n}`,
  goodName: `Good ${n}`,
  imageUrl: `https://photo/${n}`,
  ownPhoto: true,
  ...changes,
});

describe('publicGallery (SF-R03)', () => {
  it('keeps the order and shows only the name and photo', () => {
    expect(publicGallery([item(1), item(2), item(3)])).toEqual([
      { goodName: 'Good 1', imageUrl: 'https://photo/1' },
      { goodName: 'Good 2', imageUrl: 'https://photo/2' },
      { goodName: 'Good 3', imageUrl: 'https://photo/3' },
    ]);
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
