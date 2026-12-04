/**
 * Draws the site's icons from the shop logo in brand/icon-source.png (D-140): the see-through browser tab icon,
 * and the Home Screen and app icons on the default theme's light background. Run with `npm run icons` after
 * changing the logo or the site's built-in colors.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { DEFAULT_SHOP_THEME } from '../src/theme/generated/defaultTheme';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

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

/** An image as 8-bit RGBA pixels, row by row, with straight (not premultiplied) alpha. */
export interface Image {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** Encodes an image as a PNG: RGBA when `opaque` is false, otherwise RGB with the alpha dropped. */
export function encodePng({ width, height, rgba }: Image, opaque: boolean): Buffer {
  const channels = opaque ? 3 : 4;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, opaque ? 2 : 6, 0, 0, 0], 8); // 8-bit, truecolor (with alpha), default compression, filter and interlace
  const stride = width * channels + 1;
  const raw = Buffer.alloc(stride * height);
  for (let i = 0; i < width * height; i++) {
    const at = Math.floor(i / width) * stride + 1 + (i % width) * channels;
    for (let c = 0; c < channels; c++) raw[at + c] = rgba[i * 4 + c]!;
  }
  return Buffer.concat([
    Buffer.from(PNG_SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Reads an 8-bit RGB or RGBA PNG without interlacing, the kind image editors save by default. */
export function decodePng(png: Uint8Array): Image {
  const bytes = Buffer.from(png);
  if (PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) throw new Error('The icon source is not a PNG file.');
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('ascii', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, colorType, , , interlace] = body.subarray(8);
      channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new Error('The icon source must be an 8-bit RGB or RGBA PNG without interlacing.');
      }
    } else if (type === 'IDAT') data.push(body);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x]!;
      const left = x >= channels ? pixels[y * stride + x - channels]! : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x]! : 0;
      const upLeft = y > 0 && x >= channels ? pixels[(y - 1) * stride + x - channels]! : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter!];
      if (predictor === undefined) throw new Error('The icon source PNG is damaged.');
      pixels[y * stride + x] = (value + predictor) & 0xff;
    }
  }
  if (channels === 4) return { width, height, rgba: pixels };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) rgba.set([pixels[i * 3]!, pixels[i * 3 + 1]!, pixels[i * 3 + 2]!, 255], i * 4);
  return { width, height, rgba };
}

/** For each output pixel along one side, the source pixels it covers and how much of each. */
function coverage(from: number, to: number): { index: number; weight: number }[][] {
  const scale = from / to;
  return Array.from({ length: to }, (_, i) => {
    const start = i * scale;
    const end = Math.min(from, (i + 1) * scale);
    const parts: { index: number; weight: number }[] = [];
    for (let s = Math.floor(start); s < end; s++) parts.push({ index: s, weight: Math.min(end, s + 1) - Math.max(start, s) });
    return parts;
  });
}

/** Shrinks an image to the given size by averaging the pixels each new pixel covers, weighting colors by alpha. */
export function shrink(image: Image, width: number, height: number): Image {
  const columns = coverage(image.width, width);
  const rows = coverage(image.height, height);
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      let area = 0;
      for (const row of rows[y]!) {
        for (const column of columns[x]!) {
          const weight = row.weight * column.weight;
          const at = (row.index * image.width + column.index) * 4;
          const alpha = image.rgba[at + 3]! * weight;
          for (let c = 0; c < 3; c++) sum[c]! += image.rgba[at + c]! * alpha;
          sum[3]! += alpha;
          area += weight;
        }
      }
      const out = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) rgba[out + c] = sum[3]! > 0 ? Math.round(sum[c]! / sum[3]!) : 0;
      rgba[out + 3] = Math.round(sum[3]! / area);
    }
  }
  return { width, height, rgba };
}

const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * A square icon with the logo centered, its longer side `fill` of the icon's width. With a background the icon is
 * solid (iPhone turns see-through parts of Home Screen icons black); without one it stays see-through.
 */
export function drawLogoIcon(logo: Image, size: number, fill: number, background: string | null): Buffer {
  const scale = (size * fill) / Math.max(logo.width, logo.height);
  const art = shrink(logo, Math.max(1, Math.round(logo.width * scale)), Math.max(1, Math.round(logo.height * scale)));
  const left = Math.floor((size - art.width) / 2);
  const top = Math.floor((size - art.height) / 2);
  const bg = background ? hexToRgb(background) : null;
  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) if (bg) rgba.set([bg[0]!, bg[1]!, bg[2]!, 255], i * 4);
  for (let y = 0; y < art.height; y++) {
    for (let x = 0; x < art.width; x++) {
      const from = (y * art.width + x) * 4;
      const to = ((top + y) * size + left + x) * 4;
      const alpha = art.rgba[from + 3]! / 255;
      if (!bg) rgba.set(art.rgba.subarray(from, from + 4), to);
      else for (let c = 0; c < 3; c++) rgba[to + c] = Math.round(art.rgba[from + c]! * alpha + bg[c]! * (1 - alpha));
    }
  }
  return encodePng({ width: size, height: size, rgba }, bg !== null);
}

/**
 * The icons and how much of each the logo fills. Home Screen and app icons leave a margin for rounded corners;
 * the maskable icon keeps the logo inside the middle 80% circle Android may crop to; the tab icon is edge to edge.
 */
export const ICONS = [
  { file: 'apple-touch-icon-180.png', size: 180, fill: 0.88, solid: true },
  { file: 'icon-192.png', size: 192, fill: 0.88, solid: true },
  { file: 'icon-512.png', size: 512, fill: 0.88, solid: true },
  { file: 'icon-512-maskable.png', size: 512, fill: 0.8, solid: true },
  { file: 'favicon.png', size: 64, fill: 1, solid: false },
] as const;

export const ICON_SOURCE = new URL('../brand/icon-source.png', import.meta.url);

/** Every icon file and its contents, drawn from the logo on the default theme's light background. */
export function renderIcons(logo: Image): { file: string; png: Buffer }[] {
  const { background } = DEFAULT_SHOP_THEME.roles.light;
  return ICONS.map(({ file, size, fill, solid }) => ({ file, png: drawLogoIcon(logo, size, fill, solid ? background : null) }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = new URL('../public/icons/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const icons = renderIcons(decodePng(readFileSync(ICON_SOURCE)));
  for (const { file, png } of icons) writeFileSync(new URL(file, dir), png);
  console.log(`Wrote ${icons.length} icons from brand/icon-source.png to public/icons/`);
}
