/** Shop settings for the baker's admin (plan Section 6, `settings.get`). */
import { z } from 'zod';
import type { SettingsData } from '../../src/logic/contracts';
import { defaultSettings } from '../../src/logic/schema';
import { settingsSavePayload } from '../../src/logic/setupContracts';
import { centsToDollars, textCell, toCell } from '../../src/logic/sheetCells';
import { BACKGROUND_LIMITS, DEFAULT_ACCENT, resolveBackground, resolveExactButtons, resolveSecondary, resolveTint, SECONDARY_NONE } from '../../src/logic/theme';
import { isLogoColor } from '../../src/logic/headerLogo';
import { EMAIL_BUTTON_COLORS, EMAIL_HEADER_COLORS, EMAIL_HEADER_LOGOS, EMAIL_HEADER_STYLES, EMAIL_LOGO_ALIGNS, EMAIL_LOGO_HEIGHT, EMAIL_SIGNOFF_MAX, emailLogoHeightSchema, isEmailBackground, oneLine } from '../../src/logic/email';
import { DELIVERY_LIMITS, deliveryNotesSchema } from '../../src/logic/delivery';
import { deliveryAreaSchema, readDeliveryArea } from '../../src/logic/deliveryArea';
import { PICKUP_INSTRUCTIONS_MAX } from '../../src/logic/pickupPlace';
import { THANK_YOU_LIMITS, thankYouProblem } from '../../src/logic/thankYouTemplate';
import { ShopError, type ShopEnv } from './Env';
import { heroIconsCell, heroIconsOf } from '../../src/logic/heroIcons';
import { isHttpsUrl } from '../../src/logic/webAddress';
import { HEADER_LOGOS, HERO_EYEBROW_MAX, HERO_LOCATION_MAX, LANDING_TEXT_MAX, LANDING_TITLE_MAX, HERO_LOGO_SHAPES } from '../../src/logic/storefrontContracts';
import { appendRow, readTable, logLine, logSkipped, parsePayload } from './Table';
import { readSetting, renameFolder, rootFolderName } from './DriveFolders';
import { normalizeAccent, normalizeTint, shopTheme as themeFor, themeCacheKey, THEME_CACHE_SECONDS } from './Theme';
import {
  canFarmstand,
  FARMSTAND_ITEMS_MAX,
  FARMSTAND_LOCATION_MAX,
  FARMSTAND_QTY_MAX,
  farmstandItemSchema,
  isCloseTime,
  parseFarmstandItems,
} from '../../src/logic/farmstand';
import { readGoods } from './Goods';

/** The cache key for the public storefront reply; every setup-data write removes it. */
export const STOREFRONT_CACHE_KEY = 'storefront';

export const clearStorefrontCache = (env: ShopEnv): void => env.cache.remove(STOREFRONT_CACHE_KEY);

const settingRow = z.object({ key: textCell, value: z.string() });

/** Every Settings row as key → value text. Rows without a key are left out. */
export function readSettings(env: ShopEnv): Record<string, string> {
  const read = readTable(env, 'Settings', settingRow);
  logSkipped(env, 'settings.get', read);
  return Object.fromEntries(read.rows.filter((row) => row.key !== '').map((row) => [row.key, row.value]));
}

/** Shown until the baker types a shop name. Never the spreadsheet's file name (D-111). */
export const FALLBACK_SHOP_NAME = 'Your shop';

/** The shop name the baker typed in Settings > Brand. */
export const shopDisplayName = (settings: Record<string, string>): string =>
  (settings.business_name ?? '').trim() || FALLBACK_SHOP_NAME;

/** The shop name for `ping`, which also answers before the Settings tab exists. */
export const pingShopName = (env: ShopEnv): string => (env.setupComplete() ? shopDisplayName(readSettings(env)) : FALLBACK_SHOP_NAME);

/** The accent to theme with. A value that isn't a color falls back to the default, with one Log row per cache period. */
export function shopAccent(env: ShopEnv, settings: Record<string, string>): { accentColor: string; accentInvalid: boolean } {
  const raw = (settings.accent_color ?? '').trim();
  if (raw === '') return { accentColor: DEFAULT_ACCENT, accentInvalid: false };
  const accent = normalizeAccent(raw);
  if (accent) return { accentColor: accent, accentInvalid: false };
  const warnedKey = `accent-warned:${raw}`;
  if (env.cache.get(warnedKey) === null) {
    env.withLock(() =>
      logLine(env, 'warn', 'settings.get', `accent_color "${raw}" in Settings is not a color like #4F5D2F, so the default rust red is used.`),
    );
    env.cache.put(warnedKey, '1', THEME_CACHE_SECONDS);
  }
  return { accentColor: DEFAULT_ACCENT, accentInvalid: true };
}

