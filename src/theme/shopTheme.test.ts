import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, isVirtualColor, mergeMantineTheme, mergeThemeOverrides } from '@mantine/core';
import { FEEDBACK_NAMES } from '../logic/contracts';
import { buildShopTheme } from '../logic/theme';
import { DEFAULT_SHOP_THEME } from './generated/defaultTheme';
import { BODY_FONT, HEADING_FONT, PILL, mantineTheme } from './mantineTheme';
import {
  STATUS_COLOR,
  UNUSED_MANTINE_HUES,
  bakedeskVariables,
  highContrastCss,
  highContrastRoles,
  toMantine,
  variantColorResolver,
} from './shopTheme';

const HEX = /^#[0-9a-f]{6}$/i;
const shop = buildShopTheme('#B5552F');
const mapped = toMantine(shop);
const theme = mergeMantineTheme(DEFAULT_THEME, mergeThemeOverrides(mantineTheme, mapped.theme));
const resolved = mapped.cssVariablesResolver(theme);

const COLOR_VARIANTS = ['filled', 'filled-hover', 'light', 'light-hover', 'light-color', 'outline', 'outline-hover', 'text'];
const REQUIRED = [
  '--mantine-color-body',
  '--mantine-color-text',
  '--mantine-color-dimmed',
  '--mantine-color-placeholder',
  '--mantine-color-default-border',
  '--mantine-color-default',
  '--mantine-color-default-hover',
  '--mantine-color-default-color',
  '--mantine-primary-color-filled',
  '--mantine-primary-color-filled-hover',
  '--mantine-primary-color-light',
  '--mantine-primary-color-light-hover',
  '--mantine-primary-color-light-color',
  '--mantine-primary-color-contrast',
  '--mantine-color-error',
  '--mantine-color-anchor',
  ...['accent', ...Object.values(STATUS_COLOR)].flatMap((name) => COLOR_VARIANTS.map((v) => `--mantine-color-${name}-${v}`)),
  '--bd-color-surface-background',
  '--bd-color-surface-raised',
  '--bd-color-surface-floating',
  '--bd-color-text',
  '--bd-color-text-subtle',
  '--bd-color-text-disabled',
  '--bd-color-border',
  '--bd-color-border-strong',
  '--bd-color-accent',
  '--bd-color-accent-hover',
  '--bd-color-accent-active',
  '--bd-color-text-on-accent',
  ...FEEDBACK_NAMES.flatMap((name) => [
    `--bd-color-${name}`,
    `--bd-color-${name}-background`,
    `--bd-color-${name}-border`,
    `--bd-color-text-on-${name}`,
  ]),
];

describe('toMantine', () => {
  it('merges with Mantine’s default theme and uses the accent as the primary color', () => {
    expect(theme.primaryColor).toBe('accent');
    expect(isVirtualColor(theme.colors.accent)).toBe(true);
    expect(theme.primaryShade).toEqual(shop.primaryShade);
    expect(theme.autoContrast).toBe(false);
  });

  it('uses Chromagentic palettes for every shop color', () => {
    expect([...theme.colors['accent-light']!]).toEqual(shop.palettes.accentLight);
    expect([...theme.colors['accent-dark']!]).toEqual(shop.palettes.accentDark);
    expect([...theme.colors.gray]).toEqual(shop.palettes.gray);
    expect([...theme.colors.dark]).toEqual(shop.palettes.dark);
    for (const [status, hue] of Object.entries(STATUS_COLOR)) {
      expect([...theme.colors[hue]!], status).toEqual(shop.palettes[hue as 'red']);
    }
  });

  it('points every unused Mantine hue at the neutral palette', () => {
    for (const hue of UNUSED_MANTINE_HUES) expect([...theme.colors[hue]!], hue).toEqual(shop.palettes.gray);
  });

  it.each(['light', 'dark'] as const)('sets every required %s-mode variable to a Chromagentic color', (scheme) => {
    const section = resolved[scheme] as Record<string, string>;
    for (const name of REQUIRED) expect(section[name], name).toMatch(HEX);
    expect(section['--mantine-color-body']).toBe(shop.roles[scheme].background);
    expect(section['--mantine-primary-color-filled']).toBe(shop.roles[scheme].accent);
    expect(section['--mantine-primary-color-contrast']).toBe(shop.roles[scheme].textOnAccent);
    expect(section['--mantine-color-anchor']).toBe(shop.roles[scheme].accentText);
    expect(section['--mantine-color-red-light']).toBe(shop.roles[scheme].errorBackground);
  });

  it('works for the generated default theme too', () => {
    expect(() => toMantine(DEFAULT_SHOP_THEME).cssVariablesResolver(theme)).not.toThrow();
  });

  it('keeps photo-caption colors neutral and independent of the shop accent and color scheme', () => {
    const other = toMantine(buildShopTheme('#FFFF00')).cssVariablesResolver(theme);
    for (const variables of [resolved.variables, other.variables]) {
      expect(variables['--bd-color-photo-caption']).toBe('#ffffff');
      expect(variables['--bd-color-photo-scrim']).toBe('#000000');
    }
  });
});

