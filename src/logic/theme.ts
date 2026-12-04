/**
 * Builds a shop's full color system from one accent color with Chromagentic (plan Section 15.3).
 * Pure: no DOM, no React, no Google services. Bundled into the shop script too.
 */
import Color from 'colorjs.io';
import {
  contrast,
  generateTheme,
  harmonizeFeedback,
  type Theme,
  type ThemeConfig,
  type ThemeMode,
} from 'chromagentic';
import chromagenticPackage from '../../vendor/chromagentic/package.json';
import { FEEDBACK_NAMES, type FeedbackName, type ModeRoles, type ShopTheme } from './contracts';

/** Bump whenever any setting below changes, so cached themes are rebuilt. */
export const THEME_GENERATOR_VERSION = 7;

/** Rust red: the default accent for every new shop (D-071). */
export const DEFAULT_ACCENT = '#A4462A';

/** Swatches offered by the accent picker, warm colors first. These are engine inputs, not UI colors. */
export const ACCENT_PRESETS: readonly { name: string; hex: string }[] = [
  { name: 'Rust', hex: '#A4462A' },
  { name: 'Terracotta', hex: '#B5552F' },
  { name: 'Clay', hex: '#9C6B4E' },
  { name: 'Walnut', hex: '#7A4A2B' },
  { name: 'Cocoa', hex: '#5C4033' },
  { name: 'Honey', hex: '#C08A2E' },
  { name: 'Wheat', hex: '#C9A66B' },
  { name: 'Olive', hex: '#4F5D2F' },
  { name: 'Sage', hex: '#7D8F69' },
  { name: 'Plum', hex: '#6E3B5C' },
  { name: 'Slate blue', hex: '#4A5D7E' },
];

/** The tint value for pure grays. */
export const TINT_NONE = 'none';
/** Warm earth (hue 70): the default tint, the earthy look from before D-081 (D-097). */
export const DEFAULT_TINT = '#A37640';

/**
 * Tints offered on Appearance, chosen apart from the accent (D-097). Only each color's hue is used,
 * at a barely visible strength. These are engine inputs, not UI colors.
 */
export const TINT_PRESETS: readonly { name: string; hex: string }[] = [
  { name: 'None', hex: TINT_NONE },
  { name: 'Warm', hex: DEFAULT_TINT },
  { name: 'Sand', hex: '#957E3C' },
  { name: 'Sage', hex: '#638E59' },
  { name: 'Rose', hex: '#B06A6A' },
  { name: 'Slate', hex: '#5584B4' },
  { name: 'Lavender', hex: '#8874AE' },
];

/**
 * Neutral key colors: light, middle and dark ends. The chroma caps are the guardrail that keeps any tint
 * barely visible, so text, borders and status colors read the same as on pure gray (D-097).
 */
const NEUTRAL_KEYS = [
  { l: 0.96, c: 0.012 },
  { l: 0.55, c: 0.02 },
  { l: 0.2, c: 0.012 },
] as const;
/** Below this OKLCH chroma a tint color counts as gray, so the neutrals stay pure gray. */
const GRAY_CHROMA = 0.02;
/**
 * Ten of Chromagentic's own WCAG contrast steps (its default ladder has 16), because Mantine needs
 * ten shades per color. Evenly spread from the faintest tint to near-black text.
 */
const STEPS = {
  '0': 1.06,
  '1': 1.15,
  '2': 1.32,
  '3': 1.6,
  '4': 2,
  '5': 3.22,
  '6': 4.79,
  '7': 6.29,
  '8': 10,
  '9': 14.8,
};
/**
 * How much further from 1:1 every contrast target moves in increased contrast. The owner asked for twice the
 * earlier 2.3's increase (3.6); 3 is Chromagentic's maximum, and it passes the color-blind check (D-104).
 */
const HIGH_CONTRAST_MULTIPLIER = 3;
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

export const DEFAULT_BACKGROUND: BackgroundLevels = { light: 99, dark: 15, contrast: 5 };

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

