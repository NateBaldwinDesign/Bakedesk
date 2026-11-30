/** Shop settings for the baker's admin (plan Section 6, `settings.get`). */
import { z } from 'zod';
import type { SettingsData } from '../../src/logic/contracts';
import { textCell } from '../../src/logic/sheetCells';
import { DEFAULT_ACCENT } from '../../src/logic/theme';
import type { ShopEnv } from './Env';
import { readTable, logLine, logSkipped } from './Table';
import { normalizeAccent, shopTheme, THEME_CACHE_SECONDS } from './Theme';

const settingRow = z.object({ key: textCell, value: z.string() });

/** Every Settings row as key → value text. Rows without a key are left out. */
export function readSettings(env: ShopEnv): Record<string, string> {
  const read = readTable(env, 'Settings', settingRow);
  logSkipped(env, 'settings.get', read);
  return Object.fromEntries(read.rows.filter((row) => row.key !== '').map((row) => [row.key, row.value]));
}

/** The accent to theme with. A value that isn't a color falls back to the default, with one Log row per cache period. */
export function shopAccent(env: ShopEnv, settings: Record<string, string>): { accentColor: string; accentInvalid: boolean } {
  const raw = (settings.accent_color ?? '').trim();
  if (raw === '') return { accentColor: DEFAULT_ACCENT, accentInvalid: false };
  const accent = normalizeAccent(raw);
  if (accent) return { accentColor: accent, accentInvalid: false };
  const warnedKey = `accent-warned:${raw}`;
  if (env.cache.get(warnedKey) === null) {
    env.withLock(() =>
      logLine(env, 'warn', 'settings.get', `accent_color "${raw}" in Settings is not a color like #4F5D2F, so the default olive green is used.`),
    );
    env.cache.put(warnedKey, '1', THEME_CACHE_SECONDS);
  }
  return { accentColor: DEFAULT_ACCENT, accentInvalid: true };
}

export function getSettings(env: ShopEnv): SettingsData {
  const settings = readSettings(env);
  const accent = shopAccent(env, settings);
  return { settings, ...accent, theme: shopTheme(env, accent.accentColor) };
}
