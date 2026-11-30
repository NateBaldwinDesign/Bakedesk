import { describe, expect, it } from 'vitest';
import { checkCvd, contrast } from 'chromagentic';
import { shopThemeSchema, type ModeRoles, type ShopTheme } from './contracts';
import { ACCENT_PRESETS, DEFAULT_ACCENT, buildShopTheme, neutralKeys, normalizeAccent } from './theme';

const MATRIX = ['#4F5D2F', '#FFFF00', '#F5DEB3', '#FFFFFF', '#000000', '#808080', '#FF0000', '#0000FF', '#ABC'];
const BAD_INPUTS: unknown[] = ['olive', '', '#12', '#GGGGGG', null, 42];
const FEEDBACK = ['error', 'success', 'warning', 'info'] as const;
/** Hex rounding can move CIEDE2000 by a few hundredths below the engine's own (unrounded) result. */
const CVD_ROUNDING_SLACK = 0.1;

const themes = new Map(MATRIX.map((accent) => [accent, buildShopTheme(accent)]));
const theme = (accent: string) => themes.get(accent) as ShopTheme;
const atLeast = (fg: string, bg: string, min: number) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);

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

describe('neutralKeys', () => {
  const hueOf = (key: string) => Number(key.split(' ')[2]?.replace(')', ''));

  it('uses the warm earth hue for gray accents', () => {
    expect(neutralKeys('#808080').map(hueOf)).toEqual([70, 70, 70]);
  });

  it('follows the accent hue but moves at most 25 degrees toward the earth hue', () => {
    // Pure blue sits near 264 degrees; the shortest way to 70 runs up through 360, so it lands near 289.
    const hue = hueOf(neutralKeys('#0000FF')[0] as string);
    expect(hue).toBeGreaterThan(285);
    expect(hue).toBeLessThan(293);
  });

  it('keeps neutrals muted', () => {
    for (const key of neutralKeys('#FF0000')) {
      expect(Number(key.split(' ')[1])).toBeLessThanOrEqual(0.02);
    }
  });
});

describe.each(MATRIX)('buildShopTheme(%s)', (accent) => {
  it('matches the ShopTheme contract and is not a fallback', () => {
    const result = theme(accent);
    expect(shopThemeSchema.parse(result)).toEqual(result);
    expect(result.fallback).toBe(false);
    expect(result.accent).toBe(normalizeAccent(accent));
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

describe('buildShopTheme with bad input', () => {
  const fallbackFor = buildShopTheme(DEFAULT_ACCENT);

  it.each(BAD_INPUTS)('returns the default olive theme with fallback: true for %j', (input) => {
    const result = buildShopTheme(input);
    expect(result.fallback).toBe(true);
    expect(result.accent).toBe(DEFAULT_ACCENT);
    expect(result.roles).toEqual(fallbackFor.roles);
    expect(result.warnings).toHaveLength(1);
  });
});

describe('the default theme', () => {
  it('is deep olive with warm off-white and soft dark backgrounds and no warnings', () => {
    const result = theme(DEFAULT_ACCENT);
    expect(result.adjusted).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.roles).toMatchSnapshot();
  });

  it('lists olive first among the picker presets, and every preset is valid', () => {
    expect(ACCENT_PRESETS[0]?.hex).toBe(DEFAULT_ACCENT);
    for (const preset of ACCENT_PRESETS) expect(normalizeAccent(preset.hex)).toBe(preset.hex);
  });
});