/** Any level outside its limits goes back to standard. */
function cleanBackground(input: unknown): BackgroundLevels {
  const levels = (typeof input === 'object' && input !== null ? input : {}) as Partial<Record<keyof BackgroundLevels, unknown>>;
  const pick = (name: keyof BackgroundLevels) => (isBackgroundLevel(name, levels[name]) ? levels[name] : DEFAULT_BACKGROUND[name]);
  return { light: pick('light'), dark: pick('dark'), contrast: pick('contrast') };
}

/** Light, dark and increased-contrast modes at the chosen page lightness. */
function engineModes(background: BackgroundLevels) {
  const light = background.light / 100;
  const dark = background.dark / 100;
  return {
    light: { backgroundLightness: light },
    dark: { backgroundLightness: dark },
    // Increased contrast (`prefers-contrast: more`, or the storefront's switch).
    'light-high-contrast': { backgroundLightness: light, contrastMultiplier: HIGH_CONTRAST_MULTIPLIER },
    'dark-high-contrast': { backgroundLightness: dark, contrastMultiplier: HIGH_CONTRAST_MULTIPLIER },
  };
}

/** Cards (raised) and dialogs, sheets and menus (floating), each measured against the layer below. */
function engineSurfaces(background: BackgroundLevels) {
  const step = { contrast: 1 + background.contrast / 100, reference: 'parent' } as const;
  return { raised: step, floating: step };
}

/** WCAG contrast of heading text against the page background. */
const HEADING_CONTRAST = 12;
// Still needed in 1.0: without it, status colors drop below 4.5:1 on their own tinted background.
const FEEDBACK_CONTRAST = 5.4;
const ROLES: NonNullable<ThemeConfig['roles']> = {
  text: {},
  // Headings stand out more than body text (owner's test value).
  'text-heading': { kind: 'text', contrast: HEADING_CONTRAST },
  // Chromagentic 1.0 keeps text tiers apart and holds 4.5:1 on cards and menus too.
  'text-subtle': {},
  'text-disabled': { kind: 'tint', contrast: 2 },
  // Chromagentic 1.0 treats a plain `border` as a faint divider; ours also outlines inputs, so it needs 3:1.
  border: { kind: 'border' },
  'border-strong': { kind: 'border' },
  accent: { color: 'brand', states: ['hover', 'active'] },
  'text-on-accent': {},
  // `status: true` adds each status color and its `-background`; borders and on-colors are ours.
  error: { kind: 'feedback', color: 'red', contrast: FEEDBACK_CONTRAST, min: FEEDBACK_CONTRAST },
  success: { kind: 'feedback', color: 'green', contrast: FEEDBACK_CONTRAST, min: FEEDBACK_CONTRAST },
  warning: { kind: 'feedback', color: 'orange', contrast: FEEDBACK_CONTRAST, min: FEEDBACK_CONTRAST },
  info: { kind: 'feedback', color: 'blue', contrast: FEEDBACK_CONTRAST, min: FEEDBACK_CONTRAST },
  'error-border': { kind: 'border', color: 'red' },
  'success-border': { kind: 'border', color: 'green' },
  'warning-border': { kind: 'border', color: 'orange' },
  'info-border': { kind: 'border', color: 'blue' },
  'text-on-error': {},
  'text-on-success': {},
  'text-on-warning': {},
  'text-on-info': {},
};
/** CIEDE2000 difference above which the picker explains that the color was adjusted. */
const ADJUSTED_DELTA_E = 5;
/** Which named color each status role draws from. */
const STATUS: Record<FeedbackName, string> = { error: 'red', success: 'green', warning: 'orange', info: 'blue' };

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

/**
 * The colors this site is built in: the first paint, browser toolbar and app icons before the Sheet's own
 * Appearance settings arrive (D-140). Keep them the same as Appearance. Run `npm run theme:default` and
 * `npm run icons` after changing them.
 */
export const SITE_THEME_INPUT: { accent: string; tint: string; exact: ExactButtons } = {
  accent: '#667849',
  tint: '#E3D9B6',
  exact: { light: false, dark: true },
};

