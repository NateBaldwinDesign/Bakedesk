import { describe, expect, it } from 'vitest';
import { clampArea, fitWithin, LOGO_MAX_SIDE, logoMaskSize, logoOutputType, logoSize } from './photo';

describe('fitWithin', () => {
  it('shrinks the longer side to the limit and keeps the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });

  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('logo files (SF-01)', () => {
  it('keeps JPEG, turns PNG and SVG into PNG, and refuses anything else', () => {
    expect(logoOutputType('image/jpeg')).toBe('image/jpeg');
    expect(logoOutputType('image/png')).toBe('image/png');
    expect(logoOutputType('image/svg+xml')).toBe('image/png');
    expect(logoOutputType('image/gif')).toBeNull();
    expect(logoOutputType('')).toBeNull();
  });

  it('fits big logos in 512 px and draws an SVG with no size as a square', () => {
    expect(logoSize(2000, 1000)).toEqual({ width: LOGO_MAX_SIDE, height: 256 });
    expect(logoSize(0, 0)).toEqual({ width: LOGO_MAX_SIDE, height: LOGO_MAX_SIDE });
  });
});

describe('logoMaskSize (SF-HEADER-03)', () => {
  it('keeps the outline 96 px tall and at most 4 times as wide, never enlarging', () => {
    expect(logoMaskSize(512, 128)).toEqual({ width: 384, height: 96 });
    expect(logoMaskSize(2000, 100)).toEqual({ width: 384, height: 19 });
    expect(logoMaskSize(40, 40)).toEqual({ width: 40, height: 40 });
    expect(logoMaskSize(0, 0, 48)).toEqual({ width: 48, height: 48 });
  });
});

describe('clampArea (BLOG-09)', () => {
  it('keeps a crop inside the photo in whole pixels', () => {
    expect(clampArea({ x: 10.4, y: 20.6, width: 99.5, height: 50.2 }, 1000, 800)).toEqual({ x: 10, y: 21, width: 100, height: 50 });
    expect(clampArea({ x: -5, y: 790, width: 2000, height: 50 }, 1000, 800)).toEqual({ x: 0, y: 790, width: 1000, height: 10 });
    expect(clampArea({ x: 0, y: 0, width: 0, height: 0 }, 10, 10)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
});
