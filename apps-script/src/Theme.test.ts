import { describe, expect, it } from 'vitest';
import { shopThemeSchema } from '../../src/logic/contracts';
import { DEFAULT_ACCENT, THEME_GENERATOR_VERSION } from '../../src/logic/theme';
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
    const key = themeCacheKey('#B5462F');
    expect(key).toBe(`theme:#B5462F:${THEME_GENERATOR_VERSION}`);
    const first = shopTheme(env, '#B5462F');
    expect(shopThemeSchema.parse(first).accent).toBe('#B5462F');
    expect(env.store.get(key)).toBe(JSON.stringify(first));

    // Prove the second call reads the cache: plant a marker in the cached copy.
    env.store.set(key, JSON.stringify({ ...first, warnings: ['from cache'] }));
    expect(shopTheme(env, '#B5462F').warnings).toEqual(['from cache']);
  });

  it('rebuilds when the cached copy is damaged', () => {
    const env = makeTestEnv();
    env.store.set(themeCacheKey(DEFAULT_ACCENT), '{"not":"a theme"}');
    expect(shopTheme(env, DEFAULT_ACCENT).accent).toBe(DEFAULT_ACCENT);
  });
});