/** Reads `exact_buttons_light` and `exact_buttons_dark` (TRUE or FALSE) from Settings; anything else means adjusted. */
export function resolveExactButtons(settings: Record<string, string | undefined>): ExactButtons {
  const yes = (value: string | undefined) => (value ?? '').trim().toUpperCase() === 'TRUE';
  return { light: yes(settings.exact_buttons_light), dark: yes(settings.exact_buttons_dark) };
}

/** Three neutral key colors in the tint's hue, capped at a barely visible strength; pure gray for `none`. */
export function neutralKeys(tint: string): string[] {
  let hue: number | null = null;
  if (tint !== TINT_NONE) {
    const [, chroma, rawHue] = new Color(tint).to('oklch').coords.map((v) => Number(v));
    if (Number.isFinite(rawHue) && (chroma as number) >= GRAY_CHROMA) hue = Math.round((rawHue as number) * 10) / 10;
  }
  return NEUTRAL_KEYS.map(({ l, c }) => (hue === null ? `oklch(${l} 0 0)` : `oklch(${l} ${c} ${hue})`));
}

function engineSettings(accent: string, tint: string, withSteps: boolean, background: BackgroundLevels): ThemeConfig {
  // Status colors matched to the accent, passed in by name so both runs share them
  // and the status border roles can draw from them.
  const feedback = harmonizeFeedback(accent, [...FEEDBACK_NAMES]);
  const key = (name: FeedbackName) => {
    const [l, c, h] = feedback[name] as [number, number, number];
    return `oklch(${l} ${c.toFixed(4)} ${h})`;
  };
  return {
    colors: {
      brand: accent,
      neutral: neutralKeys(tint),
      red: key('error'),
      green: key('success'),
      orange: key('warning'),
      blue: key('info'),
    },
    background: { color: 'neutral' },
    surfaces: engineSurfaces(background),
    status: STATUS,
    modes: engineModes(background),
    output: { gamut: 'srgb', format: 'hex' },
    formula: 'wcag2',
    // Chromagentic (0.3 to 1.0 beta) mis-generates accent states when `steps` and `roles` are combined,
    // so roles and the ten-shade palettes come from two separate runs (see docs/DECISIONS.md).
    ...(withSteps ? { steps: STEPS } : { roles: ROLES }),
  };
}

const camel = (name: string) => name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

type EngineRoles = Omit<ModeRoles, 'accentTint' | 'accentTintHover' | 'accentText'>;

function modeRoles(mode: ThemeMode): EngineRoles {
  const pick = (name: string) => {
    const value = mode.roles[name] ?? mode.surfaces[name];
    if (!value) throw new Error(`Chromagentic did not return the "${name}" role`);
    return value.hex;
  };
  const roles: Record<string, string> = {
    background: mode.background.hex,
    raised: pick('raised'),
    floating: pick('floating'),
  };
  for (const name of [
    'text',
    'text-heading',
    'text-subtle',
    'text-disabled',
    'border',
    'border-strong',
    'accent',
    'accent-hover',
    'accent-active',
    'text-on-accent',
  ]) {
    roles[camel(name)] = pick(name);
  }
  for (const name of FEEDBACK_NAMES) {
    roles[name] = pick(name);
    roles[`${name}Background`] = pick(`${name}-background`);
    roles[`${name}Border`] = pick(`${name}-border`);
    roles[camel(`text-on-${name}`)] = pick(`text-on-${name}`);
  }
  return roles as EngineRoles;
}

const TEXT_CONTRAST = 4.5;

/**
 * Adds the accent tint and accent text roles, measured with Chromagentic's contrast().
 * `outward` is the mode's accent scale ordered from the background outward (lowest contrast first).
 */
function withAccentTints(roles: EngineRoles, outward: string[]): ModeRoles {
  const accentTint = outward[1] as string;
  const accentTintHover = outward[2] as string;
  const surfaces = [roles.background, roles.raised, roles.floating, accentTint, accentTintHover];
  const candidates = [roles.accent, roles.accentHover, roles.accentActive, ...outward.slice(5), roles.text];
  const accentText =
    candidates.find((hex) => surfaces.every((surface) => contrast(hex, surface) >= TEXT_CONTRAST)) ?? roles.text;
  return { ...roles, accentTint, accentTintHover, accentText };
}

