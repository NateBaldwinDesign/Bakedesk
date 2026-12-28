/**
 * Maps a Chromagentic-built ShopTheme into Mantine (plan Section 15.5).
 * Every color Mantine draws comes from the ShopTheme; this file adds no color values of its own.
 */
import {
  colorsTuple,
  defaultVariantColorsResolver,
  virtualColor,
  type CSSVariablesResolver,
  type MantineThemeOverride,
  type VariantColorsResolver,
} from '@mantine/core';
import { FEEDBACK_NAMES, type ColorSchemeName, type FeedbackName, type ModeRoles, type ShopTheme } from '../logic/contracts';
import { DEFAULT_SHOP_THEME } from './generated/defaultTheme';

/** Mantine color name for each status. Use these aliases in code, never the raw hue names. */
export const STATUS_COLOR = { error: 'red', success: 'green', warning: 'orange', info: 'blue' } as const satisfies Record<
  FeedbackName,
  string
>;

/** Mantine's default hues that the shop palette does not use. They are pointed at the neutral palette. */
export const UNUSED_MANTINE_HUES = ['pink', 'grape', 'violet', 'indigo', 'cyan', 'teal', 'lime', 'yellow'] as const;

type Vars = Record<string, string>;

const TEXT_ON = {
  error: 'textOnError',
  success: 'textOnSuccess',
  warning: 'textOnWarning',
  info: 'textOnInfo',
} as const satisfies Record<FeedbackName, keyof ModeRoles>;

/** The `--bd-color-*` variables CSS Modules read. The Appearance preview also sets them on its own panels. */
export function bakedeskVariables(r: ModeRoles): Vars {
  const vars: Vars = {
    '--bd-color-surface-background': r.background,
    '--bd-color-surface-raised': r.raised,
    '--bd-color-surface-floating': r.floating,
    '--bd-color-text': r.text,
    '--bd-color-text-heading': r.textHeading ?? r.text,
    '--bd-color-text-subtle': r.textSubtle,
    '--bd-color-secondary-text': r.secondaryText ?? r.textSubtle,
    // Storefront section labels: the baker's secondary color, or the accent's text color when she has none (SF-C2-01).
    '--bd-color-label-text': r.secondaryText ?? r.accentText,
    '--bd-color-text-disabled': r.textDisabled,
    '--bd-color-border': r.border,
    '--bd-color-border-strong': r.borderStrong,
    '--bd-color-accent': r.accent,
    '--bd-color-accent-hover': r.accentHover,
    '--bd-color-accent-active': r.accentActive,
    '--bd-color-accent-tint': r.accentTint,
    '--bd-color-accent-tint-hover': r.accentTintHover,
    '--bd-color-accent-text': r.accentText,
    '--bd-color-text-on-accent': r.textOnAccent,
  };
  for (const name of FEEDBACK_NAMES) {
    vars[`--bd-color-${name}`] = r[name];
    vars[`--bd-color-${name}-background`] = r[`${name}Background`];
    vars[`--bd-color-${name}-border`] = r[`${name}Border`];
    vars[`--bd-color-text-on-${name}`] = r[TEXT_ON[name]];
  }
  return vars;
}

interface VariantColors {
  filled: string;
  filledHover: string;
  tint: string;
  tintHover: string;
  text: string;
}

/** The variables Mantine's variants read for one named color. */
function colorVariables(name: string, c: VariantColors): Vars {
  return {
    [`--mantine-color-${name}-filled`]: c.filled,
    [`--mantine-color-${name}-filled-hover`]: c.filledHover,
    [`--mantine-color-${name}-light`]: c.tint,
    [`--mantine-color-${name}-light-hover`]: c.tintHover,
    [`--mantine-color-${name}-light-color`]: c.text,
    [`--mantine-color-${name}-outline`]: c.text,
    [`--mantine-color-${name}-outline-hover`]: c.tint,
    [`--mantine-color-${name}-text`]: c.text,
  };
}

function modeVariables(r: ModeRoles): Vars {
  const accent: VariantColors = {
    filled: r.accent,
    filledHover: r.accentHover,
    tint: r.accentTint,
    tintHover: r.accentTintHover,
    text: r.accentText,
  };
  const vars: Vars = {
    '--mantine-color-body': r.background,
    '--mantine-color-text': r.text,
    '--mantine-color-bright': r.text,
    '--mantine-color-dimmed': r.textSubtle,
    '--mantine-color-placeholder': r.textSubtle,
    '--mantine-color-default': r.raised,
    '--mantine-color-default-hover': r.floating,
    '--mantine-color-default-color': r.text,
    '--mantine-color-default-border': r.border,
    '--mantine-color-disabled-color': r.textDisabled,
    '--mantine-color-disabled-border': r.border,
    '--mantine-color-error': r.error,
    '--mantine-color-success': r.success,
    '--mantine-color-anchor': r.accentText,
    '--mantine-primary-color-filled': accent.filled,
    '--mantine-primary-color-filled-hover': accent.filledHover,
    '--mantine-primary-color-light': accent.tint,
    '--mantine-primary-color-light-hover': accent.tintHover,
    '--mantine-primary-color-light-color': accent.text,
    '--mantine-primary-color-contrast': r.textOnAccent,
    '--mantine-color-accent-contrast': r.textOnAccent,
    ...colorVariables('accent', accent),
    ...bakedeskVariables(r),
  };
  for (const name of FEEDBACK_NAMES) {
    const background = r[`${name}Background`];
    // Chromagentic gives no separate hover shade for status colors, so filled buttons keep one shade.
    Object.assign(
      vars,
      colorVariables(STATUS_COLOR[name], {
        filled: r[name],
        filledHover: r[name],
        tint: background,
        tintHover: background,
        text: r[name],
      }),
    );
  }
  return vars;
}