/** Everything the theme is built from, apart from the accent. */
function themeInputs(settings: Record<string, string>) {
  return [
    resolveTint(settings.tint_color).tint,
    resolveExactButtons(settings),
    resolveSecondary(settings.secondary_color).secondary,
    resolveBackground(settings),
  ] as const;
}

/** The shop's theme from its Settings: the accent plus the background tint (blank or unreadable means warm, D-097). */
export function shopTheme(env: ShopEnv, settings: Record<string, string>) {
  return themeFor(env, shopAccent(env, settings).accentColor, ...themeInputs(settings));
}

export function getSettings(env: ShopEnv): SettingsData {
  const settings = readSettings(env);
  const accent = shopAccent(env, settings);
  return {
    settings,
    ...accent,
    theme: themeFor(env, accent.accentColor, ...themeInputs(settings)),
  };
}

/* ---------- settings.save (D-033) ---------- */

/** Keys only the script writes: counters, versions, Drive folders and picked files. */
const MANAGED = /^(order_counter|script_version|schema_version|site_url|backup_last_at|drive_.*|logo_file_id|header_logo_file_id|header_logo_2_file_id|logo_mask|header_logo_mask|header_logo_2_mask|cover_file_id|landing_photo_file_id|about_image_file_id|farmstand_photo_file_id|farmstand_open_until|farmstand_notice_.*|test_link_code)$/;

type Rule = (value: string) => string;
const refuse = (message: string): never => {
  throw new Error(message);
};

const text = (max: number, required = false): Rule => (value) => {
  const trimmed = value.trim();
  if (required && trimmed === '') refuse('this can’t be blank.');
  if (trimmed.length > max) refuse(`use ${max} characters or fewer.`);
  return trimmed;
};

const yesNo: Rule = (value) => {
  const upper = value.trim().toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE') return upper;
  return refuse('use yes or no.');
};

const wholeNumber = (min: number, max: number, blankOk = false): Rule => (value) => {
  const trimmed = value.trim();
  if (blankOk && trimmed === '') return '';
  const number = Number(trimmed);
  if (trimmed === '' || !Number.isInteger(number)) refuse('use a whole number.');
  if (number < min || number > max) refuse(`use a number between ${min} and ${max}.`);
  return String(number);
};

const oneOf = (...choices: string[]): Rule => (value) => {
  const trimmed = value.trim();
  return choices.includes(trimmed) ? trimmed : refuse(`use one of: ${choices.join(', ')}.`);
};

/** A dollar amount from 0 up; blank stays blank. */
const dollars = (maxCents: number): Rule => (value) => {
  const trimmed = value.trim();
  if (trimmed === '') return '';
  const number = Number(trimmed);
  const cents = Math.round(number * 100);
  if (!Number.isFinite(number) || number < 0 || Math.abs(cents - number * 100) > 1e-6) return refuse('use a dollar amount like 5 or 5.50.');
  return cents <= maxCents ? centsToDollars(cents) : refuse(`use $${maxCents / 100} or less.`);
};

/** JSON BakeDesk can read, checked and tidied by `schema`. */
const json = <T>(schema: z.ZodType<T>, empty: string, wrong: string): Rule => (value) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value.trim() === '' ? empty : value);
  } catch {
    return refuse(wrong);
  }
  const result = schema.safeParse(parsed);
  return result.success ? JSON.stringify(result.data) : refuse(result.error.issues[0]?.message ?? wrong);
};

/** The thank-you email's words: only fill-ins BakeDesk knows (DELIVERY-01). */
const thankYouText = (max: number, singleLine: boolean): Rule => (value) => {
  const clean = text(max, true)(singleLine ? oneLine(value) : value);
  const problem = thankYouProblem(clean);
  return problem ? refuse(problem) : clean;
};

