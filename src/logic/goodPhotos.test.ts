import { describe, expect, it } from 'vitest';
import { goodPhotoCellSchema, goodPhotoListSchema, photosOf } from './goodPhotos';

const first = { fileId: 'a'.repeat(24), url: 'https://example.com/first.jpg' };
const second = { fileId: '', url: 'https://example.com/second.jpg' };

describe('item photo lists', () => {
  it('keeps legacy and URL-only covers without filling an explicitly empty list', () => {
    expect(photosOf({ imageFileId: first.fileId, imageUrl: first.url })).toEqual([first]);
    expect(photosOf({ imageUrl: second.url })).toEqual([second]);
    expect(photosOf({ imageUrl: first.url, images: [] })).toEqual([]);
    expect(photosOf({ imageUrl: '' })).toEqual([]);
  });

  it('preserves order and refuses duplicates, unsafe URLs, bad IDs and a seventh photo', () => {
    expect(goodPhotoListSchema.parse([second, first])).toEqual([second, first]);
    expect(goodPhotoListSchema.safeParse([first, first]).success).toBe(false);
    expect(goodPhotoListSchema.safeParse([first, { ...first, url: second.url }]).success).toBe(false);
    expect(goodPhotoListSchema.safeParse([{ fileId: '', url: 'javascript:alert(1)' }]).success).toBe(false);
    expect(goodPhotoListSchema.safeParse([{ ...first, fileId: 'bad' }]).success).toBe(false);
    const six = Array.from({ length: 6 }, (_, index) => ({ fileId: '', url: `https://example.com/${index}.jpg` }));
    expect(goodPhotoListSchema.parse(six)).toHaveLength(6);
    expect(goodPhotoListSchema.safeParse([...six, second]).success).toBe(false);
  });

  it('distinguishes an old blank cell from an empty list and reports malformed saved data', () => {
    expect(goodPhotoCellSchema.parse('')).toBeUndefined();
    expect(goodPhotoCellSchema.parse('[]')).toEqual([]);
    expect(goodPhotoCellSchema.parse(JSON.stringify([first]))).toEqual([first]);
    expect(goodPhotoCellSchema.safeParse('{bad').success).toBe(false);
    expect(goodPhotoCellSchema.safeParse('{}').success).toBe(false);
  });
});
