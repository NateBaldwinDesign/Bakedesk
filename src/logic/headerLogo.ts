/**
 * Which logo the storefront header shows, and its one-color version (SF-HEADER-01 to SF-HEADER-03).
 * An SVG logo is saved with a small see-through outline of its shape (its "mask"). The header can fill that
 * shape with a color the baker picks, one for light mode and one for dark mode.
 */
import { z } from 'zod';
import { hexColorSchema } from './contracts';
import { photoUrlFor, PNG_BASE64 } from './drive';
import { boolCell } from './sheetCells';
import type { HeaderLogo } from './storefrontContracts';

/** Plenty for a 96 px tall outline; keeps the Sheet cell and the storefront reply small. */
export const LOGO_MASK_MAX_CHARS = 20_000;
export const logoMaskSchema = z.string().max(LOGO_MASK_MAX_CHARS).regex(PNG_BASE64);

/** The Settings keys behind each header logo choice. */
export const HEADER_LOGO_KEYS: Record<HeaderLogo, { file: string; mask: string }> = {
  logo: { file: 'logo_file_id', mask: 'logo_mask' },
  header: { file: 'header_logo_file_id', mask: 'header_logo_mask' },
  header2: { file: 'header_logo_2_file_id', mask: 'header_logo_2_mask' },
};

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isLogoColor = (value: string | undefined): boolean => HEX.test((value ?? '').trim());

const choiceOf = (choice: string | undefined): HeaderLogo => {
  const clean = (choice ?? '').trim();
  return clean === 'header' || clean === 'header2' ? clean : 'logo';
};

/** The logo a choice really shows: a header logo that isn't uploaded falls back to the main logo. */
export function headerLogoPick(settings: Record<string, string>, choice: string | undefined): HeaderLogo {
  const picked = choiceOf(choice);
  return photoUrlFor(settings[HEADER_LOGO_KEYS[picked].file]) ? picked : 'logo';
}

/** The picked logo's saved outline, or '' when it wasn't an SVG (or was added before SF-HEADER-03). */
export function headerLogoMask(settings: Record<string, string>, choice: string | undefined): string {
  const mask = (settings[HEADER_LOGO_KEYS[headerLogoPick(settings, choice)].mask] ?? '').trim();
  return logoMaskSchema.safeParse(mask).success ? mask : '';
}

export interface HeaderLogoLook {
  url: string;
  /** Both set only when the logo is shown in one color. */
  mask?: string;
  color?: string;
}

/** What the header shows for one mode: the logo link, plus its outline and color when the baker picked one. */
export function headerLogoLook(settings: Record<string, string>, choice: string | undefined, color: string | undefined): HeaderLogoLook {
  const url = photoUrlFor(settings[HEADER_LOGO_KEYS[headerLogoPick(settings, choice)].file]);
  const mask = headerLogoMask(settings, choice);
  return url && mask && isLogoColor(color) ? { url, mask, color: (color ?? '').trim().toUpperCase() } : { url };
}

export const sameLook = (a: HeaderLogoLook, b: HeaderLogoLook): boolean => a.url === b.url && a.mask === b.mask && a.color === b.color;

/** The header logo fields the storefront and the order page share; older shop scripts leave them out (SF-HEADER-01 to 03, INV-HEADER-01). */
export const shopHeaderSchema = z.object({
  /** The logo in the header; missing from older shop scripts, which show logoUrl (SF-HEADER-01). */
  headerLogoUrl: z.string().optional(),
  /** The header logo in dark mode, only when it differs from headerLogoUrl (SF-HEADER-02). */
  headerLogoDarkUrl: z.string().optional(),
  /** An SVG header logo's outline and the one color to fill it with, per mode (SF-HEADER-03). */
  headerLogoMask: logoMaskSchema.optional(),
  headerLogoColor: hexColorSchema.optional(),
  headerLogoDarkMask: logoMaskSchema.optional(),
  headerLogoDarkColor: hexColorSchema.optional(),
  /** Whether the shop name shows beside the header logo (SF-HEADER-01). */
  headerNameOn: z.boolean().default(true),
});
export type ShopHeader = z.infer<typeof shopHeaderSchema>;

/** The header logo fields from the baker's Settings, light and dark. */
export function shopHeader(settings: Record<string, string>): ShopHeader {
  const light = headerLogoLook(settings, settings.header_logo, settings.header_logo_color);
  const darkChoice = (settings.header_logo_dark ?? '').trim() || settings.header_logo;
  const dark = headerLogoLook(settings, darkChoice, settings.header_logo_color_dark);
  const darkDiffers = !sameLook(light, dark);
  const nameSetting = (settings.header_name_on ?? '').trim();
  return {
    headerLogoUrl: light.url,
    headerLogoMask: light.mask,
    headerLogoColor: light.color,
    headerLogoDarkUrl: darkDiffers ? dark.url : undefined,
    headerLogoDarkMask: darkDiffers ? dark.mask : undefined,
    headerLogoDarkColor: darkDiffers ? dark.color : undefined,
    headerNameOn: nameSetting === '' || (boolCell.safeParse(nameSetting).data ?? true),
  };
}

/** A PNG's width and height from its header, or null when the text isn't a PNG. */
export function pngSize(base64: string): { width: number; height: number } | null {
  if (!PNG_BASE64.test(base64)) return null;
  let bytes: string;
  try {
    bytes = atob(base64.slice(0, 32));
  } catch {
    return null;
  }
  const read = (at: number) => ((bytes.charCodeAt(at) << 24) | (bytes.charCodeAt(at + 1) << 16) | (bytes.charCodeAt(at + 2) << 8) | bytes.charCodeAt(at + 3)) >>> 0;
  const width = read(16);
  const height = read(20);
  return width > 0 && height > 0 ? { width, height } : null;
}