/** A header logo color (SF-HEADER-03); blank keeps the logo's own colors. */
const logoColor: Rule = (value) => {
  const trimmed = value.trim().toUpperCase();
  return trimmed === '' || isLogoColor(trimmed) ? trimmed : refuse('use a color like #A4462A, or leave it blank.');
};

const socialLinks: Rule = (value) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value.trim() === '' ? '[]' : value);
  } catch {
    return refuse('this isn’t a list of links BakeDesk can read.');
  }
  const link = z.object({
    label: z.string().trim().min(1).max(40),
    url: z.string().trim().max(300).regex(/^https:\/\/\S+$/),
  });
  const list = z.array(link).max(8).safeParse(parsed);
  if (!list.success) return refuse('up to 8 links, each with a short label and a web address starting with https://.');
  return JSON.stringify(list.data);
};

/** The farmstand's goods (FS-01): a list BakeDesk can read, each good once. Which goods may be on it is checked after. */
const farmstandGoods: Rule = (value) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value.trim() === '' ? '[]' : value);
  } catch {
    return refuse('this isn’t a list of goods BakeDesk can read.');
  }
  const list = z.array(farmstandItemSchema).max(FARMSTAND_ITEMS_MAX).safeParse(parsed);
  if (!list.success) {
    return refuse(`up to ${FARMSTAND_ITEMS_MAX} goods, each Available, Sold out or Coming soon, with a count from 0 to ${FARMSTAND_QTY_MAX} or none.`);
  }
  const ids = list.data.map((item) => item.goodId);
  if (new Set(ids).size !== ids.length) return refuse('each good can only be on the farmstand once.');
  return JSON.stringify(list.data);
};

/** Farmstand goods must be Active and have a set price (FS-01). The caller holds the lock. */
function farmstandGoodsProblem(env: ShopEnv, json: string): string | null {
  const goods = new Map(readGoods(env, 'settings.save').rows.map((good) => [good.goodId, good]));
  const names: string[] = [];
  for (const item of parseFarmstandItems(json)) {
    const good = goods.get(item.goodId);
    if (!good) names.push('a good that no longer exists');
    else if (!canFarmstand(good)) names.push(good.name);
  }
  if (names.length === 0) return null;
  return `The farmstand can only show Active goods with a set price. Check: ${names.join(', ')}.`;
}

