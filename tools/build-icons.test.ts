import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BAKERY_ICONS } from '../src/components/bakeryIcons';
import { DEFAULT_SHOP_THEME } from '../src/theme/generated/defaultTheme';
import { crc32, drawFavicon, drawIcon } from './build-icons';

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

describe('build-icons', () => {
  it('draws the loader Wheat artwork with the supplied default colors', () => {
    const svg = drawFavicon('#4f5d2f', '#ffffff');
    const wheat = renderToStaticMarkup(createElement(BAKERY_ICONS[1]));
    expect(svg.match(/<path\b[^>]*>/g)).toEqual(wheat.match(/<path\b[^>]*>/g));
    expect(svg).toContain('fill="#4f5d2f"');
    expect(svg).toContain('stroke="#ffffff"');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it('keeps the published default favicon in sync with the generator and default theme', () => {
    const { accent, textOnAccent } = DEFAULT_SHOP_THEME.roles.light;
    expect(readFileSync(new URL('../public/icons/favicon.svg', import.meta.url), 'utf8'))
      .toBe(drawFavicon(accent, textOnAccent));
  });

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('draws a valid PNG with the background at the edge and the disc in the middle', () => {
    const { IHDR, IDAT, IEND } = readChunks(drawIcon(20, '#4f5d2f', '#ffffff'));
    expect(IHDR!.readUInt32BE(0)).toBe(20);
    expect(IHDR!.readUInt32BE(4)).toBe(20);
    expect(IEND).toBeDefined();

    const raw = inflateSync(IDAT!);
    const row = 20 * 3 + 1;
    const pixel = (x: number, y: number) => [...raw.subarray(y * row + 1 + x * 3, y * row + 4 + x * 3)];
    expect(raw.length).toBe(row * 20);
    expect(pixel(0, 0)).toEqual([0x4f, 0x5d, 0x2f]);
    expect(pixel(10, 10)).toEqual([255, 255, 255]);
  });
});