describe('variantColorResolver', () => {
  const resolve = (color: string, variant = 'filled') => variantColorResolver({ color, theme, variant });

  it('uses the matching on-color for filled shop colors', () => {
    expect(resolve('accent').color).toBe('var(--bd-color-text-on-accent)');
    expect(resolve(STATUS_COLOR.error).color).toBe('var(--bd-color-text-on-error)');
    expect(resolve(STATUS_COLOR.warning).color).toBe('var(--bd-color-text-on-warning)');
  });

  it('leaves other variants to Mantine, which reads the variables above', () => {
    expect(resolve('accent', 'light').color).toBe('var(--mantine-color-accent-light-color)');
    expect(resolve('accent', 'outline').color).toBe('var(--mantine-color-accent-outline)');
  });
});

describe('the restyled look (D-071)', () => {
  it('sets headings in bold Caladea and body text in Source Sans 3', () => {
    expect(theme.headings.fontFamily).toBe(HEADING_FONT);
    expect(HEADING_FONT.startsWith('Caladea')).toBe(true);
    expect(theme.headings.fontWeight).toBe('700');
    expect(theme.fontFamily).toBe(BODY_FONT);
    expect(BODY_FONT.startsWith("'Source Sans 3 Variable'")).toBe(true);
  });

  it('makes buttons and chips pills', () => {
    for (const name of ['Button', 'ActionIcon', 'Chip', 'SegmentedControl'] as const) {
      expect(theme.components[name]?.defaultProps?.radius).toBe(PILL);
    }
  });

  it('keeps the shop accent and uses soft badges', () => {
    expect(theme.primaryColor).toBe('accent');
    expect(theme.components.Badge?.defaultProps?.variant).toBe('light');
  });
});

describe('heading color', () => {
  it('uses the heading role, or body text for themes saved before it existed', () => {
    const { light } = shop.roles;
    expect(bakedeskVariables(light)['--bd-color-text-heading']).toBe(light.textHeading);
    expect(bakedeskVariables({ ...light, textHeading: undefined })['--bd-color-text-heading']).toBe(light.text);
  });

  it('uses the secondary text color for --bd-color-label-text, or the accent text when there is none (SF-C2-01)', () => {
    const { light } = shop.roles;
    expect(bakedeskVariables({ ...light, secondaryText: '#4F5D2F' })['--bd-color-label-text']).toBe('#4F5D2F');
    expect(bakedeskVariables({ ...light, secondaryText: undefined })['--bd-color-label-text']).toBe(light.accentText);
  });

  it('uses the secondary text color for --bd-color-secondary-text, or the subtle text when there is none', () => {
    const { light } = shop.roles;
    expect(bakedeskVariables({ ...light, secondaryText: '#4F5D2F' })['--bd-color-secondary-text']).toBe('#4F5D2F');
    expect(bakedeskVariables({ ...light, secondaryText: undefined })['--bd-color-secondary-text']).toBe(light.textSubtle);
  });
});

describe('increased contrast', () => {
  it('swaps in the high-contrast colors only while data-contrast is "more"', () => {
    const css = highContrastCss(highContrastRoles(shop, DEFAULT_SHOP_THEME));
    expect(css).toContain(':root[data-contrast="more"][data-mantine-color-scheme="light"]');
    expect(css).toContain(`--mantine-color-text: ${shop.highContrast?.light.text};`);
    expect(css).toContain(':root[data-contrast="more"][data-mantine-color-scheme="dark"]');
    expect(css).toContain(`--bd-color-border: ${shop.highContrast?.dark.border};`);
  });

  it("keeps an older theme's own colors but borrows strong text and borders until the script makes its own", () => {
    const high = highContrastRoles({ ...shop, highContrast: undefined }, DEFAULT_SHOP_THEME);
    for (const scheme of ['light', 'dark'] as const) {
      expect(high[scheme].accent).toBe(shop.roles[scheme].accent);
      expect(high[scheme].background).toBe(shop.roles[scheme].background);
      expect(high[scheme].text).toBe(DEFAULT_SHOP_THEME.highContrast?.[scheme].text);
      expect(high[scheme].borderStrong).toBe(DEFAULT_SHOP_THEME.highContrast?.[scheme].borderStrong);
    }
  });
});
