/**
 * `farmstand.setOpen` (FS-01, D-155): the one-tap Open and Close. Opening saves when the farmstand closes itself
 * (today's usual closing time in the shop's time zone, or 11:59 PM when that has passed); closing clears it.
 * No trigger and no reminders: the storefront compares the saved time with the clock.
 *
 * `farmstand.setNotice` (FS-NOTICE-01): closed for weather or an event, with a reason, an icon and a short message,
 * through the end of a day the baker picks. It ends by itself the same way; opening the farmstand ends it too.
 */
import type { SettingsData } from '../../src/logic/contracts';
import {
  dateIn,
  endOfDayIn,
  farmstandSetNoticePayload,
  farmstandSetOpenPayload,
  noticeIconFor,
  noticeProblem,
  openUntilFor,
} from '../../src/logic/farmstand';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache, getSettings, putSettings, readSettings } from './Settings';
import { parsePayload } from './Table';

const NO_NOTICE = {
  farmstand_notice_until: '',
  farmstand_notice_reason: '',
  farmstand_notice_icon: '',
  farmstand_notice_message: '',
};

const shopZone = (env: ShopEnv, settings: Record<string, string>) => (settings.timezone ?? '').trim() || env.timezone();

export function setFarmstandOpen(payload: unknown, env: ShopEnv): SettingsData {
  const { open } = parsePayload(farmstandSetOpenPayload, payload);
  env.withLock(() => {
    const settings = readSettings(env);
    const timezone = shopZone(env, settings);
    const until = open ? openUntilFor(env.now(), settings.farmstand_close_time ?? '', timezone).toISOString() : '';
    putSettings(env, open ? { farmstand_open_until: until, ...NO_NOTICE } : { farmstand_open_until: until });
  });
  clearStorefrontCache(env);
  return getSettings(env);
}

export function setFarmstandNotice(payload: unknown, env: ShopEnv): SettingsData {
  const input = parsePayload(farmstandSetNoticePayload, payload);
  env.withLock(() => {
    if ('end' in input) {
      putSettings(env, NO_NOTICE);
      return;
    }
    const settings = readSettings(env);
    const timezone = shopZone(env, settings);
    const problem = noticeProblem(input, dateIn(env.now(), timezone));
    if (problem) throw new ShopError('BAD_REQUEST', problem);
    putSettings(env, {
      farmstand_open_until: '',
      farmstand_notice_until: endOfDayIn(input.through, timezone).toISOString(),
      farmstand_notice_reason: input.reason,
      farmstand_notice_icon: noticeIconFor(input.reason, input.icon ?? ''),
      farmstand_notice_message: input.message.trim().replace(/\s+/g, ' '),
    });
  });
  clearStorefrontCache(env);
  return getSettings(env);
}
