import { describe, expect, it } from 'vitest';
import Color from 'colorjs.io';
import { checkCvd, contrast } from 'chromagentic';
import { readFileSync } from 'node:fs';
import { DEFAULT_SHOP_THEME } from '../theme/generated/defaultTheme';
import { shopThemeSchema, type ModeRoles, type ShopTheme } from './contracts';
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  BACKGROUND_LIMITS,
  DEFAULT_BACKGROUND,
  DEFAULT_TINT,
  SECONDARY_NONE,
  TINT_NONE,
  TINT_PRESETS,
  buildShopTheme,
  neutralKeys,
  normalizeAccent,
  normalizeTint,
  resolveBackground,
  resolveExactButtons,
  resolveSecondary,
  resolveTint,
} from './theme';

const MATRIX = ['#A4462A', '#4F5D2F', '#FFFF00', '#F5DEB3', '#FFFFFF', '#000000', '#808080', '#FF0000', '#0000FF', '#ABC'];
const BAD_INPUTS: unknown[] = ['olive', '', '#12', '#GGGGGG', null, 42];
const FEEDBACK = ['error', 'success', 'warning', 'info'] as const;
/** Hex rounding can move CIEDE2000 by a few hundredths below the engine's own (unrounded) result. */
const CVD_ROUNDING_SLACK = 0.1;

const themes = new Map(MATRIX.map((accent) => [accent, buildShopTheme(accent)]));
const theme = (accent: string) => themes.get(accent) as ShopTheme;
const atLeast = (fg: string, bg: string, min: number) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);