const RULES: Record<string, Rule> = {
  business_name: text(80, true),
  hero_eyebrow: text(HERO_EYEBROW_MAX),
  hero_icons: (value) => (value.trim() === '' ? '' : heroIconsCell(heroIconsOf(value)) || refuse('pick three icons from the list.')),
  tagline: text(140),
  hero_text: text(400),
  landing_title: (value) => oneLine(text(LANDING_TITLE_MAX)(value)),
  landing_text: text(LANDING_TEXT_MAX),
  cta_title: text(80),
  cta_text: text(280),
  cta_button: text(30),
  about_text: text(5000),
  about_link_url: (value) => {
    const trimmed = value.trim();
    return trimmed === '' || isHttpsUrl(trimmed) ? trimmed : refuse('use a full web address that starts with https://');
  },
  policies_text: text(5000),
  terms_text: text(5000),
  default_pickup_address: text(300),
  pickup_instructions: text(PICKUP_INSTRUCTIONS_MAX),
  contact_phone: text(40),
  business_details: text(500),
  venmo_handle: text(80),
  cashapp_cashtag: text(80),
  paypal_handle: text(80),
  zelle_contact: text(80),
  payment_notes: text(1000),
  cash_note: text(200),
  contact_email: (value) => {
    const trimmed = value.trim();
    return trimmed === '' || z.string().email().safeParse(trimmed).success ? trimmed : refuse('use an email address like you@example.com.');
  },
  timezone: (value) => {
    const trimmed = value.trim();
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: trimmed }).resolvedOptions().timeZone;
    } catch {
      return refuse('use a time zone like America/Chicago.');
    }
  },
  currency: (value) => (/^[A-Z]{3}$/.test(value.trim().toUpperCase()) ? value.trim().toUpperCase() : refuse('use a 3-letter code like USD.')),
  accent_color: (value) => normalizeAccent(value) ?? refuse('use a color like #4F5D2F.'),
  tint_color: (value) => normalizeTint(value) ?? refuse('use a color like #A37640, or none.'),
  secondary_color: (value) => {
    const { secondary, invalid } = resolveSecondary(value);
    if (invalid) return refuse('use a color like #4F5D2F, or leave it blank for none.');
    return secondary === SECONDARY_NONE ? '' : secondary;
  },
  exact_buttons_light: yesNo,
  exact_buttons_dark: yesNo,
  background_light: wholeNumber(BACKGROUND_LIMITS.light.min, BACKGROUND_LIMITS.light.max, true),
  background_dark: wholeNumber(BACKGROUND_LIMITS.dark.min, BACKGROUND_LIMITS.dark.max, true),
  card_contrast: wholeNumber(BACKGROUND_LIMITS.contrast.min, BACKGROUND_LIMITS.contrast.max, true),
  paused: yesNo,
  terms_required: yesNo,
  delivery_on: yesNo,
  delivery_area_json: json(deliveryAreaSchema, '{"areas":[],"holes":[]}', 'this isn’t an area BakeDesk can read.'),
  delivery_fee: dollars(DELIVERY_LIMITS.fee),
  delivery_limit: wholeNumber(1, DELIVERY_LIMITS.perDay, true),
  delivery_notes_json: json(deliveryNotesSchema, '[]', 'this isn’t a list of notes BakeDesk can read.'),
  thank_you_on: yesNo,
  thank_you_subject: thankYouText(THANK_YOU_LIMITS.subject, true),
  thank_you_message: thankYouText(THANK_YOU_LIMITS.message, false),
  hero_show_lead_time: yesNo,
  hero_show_handoff: yesNo,
  hero_show_location: yesNo,
  hero_location: (value) => oneLine(text(HERO_LOCATION_MAX)(value)),
  hero_logo_on: yesNo,
  hero_logo_shape: oneOf(...HERO_LOGO_SHAPES),
  header_logo: oneOf(...HEADER_LOGOS),
  header_logo_dark: oneOf('', ...HEADER_LOGOS),
  header_name_on: yesNo,
  header_logo_color: logoColor,
  header_logo_color_dark: logoColor,
  cta_on: yesNo,
  reviews_on: yesNo,
  section_upcoming_drop_on: yesNo,
  ended_drop_pages_on: yesNo,
  section_featured_on: yesNo,
  section_menu_on: yesNo,
  section_farmstand_on: yesNo,
  section_about_on: yesNo,
  section_gallery_on: yesNo,
  section_policies_on: yesNo,
  section_faq_on: yesNo,
  farmstand_close_time: (value) => (isCloseTime(value) ? value.trim() : refuse('pick a time like 6:00 PM.')),
  farmstand_location: (value) => oneLine(text(FARMSTAND_LOCATION_MAX)(value)),
  farmstand_goods_json: farmstandGoods,
  notify_email_on: yesNo,
  lead_time_days: wholeNumber(0, 365),
  payment_policy_days: wholeNumber(0, 365),
  booking_horizon_months: wholeNumber(1, 24),
  max_orders_per_day: wholeNumber(1, 1000, true),
  deposit_mode: oneOf('percent', 'flat', 'none'),
  deposit_value: (value) => value.trim(),
  social_links_json: socialLinks,
  email_header_color: oneOf(...EMAIL_HEADER_COLORS),
  email_button_color: oneOf(...EMAIL_BUTTON_COLORS),
  email_header_style: oneOf(...EMAIL_HEADER_STYLES),
  email_header_logo: oneOf(...EMAIL_HEADER_LOGOS),
  email_header_logo_height: (value) => {
    const height = emailLogoHeightSchema.safeParse(Number(value));
    return height.success ? String(height.data) : refuse(`use a whole number from ${EMAIL_LOGO_HEIGHT.min} to ${EMAIL_LOGO_HEIGHT.max}.`);
  },
  email_header_logo_align: oneOf(...EMAIL_LOGO_ALIGNS),
  email_signoff: (value) => oneLine(text(EMAIL_SIGNOFF_MAX)(value)),
  email_background: (value) => {
    const trimmed = value.trim();
    const clean = trimmed.startsWith('#') ? trimmed.toUpperCase() : trimmed;
    return isEmailBackground(clean) ? clean : refuse('use page, soft, accent or a color like #F4EDE4.');
  },
};