/** OKLCH lightness step used while nudging a text color until it reads well. */
const NUDGE_STEP = 0.01;

/**
 * A text color that reaches `min` contrast on the page, cards and menus. Kept as it is when it already does;
 * otherwise its lightness moves away from the page (darker in light mode, lighter in dark mode).
 */
function readableText(color: string, roles: EngineRoles, darkMode: boolean, min: number): string {
  const surfaces = [roles.background, roles.raised, roles.floating];
  const reads = (hex: string) => surfaces.every((surface) => contrast(hex, surface) >= min);
  let hex = color;
  for (let step = 1; !reads(hex) && step <= 1 / NUDGE_STEP; step += 1) {
    hex = shiftOklch(color, (darkMode ? 1 : -1) * step * NUDGE_STEP);
  }
  return reads(hex) ? hex : darkMode ? '#FFFFFF' : '#000000';
}

function withSecondary(roles: ModeRoles, secondary: string, darkMode: boolean, min: number): ModeRoles {
  return secondary === SECONDARY_NONE ? roles : { ...roles, secondaryText: readableText(secondary, roles, darkMode, min) };
}

/**
 * Chromagentic measures status colors against the page only. With strong card contrast (D-147) a dialog can sit far
 * enough from the page that an error message on it drops below 4.5:1, so those colors are nudged until they read.
 */
function withReadableStatus(roles: ModeRoles, darkMode: boolean, background: BackgroundLevels): ModeRoles {
  if (isStandardBackground(background)) return roles;
  const nudged = Object.fromEntries(FEEDBACK_NAMES.map((name) => [name, readableText(roles[name], roles, darkMode, TEXT_CONTRAST)]));
  return { ...roles, ...nudged };
}

function scale(theme: Theme, mode: string, name: string): string[] {
  const values = theme.modes[mode]?.scales[name];
  if (!values) throw new Error(`Chromagentic did not return the "${name}" scale`);
  return theme.steps.map((step) => {
    const value = values[step];
    if (!value) throw new Error(`Missing step ${step} in the "${name}" scale`);
    return value.hex;
  });
}

/** Index of the palette shade whose contrast against the background is closest to the target color's. */
function closestShade(palette: string[], target: string, background: string): number {
  const goal = contrast(target, background);
  const distances = palette.map((hex) => Math.abs(contrast(hex, background) - goal));
  return distances.indexOf(Math.min(...distances));
}

/**
 * The palette shade whose brightness sits closest to halfway between two colors, never outside them.
 * Since Chromagentic 1.0 main text is softer, so a fixed neutral step could be brighter than the text.
 */
function betweenShade(palette: string[], brighter: string, dimmer: string): string {
  const high = contrast(brighter, '#000000');
  const low = contrast(dimmer, '#000000');
  const goal = Math.sqrt(high * low);
  const inside = palette.filter((hex) => {
    const value = contrast(hex, '#000000');
    return value <= high && value >= low;
  });
  if (inside.length === 0) return dimmer;
  const distance = (hex: string) => Math.abs(contrast(hex, '#000000') - goal);
  return inside.reduce((best, hex) => (distance(hex) < distance(best) ? hex : best));
}

/** Mantine's two darkest `dark` shades: the background, a little darker in OKLCH lightness. */
function darkenOklch(hex: string, amount: number): string {
  const color = new Color(hex).to('oklch');
  color.coords[0] = Math.max(0, Number(color.coords[0]) - amount);
  return color.to('srgb').toGamut().toString({ format: 'hex', collapse: false });
}

type ButtonRoles = Pick<EngineRoles, 'accent' | 'accentHover' | 'accentActive' | 'textOnAccent'>;

/**
 * Buttons keep the colors they have on pure gray, so a tint never changes them (D-097). On a tinted page the
 * engine can tip from dark to white button text and darken the button to suit. Button text still matches the
 * tinted page when it was the page color and stays readable.
 */