describe('gallery caption contrast', () => {
  it('keeps 80%-opaque white captions readable over even white photo pixels', () => {
    const css = readFileSync('src/storefront/Storefront.module.css', 'utf8');
    const text = /var\(--bd-color-photo-caption\) (\d+)%/.exec(css);
    const scrim = /var\(--bd-color-photo-scrim\) (\d+)%/.exec(css);
    expect(text).not.toBeNull();
    expect(scrim).not.toBeNull();
    const textAlpha = Number(text?.[1]) / 100;
    const scrimAlpha = Number(scrim?.[1]) / 100;
    expect(textAlpha).toBe(0.8);
    expect(scrimAlpha).toBeGreaterThan(0.25);
    expect(scrimAlpha).toBeLessThan(1);
    const high = DEFAULT_SHOP_THEME.highContrast;
    if (!high) throw new Error('The generated default theme must have high-contrast photo colors');
    const composite = (foreground: string, background: string, alpha: number) => {
      const fg = new Color(foreground).to('srgb').coords;
      const bg = new Color(background).to('srgb').coords;
      const channel = (index: number) => Number(fg[index]) * alpha + Number(bg[index]) * (1 - alpha);
      return new Color('srgb', [channel(0), channel(1), channel(2)]).toString({ format: 'hex' });
    };
    for (const pixel of ['#000000', '#808080', '#ffffff']) {
      const background = composite(high.light.text, pixel, scrimAlpha);
      const foreground = composite(high.dark.text, background, textAlpha);
      expect(contrast(foreground, background), pixel).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('dark accent category heading (BLOG-17)', () => {
  const css = readFileSync('src/storefront/Storefront.module.css', 'utf8');
  const shade = /\.band\[data-dark-accent\]\s*\{[^}]*var\(--mantine-color-accent-dark-(\d)\)/.exec(css);

  it.each(MATRIX)('keeps dark-mode text, links and quiet text readable on the dark accent for %s', (accent) => {
    expect(shade).not.toBeNull();
    const { palettes, roles } = theme(accent);
    const background = palettes.accentDark[Number(shade?.[1])] ?? '';
    atLeast(roles.dark.text, background, 7);
    atLeast(roles.dark.textHeading ?? roles.dark.text, background, 7);
    atLeast(roles.dark.accentText, background, 4.5);
    atLeast(roles.dark.textSubtle, background, 4.5);
  });
});

describe('normalizeAccent', () => {
  it('accepts 3- and 6-digit hex with or without # and returns upper-case #RRGGBB', () => {
    expect(normalizeAccent('#abc')).toBe('#AABBCC');
    expect(normalizeAccent('4f5d2f')).toBe('#4F5D2F');
    expect(normalizeAccent('  #4F5D2F ')).toBe('#4F5D2F');
  });

  it.each(BAD_INPUTS)('rejects %j', (input) => {
    expect(normalizeAccent(input)).toBeNull();
  });
});

describe('normalizeTint', () => {
  it('accepts a hex color or "none" (any case)', () => {
    expect(normalizeTint('#abc')).toBe('#AABBCC');
    expect(normalizeTint(' None ')).toBe(TINT_NONE);
  });

  it.each(BAD_INPUTS)('rejects %j', (input) => {
    expect(normalizeTint(input)).toBeNull();
  });

  it('uses the warm default for a blank or unreadable Sheet value', () => {
    expect(resolveTint('')).toEqual({ tint: DEFAULT_TINT, invalid: false });
    expect(resolveTint(undefined)).toEqual({ tint: DEFAULT_TINT, invalid: false });
    expect(resolveTint('beige')).toEqual({ tint: DEFAULT_TINT, invalid: true });
    expect(resolveTint('none')).toEqual({ tint: TINT_NONE, invalid: false });
  });
});

describe('neutralKeys', () => {
  const chroma = (key: string) => Number(new Color(key).to('oklch').coords[1]);
  const hue = (key: string) => Number(new Color(key).to('oklch').coords[2]);

  it('gives pure grays for no tint, or a gray tint', () => {
    expect(neutralKeys(TINT_NONE)).toEqual(['oklch(0.96 0 0)', 'oklch(0.55 0 0)', 'oklch(0.2 0 0)']);
    expect(neutralKeys('#808080')).toEqual(neutralKeys(TINT_NONE));
  });

  it.each(['#FF0000', '#00FF00', '#0000FF', '#FFFF00', ...TINT_PRESETS.filter((p) => p.hex !== TINT_NONE).map((p) => p.hex)])(
    'keeps only the hue of %s, at a barely visible strength',
    (tint) => {
      const keys = neutralKeys(tint);
      for (const key of keys) expect(chroma(key)).toBeLessThanOrEqual(0.02);
      expect(hue(keys[1] as string)).toBeCloseTo(hue(tint), 0);
    },
  );

  it('is chosen apart from the accent', () => {
    expect(theme('#0000FF').roles.light.background).toBe(theme('#A4462A').roles.light.background);
    expect(buildShopTheme('#A4462A', '#5584B4').roles.light.background).not.toBe(theme('#A4462A').roles.light.background);
    expect(buildShopTheme('#A4462A', TINT_NONE).roles.dark.raised).not.toBe(theme('#A4462A').roles.dark.raised);
  });

  it.each(['#A4462A', '#4F5D2F', '#4A5D7E', '#C08A2E'])('never changes the %s buttons', (accent) => {
    const gray = buildShopTheme(accent, TINT_NONE).roles;
    for (const preset of TINT_PRESETS) {
      const tinted = buildShopTheme(accent, preset.hex).roles;
      for (const mode of ['light', 'dark'] as const) {
        expect(tinted[mode].accent, `${preset.name} ${mode}`).toBe(gray[mode].accent);
        expect(tinted[mode].accentActive, `${preset.name} ${mode}`).toBe(gray[mode].accentActive);
        expect(contrast(tinted[mode].textOnAccent, gray[mode].textOnAccent)).toBeLessThan(1.1);
      }
    }
  });

  it('falls back to the warm default for a tint it cannot read, without a warning', () => {
    const result = buildShopTheme(DEFAULT_ACCENT, 'beige');
    expect(result.roles).toEqual(theme(DEFAULT_ACCENT).roles);
    expect(result.warnings).toEqual([]);
  });
});

describe.each(['#FF00FF', '#00FF00', TINT_NONE, ...TINT_PRESETS.map((p) => p.hex)])('with the %s tint', (tint) => {
  const tinted = buildShopTheme(DEFAULT_ACCENT, tint);
  it.each(['light', 'dark'] as const)('keeps text, borders and status colors readable in %s mode', (mode) => {
    const r = tinted.roles[mode];
    for (const surface of [r.background, r.raised, r.floating]) {
      atLeast(r.text, surface, 4.5);
      atLeast(r.textSubtle, surface, 4.5);
      atLeast(r.accentText, surface, 4.5);
    }
    atLeast(r.border, r.background, 3);
    for (const name of FEEDBACK) atLeast(r[name], r[`${name}Background`], 4.5);
  });
});

describe.each(MATRIX)('buildShopTheme(%s)', (accent) => {
  it('matches the ShopTheme contract and is not a fallback', () => {
    const result = theme(accent);
    expect(shopThemeSchema.parse(result)).toEqual(result);
    expect(result.fallback).toBe(false);
    expect(result.accent).toBe(normalizeAccent(accent));
  });

  it('gives headings more contrast than body text on every surface', () => {
    for (const roles of Object.values(theme(accent).roles)) {
      for (const surface of [roles.background, roles.raised, roles.floating]) {
        expect(contrast(roles.textHeading ?? '', surface)).toBeGreaterThan(contrast(roles.text, surface));
      }
      atLeast(roles.textHeading ?? '', roles.background, 11.5);
    }
  });

  it('makes increased-contrast colors stronger than the regular ones and keeps buttons readable', () => {
    const result = theme(accent);
    for (const scheme of ['light', 'dark'] as const) {
      const regular = result.roles[scheme];
      const high = result.highContrast?.[scheme];
      if (!high) throw new Error('missing high-contrast colors');
      expect(high.background).toBe(regular.background);
      for (const role of ['text', 'textSubtle', 'border', 'borderStrong'] as const) {
        expect(contrast(high[role], high.background), `${scheme} ${role}`).toBeGreaterThan(contrast(regular[role], regular.background));
      }
      atLeast(high.text, high.background, 15);
      atLeast(high.accentText, high.background, 7);
      atLeast(high.textOnAccent, high.accent, 4.5);
    }
  });

  it('makes the selected segment of a segmented control stand out from its track', () => {
    const result = theme(accent);
    for (const roles of [...Object.values(result.roles), ...Object.values(result.highContrast ?? {})]) {
      // Track: raised. Selected segment: floating, outlined in border-strong. Unselected labels: subtle text.
      atLeast(roles.borderStrong, roles.raised, 3);
      atLeast(roles.borderStrong, roles.floating, 3);
      atLeast(roles.textSubtle, roles.raised, 4.5);
      atLeast(roles.text, roles.floating, 4.5);
    }
  });

  it('orders every palette from lightest to darkest', () => {
    for (const [name, palette] of Object.entries(theme(accent).palettes)) {
      const luminance = palette.map((hex) => contrast(hex, '#000000'));
      for (let i = 1; i < luminance.length; i++) {
        expect(luminance[i], `${name}[${i}]`).toBeLessThanOrEqual(luminance[i - 1] as number);
      }
    }
  });

  describe.each(['light', 'dark'] as const)('%s mode', (mode) => {
    const roles = (): ModeRoles => theme(accent).roles[mode];

    it('keeps text readable on the background and on raised surfaces', () => {
      const r = roles();
      for (const surface of [r.background, r.raised]) {
        atLeast(r.text, surface, 4.5);
        atLeast(r.textSubtle, surface, 4.5);
      }
    });

    it('keeps borders and the accent visible against the background', () => {
      const r = roles();
      atLeast(r.border, r.background, 3);
      atLeast(r.borderStrong, r.background, 3);
      atLeast(r.accent, r.background, 3);
    });

    it('keeps text on the accent readable in every state', () => {
      const r = roles();
      for (const state of [r.accent, r.accentHover, r.accentActive]) atLeast(r.textOnAccent, state, 4.5);
    });

    it('keeps accent text readable on the background, surfaces and accent tints', () => {
      const r = roles();
      for (const surface of [r.background, r.raised, r.floating, r.accentTint, r.accentTintHover]) {
        atLeast(r.accentText, surface, 4.5);
      }
    });

    it('uses an accent-colored shade for accent text, not plain body text', () => {
      const r = roles();
      expect(r.accentText).not.toBe(r.text);
    });

    it('keeps status colors readable on the background and on their own tint', () => {
      const r = roles();
      for (const name of FEEDBACK) {
        atLeast(r[name], r.background, 4.5);
        atLeast(r[name], r[`${name}Background`], 4.5);
        atLeast(r[`${name}Border`], r.background, 3);
      }
      atLeast(r.textOnError, r.error, 4.5);
      atLeast(r.textOnSuccess, r.success, 4.5);
      atLeast(r.textOnWarning, r.warning, 4.5);
      atLeast(r.textOnInfo, r.info, 4.5);
    });

    it('keeps status colors distinct for color-blind people', () => {
      const r = roles();
      const report = checkCvd(
        { error: r.error, success: r.success, warning: r.warning, info: r.info },
        11 - CVD_ROUNDING_SLACK,
      );
      expect(report.failing).toEqual([]);
      expect(theme(accent).warnings.join(' ')).not.toMatch(/too similar/);
    });
  });
});

describe('buttons in the exact accent', () => {
  const lightness = (hex: string) => Number(new Color(hex).to('oklch').coords[0]);

  it('reads the two Settings switches, treating anything but TRUE as adjusted', () => {
    expect(resolveExactButtons({ exact_buttons_light: 'true', exact_buttons_dark: 'FALSE' })).toEqual({ light: true, dark: false });
    expect(resolveExactButtons({ exact_buttons_dark: ' TRUE ' })).toEqual({ light: false, dark: true });
    expect(resolveExactButtons({ exact_buttons_light: 'yes' })).toEqual({ light: false, dark: false });
  });

  it('keeps a yellow exact in light mode, darkening for hover and pressed, and leaves dark mode alone', () => {
    const exact = buildShopTheme('#F4C430', DEFAULT_TINT, { light: true, dark: false });
    const adjusted = buildShopTheme('#F4C430');
    const r = exact.roles.light;
    expect(r.accent).toBe('#F4C430');
    expect(lightness(r.accentHover)).toBeLessThan(lightness(r.accent));
    expect(lightness(r.accentActive)).toBeLessThan(lightness(r.accentHover));
    expect(exact.roles.dark).toEqual(adjusted.roles.dark);
    expect(exact.highContrast?.light).toEqual(adjusted.highContrast?.light);
    expect(exact.adjusted).toBe(false);
  });

  it('keeps a deep navy exact in dark mode, lightening for hover and pressed', () => {
    const r = buildShopTheme('#1B2A4A', DEFAULT_TINT, { light: false, dark: true }).roles.dark;
    expect(r.accent).toBe('#1B2A4A');
    expect(lightness(r.accentHover)).toBeGreaterThan(lightness(r.accent));
  });

  it.each(MATRIX)('keeps button text readable in every state for %s', (accent) => {
    const built = buildShopTheme(accent, DEFAULT_TINT, { light: true, dark: true });
    expect(shopThemeSchema.safeParse(built).success).toBe(true);
    for (const mode of ['light', 'dark'] as const) {
      const r = built.roles[mode];
      for (const state of [r.accent, r.accentHover, r.accentActive]) atLeast(r.textOnAccent, state, 4.5);
      for (const surface of [r.background, r.raised, r.floating]) atLeast(r.accentText, surface, 4.5);
    }
  });
});

describe('the secondary color', () => {
  it('reads blank and none as no secondary color, and flags anything else that is not a color', () => {
    expect(resolveSecondary('')).toEqual({ secondary: SECONDARY_NONE, invalid: false });
    expect(resolveSecondary(undefined)).toEqual({ secondary: SECONDARY_NONE, invalid: false });
    expect(resolveSecondary(' None ')).toEqual({ secondary: SECONDARY_NONE, invalid: false });
    expect(resolveSecondary('#6e3b5c')).toEqual({ secondary: '#6E3B5C', invalid: false });
    expect(resolveSecondary('plum')).toEqual({ secondary: SECONDARY_NONE, invalid: true });
  });

  it('adds no secondary text color when there is none', () => {
    const built = theme(DEFAULT_ACCENT);
    expect(built.roles.light.secondaryText).toBeUndefined();
    expect(built.roles.dark.secondaryText).toBeUndefined();
  });

  it.each(['#4F5D2F', '#F5DEB3', '#FFFF00', '#1A1A40', '#FFFFFF', '#000000'])(
    'keeps %s readable on every surface in light, dark and increased contrast',
    (secondary) => {
      const built = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, secondary);
      expect(shopThemeSchema.safeParse(built).success).toBe(true);
      const sets = [
        { roles: built.roles, min: 4.5 },
        { roles: built.highContrast ?? built.roles, min: 7 },
      ];
      for (const { roles, min } of sets) {
        for (const mode of ['light', 'dark'] as const) {
          const r = roles[mode];
          expect(r.secondaryText).toBeDefined();
          for (const surface of [r.background, r.raised, r.floating]) atLeast(r.secondaryText as string, surface, min);
        }
      }
    },
  );

  it('uses the chosen color as it is when it already reads well', () => {
    const built = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, '#4F5D2F');
    expect(built.roles.light.secondaryText).toBe('#4F5D2F');
  });

  it('changes nothing else in the theme', () => {
    const plain = theme(DEFAULT_ACCENT);
    const withSecondary = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, '#4F5D2F');
    expect({ ...withSecondary.roles.light, secondaryText: undefined }).toEqual({ ...plain.roles.light, secondaryText: undefined });
    expect(withSecondary.palettes).toEqual(plain.palettes);
  });
});

describe('background lightness and card contrast', () => {
  const lightness = (hex: string) => Number(new Color(hex).to('oklch').coords[0]);

  it('reads blank, unreadable or out-of-range Settings as the standard values', () => {
    expect(resolveBackground({})).toEqual(DEFAULT_BACKGROUND);
    expect(DEFAULT_BACKGROUND).toEqual({ light: 99, dark: 15, contrast: 5 });
    expect(resolveBackground({ background_light: '94', background_dark: '20', card_contrast: '12' })).toEqual({ light: 94, dark: 20, contrast: 12 });
    expect(resolveBackground({ background_light: '80', background_dark: 'dark', card_contrast: '16' })).toEqual(DEFAULT_BACKGROUND);
  });

  it('builds the same theme as before at the standard values', () => {
    expect(buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, undefined, DEFAULT_BACKGROUND)).toEqual(theme(DEFAULT_ACCENT));
  });

  it('sets the page lightness for each mode', () => {
    const built = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, undefined, { light: 92, dark: 22, contrast: 5 });
    expect(lightness(built.roles.light.background)).toBeCloseTo(0.92, 1);
    expect(lightness(built.roles.dark.background)).toBeCloseTo(0.22, 1);
  });

  it('moves cards and dialogs further from the page as contrast rises', () => {
    const flat = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, undefined, { ...DEFAULT_BACKGROUND, contrast: 0 });
    const strong = buildShopTheme(DEFAULT_ACCENT, DEFAULT_TINT, undefined, undefined, { ...DEFAULT_BACKGROUND, contrast: 15 });
    for (const mode of ['light', 'dark'] as const) {
      expect(contrast(flat.roles[mode].raised, flat.roles[mode].background)).toBeCloseTo(1, 1);
      expect(contrast(strong.roles[mode].raised, strong.roles[mode].background)).toBeGreaterThanOrEqual(1.14);
    }
  });

  const { light, dark, contrast: cards } = BACKGROUND_LIMITS;
  describe.each([
    { light: light.min, dark: dark.min, contrast: cards.max },
    { light: light.max, dark: dark.max, contrast: cards.max },
    { light: light.min, dark: dark.max, contrast: cards.min },
  ])('at the limits %j', (levels) => {
    it.each(['#A4462A', '#FFFF00', '#0000FF', '#808080'])('keeps text, borders and status colors readable for %s', (accent) => {
      const built = buildShopTheme(accent, DEFAULT_TINT, undefined, '#4F5D2F', levels);
      for (const r of [...Object.values(built.roles), ...Object.values(built.highContrast ?? {})]) {
        for (const surface of [r.background, r.raised, r.floating]) {
          for (const text of [r.text, r.textSubtle, r.accentText, r.secondaryText as string]) atLeast(text, surface, 4.5);
          for (const name of FEEDBACK) atLeast(r[name], surface, 4.5);
        }
        atLeast(r.borderStrong, r.raised, 3);
        atLeast(r.borderStrong, r.floating, 3);
        for (const state of [r.accent, r.accentHover, r.accentActive]) atLeast(r.textOnAccent, state, 4.5);
        for (const name of FEEDBACK) atLeast(r[`textOn${name[0]?.toUpperCase()}${name.slice(1)}` as 'textOnError'], r[name], 4.5);
      }
    });
  });
});

