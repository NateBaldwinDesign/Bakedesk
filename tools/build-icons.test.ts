import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ICON_SOURCE, ICONS, crc32, decodePng, drawLogoIcon, encodePng, renderIcons, shrink, type Image } from './build-icons';

/** Splits a PNG into its chunks, checking each chunk's checksum. */
function readChunks(png: Buffer) {
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks: Record<string, Buffer> = {};
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const body = png.subarray(at + 4, at + 8 + length);
    expect(png.readUInt32BE(at + 8 + length)).toBe(crc32(body));
    chunks[body.subarray(0, 4).toString('ascii')] = body.subarray(4);
    at += length + 12;
  }
  return chunks;
}

/** A see-through square with an opaque square of `color` in the middle half. */
function logo(size: number, color: [number, number, number]): Image {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = size / 4; y < (size * 3) / 4; y++) {
    for (let x = size / 4; x < (size * 3) / 4; x++) rgba.set([...color, 255], (y * size + x) * 4);
  }
  return { width: size, height: size, rgba };
}

const pixel = (image: Image, x: number, y: number) => [...image.rgba.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];

describe('build-icons', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('reads back the PNGs it writes, with and without see-through parts', () => {
    const image = logo(8, [10, 200, 30]);
    expect(decodePng(encodePng(image, false))).toEqual(image);
    const opaque = decodePng(encodePng(image, true));
    expect(pixel(opaque, 0, 0)).toEqual([0, 0, 0, 255]);
    expect(pixel(opaque, 4, 4)).toEqual([10, 200, 30, 255]);
  });

  it('rejects files it cannot read', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow('not a PNG');
  });

  it('shrinks by averaging, so edges blend instead of going jagged', () => {
    const small = shrink(logo(8, [10, 200, 30]), 4, 4);
    expect(pixel(small, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(small, 2, 2)).toEqual([10, 200, 30, 255]);
    const odd = shrink(logo(8, [10, 200, 30]), 3, 3);
    expect(pixel(odd, 0, 0)[3]).toBeGreaterThan(0);
    expect(pixel(odd, 0, 0)[3]).toBeLessThan(255);
    expect(pixel(odd, 0, 0).slice(0, 3)).toEqual([10, 200, 30]);
  });

  it('puts the logo on a solid background for Home Screen icons, sized to the fill', () => {
    const png = drawLogoIcon(logo(40, [10, 200, 30]), 20, 0.8, '#fefcf3');
    expect(readChunks(png).IHDR![9]).toBe(2);
    const icon = decodePng(png);
    expect(icon.width).toBe(20);
    expect(pixel(icon, 0, 0)).toEqual([0xfe, 0xfc, 0xf3, 255]);
    expect(pixel(icon, 10, 10)).toEqual([10, 200, 30, 255]);
    // The logo is 16 px wide, so its green middle half runs from 6 to 13.
    expect(pixel(icon, 5, 10)).toEqual([0xfe, 0xfc, 0xf3, 255]);
    expect(pixel(icon, 6, 10)).toEqual([10, 200, 30, 255]);
  });

  it('keeps the tab icon see-through', () => {
    const png = drawLogoIcon(logo(40, [10, 200, 30]), 20, 1, null);
    expect(readChunks(png).IHDR![9]).toBe(6);
    expect(pixel(decodePng(png), 0, 0)[3]).toBe(0);
    expect(inflateSync(readChunks(png).IDAT!).length).toBe((20 * 4 + 1) * 20);
  });

  it('keeps the published icons in sync with the logo and the default theme (run `npm run icons`)', () => {
    const source = decodePng(readFileSync(ICON_SOURCE));
    const icons = renderIcons(source);
    expect(icons.map(({ file }) => file)).toEqual(ICONS.map(({ file }) => file));
    for (const { file, png } of icons) {
      expect(readFileSync(new URL(`../public/icons/${file}`, import.meta.url)).equals(png), file).toBe(true);
    }
  });
});
