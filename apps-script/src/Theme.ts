/** The shop's color theme, built by Chromagentic from the accent color and cached (plan Section 15.6). */
import { shopThemeSchema, type ShopTheme } from '../../src/logic/contracts';
import { buildShopTheme, THEME_GENERATOR_VERSION } from '../../src/logic/theme';
import type { ShopEnv } from './Env';

export { normalizeAccent } from '../../src/logic/theme';

/** Six hours, the longest Apps Script keeps a cached value. */
export const THEME_CACHE_SECONDS = 6 * 60 * 60;

export const themeCacheKey = (accent: string) => `theme:${accent}:${THEME_GENERATOR_VERSION}`;

function cachedTheme(env: ShopEnv, key: string): ShopTheme | null {
  const text = env.cache.get(key);
  if (text === null) return null;
  try {
    const parsed = shopThemeSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The theme for an already-normalized accent (#RRGGBB), from the cache when it is there. */
export function shopTheme(env: ShopEnv, accent: string): ShopTheme {
  const key = themeCacheKey(accent);
  const hit = cachedTheme(env, key);
  if (hit) return hit;
  const theme = buildShopTheme(accent);
  env.cache.put(key, JSON.stringify(theme), THEME_CACHE_SECONDS);
  return theme;
}