function untintedButtons(roles: EngineRoles, gray: EngineRoles, grayBackground: string): EngineRoles {
  const buttons: ButtonRoles = {
    accent: gray.accent,
    accentHover: gray.accentHover,
    accentActive: gray.accentActive,
    textOnAccent: gray.textOnAccent,
  };
  const pageText =
    gray.textOnAccent === grayBackground &&
    [buttons.accent, buttons.accentHover, buttons.accentActive].every((hex) => contrast(roles.background, hex) >= TEXT_CONTRAST);
  return { ...roles, ...buttons, textOnAccent: pageText ? roles.background : gray.textOnAccent };
}

/** OKLCH lightness between an exact button color and its hover, and between hover and pressed. */
const EXACT_STATE_STEP = 0.05;

function shiftOklch(hex: string, amount: number): string {
  const color = new Color(hex).to('oklch');
  color.coords[0] = Math.min(1, Math.max(0, Number(color.coords[0]) + amount));
  return color.to('srgb').toGamut().toString({ format: 'hex', collapse: false }).toUpperCase();
}

/**
 * Buttons in the baker's exact accent, for a mode where they chose it over the adjusted one. Hover and pressed
 * step away from the page (toward it when that reads better); button text is whichever of the page's own
 * colors, white or black reads best on all three. Null when nothing reaches 4.5:1, so the adjusted color stays.
 */
function exactButtonRoles(roles: EngineRoles, accent: string, darkMode: boolean): EngineRoles | null {
  const away = darkMode ? 1 : -1;
  const texts = [roles.textOnAccent, roles.background, roles.text, '#FFFFFF', '#000000'];
  for (const direction of [away, -away]) {
    const states = [accent, shiftOklch(accent, direction * EXACT_STATE_STEP), shiftOklch(accent, direction * 2 * EXACT_STATE_STEP)];
    const weakest = (text: string) => Math.min(...states.map((state) => contrast(text, state)));
    const best = texts.reduce((a, b) => (weakest(b) > weakest(a) ? b : a));
    if (weakest(best) >= TEXT_CONTRAST) {
      const [, accentHover, accentActive] = states as [string, string, string];
      return { ...roles, accent, accentHover, accentActive, textOnAccent: best };
    }
  }
  return null;
}

type EngineModes = Record<SchemeMode, EngineRoles>;
/** Chromagentic's mode name for each scheme the shop theme stores. */
const ENGINE_MODE = {
  light: 'light',
  dark: 'dark',
  lightHighContrast: 'light-high-contrast',
  darkHighContrast: 'dark-high-contrast',
} as const;
type SchemeMode = keyof typeof ENGINE_MODE;
const SCHEME_MODES = Object.keys(ENGINE_MODE) as SchemeMode[];

function engineRoles(accent: string, tint: string, background: BackgroundLevels): { modes: EngineModes; warnings: string[] } {
  const theme = generateTheme(engineSettings(accent, tint, false, background));
  const modes = Object.fromEntries(
    SCHEME_MODES.map((mode) => [mode, modeRoles(theme.modes[ENGINE_MODE[mode]] as ThemeMode)]),
  ) as EngineModes;
  if (tint === TINT_NONE) return { modes, warnings: theme.warnings };
  const gray = engineRoles(accent, TINT_NONE, background).modes;
  return {
    modes: Object.fromEntries(
      SCHEME_MODES.map((mode) => [mode, untintedButtons(modes[mode], gray[mode], gray[mode].background)]),
    ) as EngineModes,
    warnings: theme.warnings,
  };
}

/** Increased contrast holds secondary text to WCAG AAA. */
const HIGH_CONTRAST_TEXT = 7;

