/**
 * Plain checks on the color settings the baker types in. No color engine here, so the admin's device reads
 * (FB-05) can use them without loading Chromagentic, which belongs to the Appearance screen only.
 * `theme.ts` re-exports all of this. Only `buildShopTheme` and the pickers' helpers need the engine.
 */

/** Rust red: the default accent for every new shop (D-071). */
export const DEFAULT_ACCENT = '#A4462A';

/** Warm earth (hue 70): the default tint, the earthy look from before D-081 (D-097). */
export const DEFAULT_TINT = '#A37640';

/** The tint value for pure grays. */
export const TINT_NONE = 'none';

/**
 * How light the page is (OKLCH lightness, as a whole percent) in each mode, and how far cards (raised) and
 * dialogs, sheets and menus (floating) step from the layer below (contrast 1 + n/100). The baker sets these on
 * Appearance; the standard values are the owner's: 99 light, 15 dark, 1.05 contrast (D-147).
 */
export interface BackgroundLevels {
  light: number;
  dark: number;
  contrast: number;
}

/** Inside Chromagentic's advice (about 97 to 100 light, 12 to 20 dark), widened a little; darker than 10 looks black. */
export const BACKGROUND_LIMITS: Record<keyof BackgroundLevels, { min: number; max: number }> = {
  light: { min: 90, max: 100 },
  dark: { min: 10, max: 25 },
  // Past 15, increased-contrast mode pushes dialogs so far from the page that text can no longer reach 4.5:1.
  contrast: { min: 0, max: 15 },
};

/** True for a whole number inside that level's limits. */
export function isBackgroundLevel(name: keyof BackgroundLevels, value: unknown): value is number {
  const { min, max } = BACKGROUND_LIMITS[name];
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

const SHORT_HEX = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const LONG_HEX = /^#?([0-9a-f]{6})$/i;

/** Returns `#RRGGBB` in upper case, or null when the input is not a 3- or 6-digit hex color. */
export function normalizeAccent(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  const short = SHORT_HEX.exec(value);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  const long = LONG_HEX.exec(value);
  return long ? `#${long[1]}`.toUpperCase() : null;
}

/** `#RRGGBB` or `none`, or null when the input is neither. */
export function normalizeTint(input: unknown): string | null {
  if (typeof input === 'string' && input.trim().toLowerCase() === TINT_NONE) return TINT_NONE;
  return normalizeAccent(input);
}

/** Bump whenever any engine setting in theme.ts changes, so cached themes are rebuilt. */
export const THEME_GENERATOR_VERSION = 7;

/** The owner's standard page lightness and card contrast (D-147). */
export const DEFAULT_BACKGROUND: BackgroundLevels = { light: 99, dark: 15, contrast: 5 };

/** Reads `background_light`, `background_dark` and `card_contrast` from Settings; blank or unreadable means standard. */
export function resolveBackground(settings: Record<string, string | undefined>): BackgroundLevels {
  const read = (name: keyof BackgroundLevels, raw: string | undefined) => {
    const text = (raw ?? '').trim();
    const value = text === '' ? Number.NaN : Number(text);
    return isBackgroundLevel(name, value) ? value : DEFAULT_BACKGROUND[name];
  };
  return {
    light: read('light', settings.background_light),
    dark: read('dark', settings.background_dark),
    contrast: read('contrast', settings.card_contrast),
  };
}

/** True when every level is the standard one, so the theme is the same as before D-147. */
export const isStandardBackground = (levels: BackgroundLevels) =>
  levels.light === DEFAULT_BACKGROUND.light && levels.dark === DEFAULT_BACKGROUND.dark && levels.contrast === DEFAULT_BACKGROUND.contrast;

/** The tint to theme with from the Sheet's `tint_color`: blank or unreadable means the warm default. */
export function resolveTint(raw: string | undefined): { tint: string; invalid: boolean } {
  if ((raw ?? '').trim() === '') return { tint: DEFAULT_TINT, invalid: false };
  const tint = normalizeTint(raw);
  return tint ? { tint, invalid: false } : { tint: DEFAULT_TINT, invalid: true };
}

/** The secondary color value for "no secondary color": section labels stay the subtle text color. */
export const SECONDARY_NONE = 'none';

/** The secondary color from the Sheet's `secondary_color`: blank or `none` means none; anything unreadable is flagged. */
export function resolveSecondary(raw: string | undefined): { secondary: string; invalid: boolean } {
  if ((raw ?? '').trim() === '') return { secondary: SECONDARY_NONE, invalid: false };
  const secondary = normalizeTint(raw);
  return secondary ? { secondary, invalid: false } : { secondary: SECONDARY_NONE, invalid: true };
}

/** Light and dark modes in which buttons use the baker's exact accent instead of the adjusted one. */
export interface ExactButtons {
  light: boolean;
  dark: boolean;
}

export const ADJUSTED_BUTTONS: ExactButtons = { light: false, dark: false };

/** Reads `exact_buttons_light` and `exact_buttons_dark` (TRUE or FALSE) from Settings; anything else means adjusted. */
export function resolveExactButtons(settings: Record<string, string | undefined>): ExactButtons {
  const yes = (value: string | undefined) => (value ?? '').trim().toUpperCase() === 'TRUE';
  return { light: yes(settings.exact_buttons_light), dark: yes(settings.exact_buttons_dark) };
}
