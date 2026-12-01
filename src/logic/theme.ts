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
export const THEME_GENERATOR_VERSION = 2;

/** Deep olive green: the default accent for every shop. */
export const DEFAULT_ACCENT = '#4F5D2F';

/** Swatches offered by the accent picker. These are engine inputs, not UI colors. */
export const ACCENT_PRESETS: readonly { name: string; hex: string }[] = [
  { name: 'Olive', hex: '#4F5D2F' },
  { name: 'Terracotta', hex: '#B5552F' },
  { name: 'Clay', hex: '#9C6B4E' },
  { name: 'Sage', hex: '#7D8F69' },
  { name: 'Wheat', hex: '#C9A66B' },
  { name: 'Cocoa', hex: '#5C4033' },
  { name: 'Plum', hex: '#6E3B5C' },
  { name: 'Slate blue', hex: '#4A5D7E' },
];

/** Neutrals lean toward this warm earth hue (OKLCH degrees) so they read as earthy, not cold. */
const EARTH_HUE = 70;
const MAX_HUE_NUDGE = 25;
/** Below this OKLCH chroma the accent counts as gray, and the earth hue is used for neutrals. */
const GRAY_CHROMA = 0.02;
/** Neutral key colors: light, middle and dark ends, each with a low chroma cap. */
const NEUTRAL_KEYS = [
  { l: 0.96, c: 0.012 },
  { l: 0.55, c: 0.02 },
  { l: 0.2, c: 0.012 },
] as const;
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
/** OKLCH page lightness, chosen by the owner: 0.99 light (a hint of the warm tint), 0.15 dark. */
const MODES = {
  light: { backgroundLightness: 0.99 },
  dark: { backgroundLightness: 0.15 },
};
// Still needed in 1.0: without it, status colors drop below 4.5:1 on their own tinted background.
const FEEDBACK_CONTRAST = 5.4;
const ROLES: NonNullable<ThemeConfig['roles']> = {
  text: {},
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

/** Three neutral key colors that follow the accent's hue, nudged toward a warm earth hue. */
export function neutralKeys(accent: string): string[] {
  const [, chroma, rawHue] = new Color(accent).to('oklch').coords.map((v) => Number(v));
  let hue = EARTH_HUE;
  if (Number.isFinite(rawHue) && Number.isFinite(chroma) && (chroma as number) >= GRAY_CHROMA) {
    const from = rawHue as number;
    const delta = ((((EARTH_HUE - from) % 360) + 540) % 360) - 180;
    hue = (from + Math.max(-MAX_HUE_NUDGE, Math.min(MAX_HUE_NUDGE, delta)) + 360) % 360;
  }
  const h = Number(hue.toFixed(2));
  return NEUTRAL_KEYS.map(({ l, c }) => `oklch(${l} ${c} ${h})`);
}

function engineSettings(accent: string, withSteps: boolean): ThemeConfig {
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
      neutral: neutralKeys(accent),
      red: key('error'),
      green: key('success'),
      orange: key('warning'),
      blue: key('info'),
    },
    background: { color: 'neutral' },
    status: STATUS,
    modes: MODES,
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

function build(accent: string): ShopTheme {
  const roleTheme = generateTheme(engineSettings(accent, false));
  const scaleTheme = generateTheme(engineSettings(accent, true));
  const accentLight = scale(scaleTheme, 'light', 'brand');
  // Dark-mode scales run dark to light (background outward); Mantine wants lightest first.
  const accentDarkOutward = scale(scaleTheme, 'dark', 'brand');
  const accentDark = [...accentDarkOutward].reverse();

  const light = withAccentTints(modeRoles(roleTheme.modes.light as ThemeMode), accentLight);
  const dark = withAccentTints(modeRoles(roleTheme.modes.dark as ThemeMode), accentDarkOutward);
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
    primaryShade: {
      light: closestShade(accentLight, light.accent, light.background),
      dark: closestShade(accentDark, dark.accent, dark.background),
    },
  };
}

/**
 * The shop's color system for one accent color. Invalid input, or a color the engine
 * cannot use, returns the default olive theme with `fallback: true`.
 */
export function buildShopTheme(accentInput: unknown): ShopTheme {
  const accent = normalizeAccent(accentInput);
  if (accent !== null) {
    try {
      return build(accent);
    } catch {
      // Fall through to the default theme.
    }
  }
  return {
    ...build(DEFAULT_ACCENT),
    fallback: true,
    warnings: ["We couldn't read that color, so the default olive green is used."],
  };
}
