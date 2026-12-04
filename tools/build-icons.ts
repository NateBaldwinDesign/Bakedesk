/**
 * Draws the default-theme icons: Wheat for the browser tab, discs for the existing app icons.
 * Run with `npm run icons` after the default theme changes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IconWheat } from '@tabler/icons-react';
import { DEFAULT_SHOP_THEME } from '../src/theme/generated/defaultTheme';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** Encodes 8-bit RGB pixels (row by row, 3 bytes each) as a PNG. */
export function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit, truecolor, default compression, filter and interlace
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // no filter
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
}

const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

export function drawFavicon(background: string, foreground: string): string {
  return renderToStaticMarkup(createElement('svg', {
    xmlns: 'http://www.w3.org/2000/svg', width: 32, height: 32, viewBox: '0 0 32 32',
  },
  createElement('rect', { width: 32, height: 32, fill: background }),
  createElement(IconWheat, { x: 4, y: 4, size: 24, color: foreground, stroke: 2 }))) + '\n';
}

/** A centered disc, 4x4 supersampled for smooth edges. It stays inside the maskable safe zone. */
export function drawIcon(size: number, background: string, foreground: string): Buffer {
  const bg = hexToRgb(background);
  const fg = hexToRgb(foreground);
  const radius = size * 0.28;
  const center = size / 2;
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inside = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const dx = x + (sx + 0.5) / 4 - center;
          const dy = y + (sy + 0.5) / 4 - center;
          if (dx * dx + dy * dy <= radius * radius) inside++;
        }
      }
      const t = inside / 16;
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = Math.round(bg[c]! * (1 - t) + fg[c]! * t);
    }
  }
  return encodePng(size, size, rgb);
}

export const ICONS = [
  { file: 'apple-touch-icon-180.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-512-maskable.png', size: 512 },
];

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { accent, textOnAccent } = DEFAULT_SHOP_THEME.roles.light;
  const dir = new URL('../public/icons/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const { file, size } of ICONS) writeFileSync(new URL(file, dir), drawIcon(size, accent, textOnAccent));
  writeFileSync(new URL('favicon.svg', dir), drawFavicon(accent, textOnAccent));
  console.log(`Wrote ${ICONS.length} app icons and the Wheat favicon to public/icons/`);
}
