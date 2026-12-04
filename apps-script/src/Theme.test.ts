import { describe, expect, it } from 'vitest';
import { shopThemeSchema } from '../../src/logic/contracts';
import { DEFAULT_ACCENT, DEFAULT_BACKGROUND, DEFAULT_TINT, THEME_GENERATOR_VERSION, TINT_NONE } from '../../src/logic/theme';
import { normalizeAccent, shopTheme, themeCacheKey } from './Theme';
import { makeTestEnv } from './testEnv';

describe('normalizeAccent', () => {
  it('accepts #RGB and #RRGGBB (the # is optional) in any case, as uppercase #RRGGBB', () => {
    expect(normalizeAccent('#4f5d2f')).toBe('#4F5D2F');
    expect(normalizeAccent(' #abc ')).toBe('#AABBCC');
    expect(normalizeAccent('4f5d2f')).toBe('#4F5D2F');
  });

  it('refuses anything else', () => {
    for (const text of ['', 'olive', '#12345', '#GGGGGG']) expect(normalizeAccent(text)).toBeNull();
  });
});

describe('shopTheme', () => {
  it('builds a valid theme once, then serves it from the cache', () => {
    const env = makeTestEnv();
    const key = themeCacheKey('#B5462F', TINT_NONE);
    expect(key).toBe(`theme:#B5462F:none:${THEME_GENERATOR_VERSION}`);
    const first = shopTheme(env, '#B5462F', TINT_NONE);
    expect(shopThemeSchema.parse(first).accent).toBe('#B5462F');
    expect(env.store.get(key)).toBe(JSON.stringify(first));

    // Prove the second call reads the cache: plant a marker in the cached copy.
    env.store.set(key, JSON.stringify({ ...first, warnings: ['from cache'] }));
    expect(shopTheme(env, '#B5462F', TINT_NONE).warnings).toEqual(['from cache']);
  });

  it('keeps a secondary color in its own cache entry, leaving the usual key unchanged', () => {
    const env = makeTestEnv();
    expect(themeCacheKey('#B5462F', TINT_NONE, undefined, 'none')).toBe(themeCacheKey('#B5462F', TINT_NONE));
    const key = themeCacheKey('#B5462F', TINT_NONE, undefined, '#4F5D2F');
    expect(key).toBe(`theme:#B5462F:none:secondary-#4F5D2F:${THEME_GENERATOR_VERSION}`);
    const built = shopTheme(env, '#B5462F', TINT_NONE, undefined, '#4F5D2F');
    expect(built.roles.light.secondaryText).toBe('#4F5D2F');
    expect(env.store.get(key)).toBe(JSON.stringify(built));
  });

  it('keeps a changed background in its own cache entry, leaving the usual key unchanged', () => {
    const env = makeTestEnv();
    expect(themeCacheKey('#B5462F', TINT_NONE, undefined, undefined, DEFAULT_BACKGROUND)).toBe(themeCacheKey('#B5462F', TINT_NONE));
    const levels = { light: 94, dark: 20, contrast: 12 };
    const key = themeCacheKey('#B5462F', TINT_NONE, undefined, undefined, levels);
    expect(key).toBe(`theme:#B5462F:none:background-94-20-12:${THEME_GENERATOR_VERSION}`);
    const built = shopTheme(env, '#B5462F', TINT_NONE, undefined, undefined, levels);
    expect(built.roles.light.background).not.toBe(shopTheme(env, '#B5462F', TINT_NONE).roles.light.background);
    expect(env.store.get(key)).toBe(JSON.stringify(built));
  });

  it('rebuilds when the cached copy is damaged', () => {
    const env = makeTestEnv();
    env.store.set(themeCacheKey(DEFAULT_ACCENT, DEFAULT_TINT), '{"not":"a theme"}');
    expect(shopTheme(env, DEFAULT_ACCENT, DEFAULT_TINT).accent).toBe(DEFAULT_ACCENT);
  });
});
