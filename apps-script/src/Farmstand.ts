/**
 * `farmstand.setOpen` (FS-01, D-155): the one-tap Open and Close. Opening saves when the farmstand closes itself
 * (today's usual closing time in the shop's time zone, or 11:59 PM when that has passed); closing clears it.
 * No trigger and no reminders: the storefront compares the saved time with the clock.
 */
import type { SettingsData } from '../../src/logic/contracts';
import { farmstandSetOpenPayload, openUntilFor } from '../../src/logic/farmstand';
import type { ShopEnv } from './Env';
import { clearStorefrontCache, getSettings, putSettings, readSettings } from './Settings';
import { parsePayload } from './Table';

export function setFarmstandOpen(payload: unknown, env: ShopEnv): SettingsData {
  const { open } = parsePayload(farmstandSetOpenPayload, payload);
  env.withLock(() => {
    const settings = readSettings(env);
    const timezone = (settings.timezone ?? '').trim() || env.timezone();
    const until = open ? openUntilFor(env.now(), settings.farmstand_close_time ?? '', timezone).toISOString() : '';
    putSettings(env, { farmstand_open_until: until });
  });
  clearStorefrontCache(env);
  return getSettings(env);
}