function build(accent: string, tint: string, exact: ExactButtons, secondary: string, background: BackgroundLevels): ShopTheme {
  const roleTheme = engineRoles(accent, tint, background);
  for (const mode of ['light', 'dark'] as const) {
    if (exact[mode]) roleTheme.modes[mode] = exactButtonRoles(roleTheme.modes[mode], accent, mode === 'dark') ?? roleTheme.modes[mode];
  }
  const scaleTheme = generateTheme(engineSettings(accent, tint, true, background));
  const accentLight = scale(scaleTheme, 'light', 'brand');
  // Dark-mode scales run dark to light (background outward); Mantine wants lightest first.
  const accentDarkOutward = scale(scaleTheme, 'dark', 'brand');
  const accentDark = [...accentDarkOutward].reverse();

  const light = withSecondary(withReadableStatus(withAccentTints(roleTheme.modes.light, accentLight), false, background), secondary, false, TEXT_CONTRAST);
  const dark = withSecondary(withReadableStatus(withAccentTints(roleTheme.modes.dark, accentDarkOutward), true, background), secondary, true, TEXT_CONTRAST);
  const highContrast = {
    light: withSecondary(
      withReadableStatus(withAccentTints(roleTheme.modes.lightHighContrast, scale(scaleTheme, ENGINE_MODE.lightHighContrast, 'brand')), false, background),
      secondary,
      false,
      HIGH_CONTRAST_TEXT,
    ),
    dark: withSecondary(
      withReadableStatus(withAccentTints(roleTheme.modes.darkHighContrast, scale(scaleTheme, ENGINE_MODE.darkHighContrast, 'brand')), true, background),
      secondary,
      true,
      HIGH_CONTRAST_TEXT,
    ),
  };
  const darkNeutral = scale(scaleTheme, 'dark', 'neutral');
  const darkPalette = [
    dark.text,
    betweenShade(darkNeutral, dark.text, dark.textSubtle),
    dark.textSubtle,
    // Plan 15.5 named textDisabled here, but it is darker than the border and would break
    // Mantine's light-to-dark order; disabled text still comes from its own variable.
    betweenShade(darkNeutral, dark.textSubtle, dark.border),
    dark.border,
    dark.floating,
    dark.raised,
    dark.background,
    darkenOklch(dark.background, 0.02),
    darkenOklch(dark.background, 0.04),
  ] as string[];

  const warnings = [...new Set([...roleTheme.warnings, ...scaleTheme.warnings])];
  const adjusted = new Color(accent).deltaE(new Color(light.accent), '2000') > ADJUSTED_DELTA_E;

  return {
    accent,
    generatorVersion: THEME_GENERATOR_VERSION,
    engineVersion: chromagenticPackage.version,
    fallback: false,
    adjusted,
    warnings,
    palettes: {
      accentLight,
      accentDark,
      gray: scale(scaleTheme, 'light', 'neutral'),
      dark: darkPalette,
      red: scale(scaleTheme, 'light', 'red'),
      green: scale(scaleTheme, 'light', 'green'),
      orange: scale(scaleTheme, 'light', 'orange'),
      blue: scale(scaleTheme, 'light', 'blue'),
    },
    roles: { light, dark },
    highContrast,
    primaryShade: {
      light: closestShade(accentLight, light.accent, light.background),
      dark: closestShade(accentDark, dark.accent, dark.background),
    },
  };
}

/**
 * The shop's color system for one accent color and a background tint (D-097). Invalid accent input, or a
 * color the engine cannot use, returns the default theme with `fallback: true`. An unreadable tint quietly
 * uses the warm default. `exact` keeps the baker's own accent for buttons in light or dark mode. An optional
 * secondary color adds `secondaryText` for storefront section labels; unreadable or `none` adds nothing.
 * `background` sets the page lightness and card contrast; anything out of range uses the standard value.
 */
export function buildShopTheme(
  accentInput: unknown,
  tintInput: unknown = DEFAULT_TINT,
  exact: ExactButtons = ADJUSTED_BUTTONS,
  secondaryInput: unknown = SECONDARY_NONE,
  backgroundInput: unknown = DEFAULT_BACKGROUND,
): ShopTheme {
  const accent = normalizeAccent(accentInput);
  const tint = normalizeTint(tintInput) ?? DEFAULT_TINT;
  const secondary = normalizeTint(secondaryInput) ?? SECONDARY_NONE;
  const background = cleanBackground(backgroundInput);
  if (accent !== null) {
    try {
      return build(accent, tint, exact, secondary, background);
    } catch {
      // Fall through to the default theme.
    }
  }
  return {
    ...build(DEFAULT_ACCENT, tint, ADJUSTED_BUTTONS, secondary, background),
    fallback: true,
    warnings: ["We couldn't read that color, so the default olive green is used."],
  };
}