/** Deposit value depends on the mode, so it's checked after the save is merged with the current settings. */
function depositValue(mode: string, value: string): string {
  if (mode === 'none') return value;
  const number = Number(value);
  if (value === '' || !Number.isFinite(number)) return refuse('use a number.');
  if (mode === 'percent') {
    return number >= 0 && number <= 100 ? String(number) : refuse('use a percent between 0 and 100.');
  }
  const cents = Math.round(number * 100);
  if (number < 0 || Math.abs(cents - number * 100) > 1e-6) return refuse('use a dollar amount like 25 or 25.50.');
  return centsToDollars(cents);
}

function checkValues(
  env: ShopEnv,
  raw: Record<string, string | number | boolean>,
  current: Record<string, string>,
): Record<string, string> {
  const problems: string[] = [];
  const clean: Record<string, string> = {};
  for (const [key, input] of Object.entries(raw)) {
    const value = typeof input === 'boolean' ? (input ? 'TRUE' : 'FALSE') : String(input);
    const rule = Object.prototype.hasOwnProperty.call(RULES, key) ? RULES[key] : undefined;
    if (MANAGED.test(key)) problems.push(`${key} is set by BakeDesk itself.`);
    else if (!rule) problems.push(`BakeDesk has no setting called ${key}.`);
    else {
      try {
        clean[key] = rule(value);
      } catch (error) {
        problems.push(`${key}: ${(error as Error).message}`);
      }
    }
  }
  if (problems.length === 0 && ('deposit_value' in clean || 'deposit_mode' in clean)) {
    const mode = clean.deposit_mode ?? current.deposit_mode ?? 'percent';
    try {
      clean.deposit_value = depositValue(mode, (clean.deposit_value ?? current.deposit_value ?? '').trim());
    } catch (error) {
      problems.push(`deposit_value: ${(error as Error).message}`);
    }
  }
  if (problems.length === 0 && clean.farmstand_goods_json !== undefined) {
    const problem = farmstandGoodsProblem(env, clean.farmstand_goods_json);
    if (problem) problems.push(problem);
  }
  if (problems.length === 0 && (clean.delivery_on !== undefined || clean.delivery_area_json !== undefined)) {
    const on = (clean.delivery_on ?? current.delivery_on ?? '').trim().toUpperCase() === 'TRUE';
    if (on && readDeliveryArea(clean.delivery_area_json ?? current.delivery_area_json).areas.length === 0) {
      problems.push('Draw your delivery area before turning on delivery.');
    }
  }
  if (problems.length > 0) throw new ShopError('BAD_REQUEST', problems.join(' '));
  return clean;
}

/** Writes Settings values, adding rows that are missing. The caller holds the lock and has checked the values. */
export function putSettings(env: ShopEnv, values: Record<string, string>, publicKeys: ReadonlySet<string> = new Set()): void {
  const rows = env.tabs.readRows('Settings');
  for (const [key, value] of Object.entries(values)) {
    const index = rows.findIndex((row) => (row.key ?? '').trim() === key);
    if (index >= 0) env.tabs.updateCells('Settings', index, { value: toCell(value) });
    else appendRow(env, 'Settings', { key, value, public: publicKeys.has(key) });
  }
}

export function saveSettings(payload: unknown, env: ShopEnv): SettingsData {
  const { values } = parsePayload(settingsSavePayload, payload);
  const publicKeys = new Set(
    defaultSettings({ businessName: '', timezone: '', scriptVersion: '' }).filter((row) => row.public).map((row) => row.key),
  );
  let oldKey = '';
  let newKey = '';
  env.withLock(() => {
    const current = readSettings(env);
    const clean = checkValues(env, values, current);
    const oldAccent = shopAccent(env, current).accentColor;
    putSettings(env, clean, publicKeys);
    if (clean.business_name !== undefined && clean.business_name.trim() !== (current.business_name ?? '').trim()) {
      renameFolder(env, readSetting(env, 'drive_root_id'), rootFolderName(clean.business_name), 'settings.save');
    }
    oldKey = themeCacheKey(oldAccent, ...themeInputs(current));
    newKey = themeCacheKey(clean.accent_color ?? oldAccent, ...themeInputs({ ...current, ...clean }));
  });
  if (newKey !== oldKey) {
    env.cache.remove(oldKey);
    env.cache.remove(newKey);
  }
  clearStorefrontCache(env);
  return getSettings(env);
}
