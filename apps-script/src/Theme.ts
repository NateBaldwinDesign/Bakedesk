/** The shop's color theme, built by Chromagentic from the accent and tint colors and cached (plan Section 15.6, D-097). */
import { shopThemeSchema, type ShopTheme } from '../../src/logic/contracts';
import { ADJUSTED_BUTTONS, buildShopTheme, SECONDARY_NONE, THEME_GENERATOR_VERSION, type ExactButtons } from '../../src/logic/theme';
import type { ShopEnv } from './Env';

export { normalizeAccent, normalizeTint } from '../../src/logic/theme';

/** Six hours, the longest Apps Script keeps a cached value. */
export const THEME_CACHE_SECONDS = 6 * 60 * 60;

/** Exact buttons and a secondary color add parts to the key, so the usual key stays the same. */
export const themeCacheKey = (accent: string, tint: string, exact: ExactButtons = ADJUSTED_BUTTONS, secondary: string = SECONDARY_NONE) => {
  const modes = `${exact.light ? 'light' : ''}${exact.dark ? 'dark' : ''}`;
  const second = secondary === SECONDARY_NONE ? '' : `secondary-${secondary}:`;
  return `theme:${accent}:${tint}:${modes ? `exact-${modes}:` : ''}${second}${THEME_GENERATOR_VERSION}`;
};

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

/** The theme for an already-normalized accent (#RRGGBB), tint and secondary color, from the cache when it is there. */
export function shopTheme(
  env: ShopEnv,
  accent: string,
  tint: string,
  exact: ExactButtons = ADJUSTED_BUTTONS,
  secondary: string = SECONDARY_NONE,
): ShopTheme {
  const key = themeCacheKey(accent, tint, exact, secondary);
  const hit = cachedTheme(env, key);
  if (hit) return hit;
  const theme = buildShopTheme(accent, tint, exact, secondary);
  env.cache.put(key, JSON.stringify(theme), THEME_CACHE_SECONDS);
  return theme;
}