/**
 * One color mode's variables, for a part of the page that keeps that mode whatever the reader picked, such as a blog
 * category heading on the dark accent (BLOG-17). Set them on the part's own element.
 */
export const schemeVariables = (shop: ShopTheme, scheme: ColorSchemeName): Vars => modeVariables(shop.roles[scheme]);

/** Text color on each filled color, as a variable so it follows light and dark mode. */
const ON_FILLED: Record<string, string> = {
  accent: 'var(--bd-color-text-on-accent)',
  [STATUS_COLOR.error]: 'var(--bd-color-text-on-error)',
  [STATUS_COLOR.success]: 'var(--bd-color-text-on-success)',
  [STATUS_COLOR.warning]: 'var(--bd-color-text-on-warning)',
  [STATUS_COLOR.info]: 'var(--bd-color-text-on-info)',
};

/** Mantine's resolver, except filled shop colors use Chromagentic's on-colors instead of fixed white. */
export const variantColorResolver: VariantColorsResolver = (input) => {
  const result = defaultVariantColorsResolver(input);
  const onFilled = typeof input.color === 'string' ? ON_FILLED[input.color] : undefined;
  return input.variant === 'filled' && onFilled ? { ...result, color: onFilled } : result;
};

export interface MantineShopTheme {
  theme: MantineThemeOverride;
  cssVariablesResolver: CSSVariablesResolver;
}

export function toMantine(shop: ShopTheme): MantineShopTheme {
  const { palettes, roles } = shop;
  // Photo overlays use the engine's strongest neutral text colors, independent of the shop or mode.
  const photo = highContrastRoles(DEFAULT_SHOP_THEME, DEFAULT_SHOP_THEME);
  const gray = colorsTuple(palettes.gray);
  const unused = Object.fromEntries(UNUSED_MANTINE_HUES.map((hue) => [hue, gray]));
  return {
    theme: {
      white: roles.light.raised,
      black: roles.light.text,
      primaryColor: 'accent',
      primaryShade: { light: shop.primaryShade.light as never, dark: shop.primaryShade.dark as never },
      colors: {
        ...unused,
        accent: virtualColor({ name: 'accent', light: 'accent-light', dark: 'accent-dark' }),
        'accent-light': colorsTuple(palettes.accentLight),
        'accent-dark': colorsTuple(palettes.accentDark),
        gray,
        // The name screens use for quiet, finished states (D-085).
        neutral: gray,
        dark: colorsTuple(palettes.dark),
        red: colorsTuple(palettes.red),
        green: colorsTuple(palettes.green),
        orange: colorsTuple(palettes.orange),
        blue: colorsTuple(palettes.blue),
      },
      variantColorResolver,
    },
    cssVariablesResolver: () => ({
      variables: {
        '--bd-color-photo-caption': photo.dark.text,
        '--bd-color-photo-scrim': photo.light.text,
      },
      light: modeVariables(roles.light),
      dark: modeVariables(roles.dark),
    }),
  };
}

const declarations = (vars: Vars) =>
  Object.entries(vars)
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');

/** The `<html>` attribute that turns on the increased-contrast colors (Chromagentic's own switch). */
export const CONTRAST_ATTRIBUTE = 'data-contrast';

/** Text and border roles that stay readable on any shop background, so they can stand in for a missing high-contrast theme. */
const NEUTRAL_CONTRAST_ROLES = ['text', 'textHeading', 'textSubtle', 'textDisabled', 'border', 'borderStrong'] as const;

/**
 * The shop's own increased-contrast colors. Themes saved by scripts before 0.44.0 have none, so until the script
 * is updated they keep the shop's colors with `fallback`'s high-contrast text and borders (near-black or near-white).
 */
export function highContrastRoles(shop: ShopTheme, fallback: ShopTheme): ShopTheme['roles'] {
  if (shop.highContrast) return shop.highContrast;
  const borrow = (scheme: ColorSchemeName): ModeRoles => {
    const strong = fallback.highContrast?.[scheme] ?? fallback.roles[scheme];
    return { ...shop.roles[scheme], ...Object.fromEntries(NEUTRAL_CONTRAST_ROLES.map((role) => [role, strong[role]])) };
  };
  return { light: borrow('light'), dark: borrow('dark') };
}

/** CSS that swaps in the increased-contrast colors while `<html data-contrast="more">` is set. Outranks Mantine's own variables. */
export function highContrastCss(high: ShopTheme['roles']): string {
  return (['light', 'dark'] as const)
    .map(
      (scheme) =>
        `:root[${CONTRAST_ATTRIBUTE}="more"][data-mantine-color-scheme="${scheme}"] { ${declarations(modeVariables(high[scheme]))} }`,
    )
    .join('\n');
}

/** The browser toolbar color for a color scheme. */
export const themeColor = (shop: ShopTheme, scheme: ColorSchemeName) => shop.roles[scheme].background;