describe('buildShopTheme with bad input', () => {
  const fallbackFor = buildShopTheme(DEFAULT_ACCENT);

  it.each(BAD_INPUTS)('returns the default rust theme with fallback: true for %j', (input) => {
    const result = buildShopTheme(input);
    expect(result.fallback).toBe(true);
    expect(result.accent).toBe(DEFAULT_ACCENT);
    expect(result.roles).toEqual(fallbackFor.roles);
    expect(result.warnings).toHaveLength(1);
  });
});

describe('the default theme', () => {
  it('is rust red on near-white and soft dark gray backgrounds, with no warnings', () => {
    const result = theme(DEFAULT_ACCENT);
    expect(result.adjusted).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.roles).toMatchSnapshot();
  });

  it('lists rust first and warm colors before the others, and every preset is valid', () => {
    expect(ACCENT_PRESETS[0]?.hex).toBe(DEFAULT_ACCENT);
    expect(ACCENT_PRESETS.slice(0, 7).map((p) => p.name)).toEqual(['Rust', 'Terracotta', 'Clay', 'Walnut', 'Cocoa', 'Honey', 'Wheat']);
    for (const preset of ACCENT_PRESETS) expect(normalizeAccent(preset.hex)).toBe(preset.hex);
  });

  it('offers None and the warm default first among the tints, and every tint is valid', () => {
    expect(TINT_PRESETS.slice(0, 2).map((p) => p.hex)).toEqual([TINT_NONE, DEFAULT_TINT]);
    for (const preset of TINT_PRESETS) expect(normalizeTint(preset.hex)).toBe(preset.hex);
  });
});
