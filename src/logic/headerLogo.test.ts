import { describe, expect, it } from 'vitest';
import { headerLogoLook, headerLogoMask, headerLogoPick, pngSize, sameLook } from './headerLogo';

/** A PNG header for a picture of the given size, as base64. */
function pngOf(width: number, height: number): string {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes.toString('base64');
}

const MAIN = 'mainLogoFileId_123456789';
const HEADER = 'headerLogoFileId_1234567';
const MASK = pngOf(192, 48);

describe('header logo choice', () => {
  it('falls back to the main logo when the picked header logo is missing', () => {
    expect(headerLogoPick({ logo_file_id: MAIN }, 'header')).toBe('logo');
    expect(headerLogoPick({ logo_file_id: MAIN, header_logo_file_id: HEADER }, 'header')).toBe('header');
    expect(headerLogoPick({ header_logo_2_file_id: HEADER }, ' header2 ')).toBe('header2');
  });

  it('reads the outline of the logo really shown, and ignores one that is not a PNG', () => {
    const settings = { logo_file_id: MAIN, logo_mask: MASK, header_logo_mask: MASK };
    expect(headerLogoMask(settings, 'logo')).toBe(MASK);
    // No header logo file, so the main logo and its outline show.
    expect(headerLogoMask(settings, 'header')).toBe(MASK);
    expect(headerLogoMask({ logo_file_id: MAIN, logo_mask: '=HYPERLINK("x")' }, 'logo')).toBe('');
  });
});

describe('headerLogoLook', () => {
  const settings = { logo_file_id: MAIN, header_logo_file_id: HEADER, header_logo_mask: MASK };

  it('adds the outline and color only for an SVG logo with a valid color', () => {
    const look = headerLogoLook(settings, 'header', ' #a4462a ');
    expect(look).toEqual({ url: expect.stringContaining(HEADER), mask: MASK, color: '#A4462A' });
    expect(headerLogoLook(settings, 'header', '')).toEqual({ url: expect.stringContaining(HEADER) });
    expect(headerLogoLook(settings, 'header', 'red')).toEqual({ url: expect.stringContaining(HEADER) });
    // The main logo has no outline, so it keeps its own colors.
    expect(headerLogoLook(settings, 'logo', '#A4462A')).toEqual({ url: expect.stringContaining(MAIN) });
  });

  it('compares looks', () => {
    expect(sameLook(headerLogoLook(settings, 'header', '#111111'), headerLogoLook(settings, 'header', '#111111'))).toBe(true);
    expect(sameLook(headerLogoLook(settings, 'header', '#111111'), headerLogoLook(settings, 'header', '#EEEEEE'))).toBe(false);
  });
});

describe('pngSize', () => {
  it('reads the width and height from a PNG header', () => {
    expect(pngSize(pngOf(192, 48))).toEqual({ width: 192, height: 48 });
    expect(pngSize('/9j/4AAQ')).toBeNull();
  });
});
