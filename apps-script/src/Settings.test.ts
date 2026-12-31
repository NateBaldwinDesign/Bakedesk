import { describe, expect, it } from 'vitest';
import { sessionDataSchema, settingsDataSchema, type ApiResponse } from '../../src/logic/contracts';
import { DEFAULT_ACCENT, DEFAULT_TINT } from '../../src/logic/theme';
import { handleRequest } from './Main';
import { runSetup } from './Setup';
import { updateRow } from './Table';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { themeCacheKey } from './Theme';
import { makeTestEnv, signedInShop, type TestEnv } from './testEnv';

const signedIn = () => {
  const env = makeTestEnv();
  runSetup(env, '0.3.2');
  const login = handleRequest(JSON.stringify({ action: 'auth.login', payload: { idToken: 'header.payload.signature-from-google' } }), env);
  return { env, token: sessionDataSchema.parse(login.ok && login.data).token };
};
const getSettings = (env: TestEnv, token?: string): ApiResponse => handleRequest(JSON.stringify({ action: 'settings.get', token }), env);
const data = (reply: ApiResponse) => settingsDataSchema.parse(reply.ok && reply.data);

describe('settings.get', () => {
  it('needs the owner to be signed in', () => {
    const { env } = signedIn();
    expect(getSettings(env)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('returns every Settings row and the theme for the shop accent', () => {
    const { env, token } = signedIn();
    updateRow(env, 'Settings', 'key', 'accent_color', { value: '#b5462f' });
    const result = data(getSettings(env, token));
    expect(result.settings).toMatchObject({ business_name: '', lead_time_days: '3', accent_color: '#b5462f' });
    expect(result).toMatchObject({ accentColor: '#B5462F', accentInvalid: false });
    expect(result.theme.accent).toBe('#B5462F');
  });

  it('falls back to the default accent when the Sheet value is not a color, and logs it once', () => {
    const { env, token } = signedIn();
    updateRow(env, 'Settings', 'key', 'accent_color', { value: 'olive green' });
    const result = data(getSettings(env, token));
    expect(result).toMatchObject({ accentColor: DEFAULT_ACCENT, accentInvalid: true });
    expect(result.theme.accent).toBe(DEFAULT_ACCENT);
    getSettings(env, token);
    const logged = env.tabs.readRows('Log').filter((row) => row.action === 'settings.get');
    expect(logged).toHaveLength(1);
    expect(logged[0]?.message).toContain('"olive green" in Settings is not a color');
  });

  it('keeps working when someone deletes the accent row', () => {
    const { env, token } = signedIn();
    const sheet = env.sheet.get('Settings');
    if (sheet) sheet.rows = sheet.rows.filter((row) => row[0] !== 'accent_color');
    expect(data(getSettings(env, token))).toMatchObject({ accentColor: DEFAULT_ACCENT, accentInvalid: false });
  });
});

describe('settings.save', () => {
  it('validates payment-policy days without altering old deposit settings', async () => {
    const { env, call } = await signedInShop();
    for (const value of ['-1', '1.5', '366', 'three', '']) {
      expect(call('settings.save', { values: { payment_policy_days: value } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    }
    expect(call('settings.save', { values: { payment_policy_days: '0' } }).ok).toBe(true);
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'payment_policy_days')?.value).toBe('0');
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'deposit_value')?.value).toBe('50');
  });

  it('saves several settings at once in the Sheet text form, and returns the settings and theme', async () => {
    const { env, call } = await signedInShop();
    const reply = call('settings.save', {
      values: { tagline: 'Small-batch bakes', paused: true, lead_time_days: 2, deposit_mode: 'flat', deposit_value: '25' },
    });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.settings).toMatchObject({ tagline: 'Small-batch bakes', paused: 'TRUE', lead_time_days: '2', deposit_value: '25.00' });
    expect(env.tabs.readRows('Settings').filter((row) => row.key === 'tagline')).toHaveLength(1);
  });

  it('refuses unknown keys, keys BakeDesk manages, and bad values, saving nothing', async () => {
    const { env, call } = await signedInShop();
    const before = JSON.stringify(env.tabs.readRows('Settings'));
    const refusal = (values: object) => {
      const reply = call('settings.save', { values });
      return reply.ok ? 'saved' : `${reply.error.code}: ${reply.error.message}`;
    };
    expect(refusal({ favorite_color: 'blue' })).toContain('no setting called favorite_color');
    expect(refusal({ order_counter: '99' })).toContain('set by BakeDesk itself');
    expect(refusal({ tagline: 'ok', accent_color: 'olive' })).toBe('BAD_REQUEST: accent_color: use a color like #4F5D2F.');
    expect(refusal({ business_name: ' ' })).toContain('business_name');
    expect(refusal({ lead_time_days: 1.5 })).toContain('whole number');
    expect(refusal({ booking_horizon_months: 0 })).toContain('between 1 and 24');
    expect(refusal({ deposit_value: 150 })).toContain('between 0 and 100');
    expect(refusal({ contact_email: 'not-an-email' })).toContain('email');
    expect(refusal({ timezone: 'Mars/Olympus' })).toContain('time zone');
    expect(refusal({ social_links_json: '[{"label":"Insta","url":"http://x.com"}]' })).toContain('https://');
    expect(refusal({ hero_text: 'x'.repeat(401) })).toContain('400 characters');
    expect(refusal({ cta_on: 'maybe' })).toContain('yes or no');
    expect(refusal({ about_image_file_id: 'x' })).toContain('set by BakeDesk itself');
    const nine = Array.from({ length: 9 }, (_, i) => ({ label: `Link ${i}`, url: 'https://example.com' }));
    expect(refusal({ social_links_json: JSON.stringify(nine) })).toContain('up to 8 links');
    expect(JSON.stringify(env.tabs.readRows('Settings'))).toBe(before);
  });

  it('with a new accent, clears the theme and storefront caches and returns the new theme', async () => {
    const { env, call } = await signedInShop();
    call('settings.get');
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    env.store.set(themeCacheKey('#B5462F', DEFAULT_TINT), 'stale');
    const reply = call('settings.save', { values: { accent_color: '#b5462f' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.theme.accent).toBe('#B5462F');
    expect(result.settings.accent_color).toBe('#B5462F');
    expect(env.store.has(themeCacheKey(DEFAULT_ACCENT, DEFAULT_TINT))).toBe(false);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('saves a tint apart from the accent and rebuilds the theme with it', async () => {
    const { env, call } = await signedInShop();
    const got = call('settings.get');
    const before = settingsDataSchema.parse(got.ok && got.data);
    expect(before.settings.tint_color).toBe(DEFAULT_TINT);
    env.store.set(themeCacheKey(DEFAULT_ACCENT, DEFAULT_TINT), JSON.stringify(before.theme));

    const reply = call('settings.save', { values: { tint_color: 'None' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.settings.tint_color).toBe('none');
    expect(result.theme.accent).toBe(before.theme.accent);
    expect(result.theme.roles.light.background).not.toBe(before.theme.roles.light.background);
    expect(env.store.has(themeCacheKey(DEFAULT_ACCENT, DEFAULT_TINT))).toBe(false);
    const refused = call('settings.save', { values: { tint_color: 'beige' } });
    expect(refused.ok ? 'saved' : refused.error.message).toBe('tint_color: use a color like #A37640, or none.');
  });

  it('saves a secondary color, rebuilds the theme with it, and clears it back to none', async () => {
    const { env, call } = await signedInShop();
    const got = call('settings.get');
    const before = settingsDataSchema.parse(got.ok && got.data);
    expect(before.settings.secondary_color).toBe('');
    expect(before.theme.roles.light.secondaryText).toBeUndefined();
    env.store.set(themeCacheKey(DEFAULT_ACCENT, DEFAULT_TINT, undefined, '#4F5D2F'), 'stale');

    const reply = call('settings.save', { values: { secondary_color: '#4f5d2f' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.settings.secondary_color).toBe('#4F5D2F');
    expect(result.theme.roles.light.secondaryText).toBe('#4F5D2F');
    expect(result.theme.roles.light.accent).toBe(before.theme.roles.light.accent);

    const cleared = call('settings.save', { values: { secondary_color: 'none' } });
    const after = settingsDataSchema.parse(cleared.ok && cleared.data);
    expect(after.settings.secondary_color).toBe('');
    expect(after.theme.roles.light.secondaryText).toBeUndefined();
    const refused = call('settings.save', { values: { secondary_color: 'green' } });
    expect(refused.ok ? 'saved' : refused.error.message).toBe('secondary_color: use a color like #4F5D2F, or leave it blank for none.');
  });

  it('saves background lightness and card contrast, rebuilds the theme, and refuses numbers out of range', async () => {
    const { call } = await signedInShop();
    const got = call('settings.get');
    const before = settingsDataSchema.parse(got.ok && got.data);
    expect([before.settings.background_light, before.settings.background_dark, before.settings.card_contrast]).toEqual(['', '', '']);

    const reply = call('settings.save', { values: { background_light: '94', background_dark: '20', card_contrast: '12' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.settings.background_light).toBe('94');
    expect(result.theme.roles.light.background).not.toBe(before.theme.roles.light.background);
    expect(result.theme.roles.dark.background).not.toBe(before.theme.roles.dark.background);

    const cleared = call('settings.save', { values: { background_light: '', background_dark: '', card_contrast: '' } });
    expect(settingsDataSchema.parse(cleared.ok && cleared.data).theme.roles).toEqual(before.theme.roles);
    const refused = call('settings.save', { values: { background_dark: '5' } });
    expect(refused.ok ? 'saved' : refused.error.message).toBe('background_dark: use a number between 10 and 25.');
    const refusedContrast = call('settings.save', { values: { card_contrast: '1.1' } });
    expect(refusedContrast.ok ? 'saved' : refusedContrast.error.message).toBe('card_contrast: use a whole number.');
  });

  it('keeps the exact accent on light-mode buttons when the baker turns it on', async () => {
    const { env, call } = await signedInShop();
    call('settings.save', { values: { accent_color: '#F4C430' } });
    env.store.set(themeCacheKey('#F4C430', DEFAULT_TINT, { light: true, dark: false }), 'stale');
    const reply = call('settings.save', { values: { exact_buttons_light: 'true' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.settings.exact_buttons_light).toBe('TRUE');
    expect(result.theme.roles.light.accent).toBe('#F4C430');
    expect(result.theme.roles.dark.accent).not.toBe('#F4C430');
    const refused = call('settings.save', { values: { exact_buttons_dark: 'maybe' } });
    expect(refused.ok ? 'saved' : refused.error.message).toBe('exact_buttons_dark: use yes or no.');
  });

  it('adds a setting row back when the baker deleted it', async () => {
    const { env, call } = await signedInShop();
    const sheet = env.sheet.get('Settings');
    if (sheet) sheet.rows = sheet.rows.filter((row) => row[0] !== 'tagline');
    call('settings.save', { values: { tagline: 'Back again' } });
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'tagline')).toMatchObject({ value: 'Back again', public: 'TRUE' });
  });
});

describe('delivery, pickup and thank-you settings (DELIVERY-01)', () => {
  const area = JSON.stringify({ areas: [[{ lat: 34, lng: -112 }, { lat: 34, lng: -111 }, { lat: 35, lng: -112 }]], holes: [] });

  it('tidies good values and refuses bad ones, saving nothing', async () => {
    const { env, call } = await signedInShop();
    const saved = (key: string) => env.tabs.readRows('Settings').find((row) => row.key === key)?.value;
    expect(call('settings.save', { values: { delivery_fee: '5', delivery_limit: '4', delivery_area_json: area, delivery_on: 'TRUE' } }).ok).toBe(true);
    expect([saved('delivery_fee'), saved('delivery_limit'), saved('delivery_on')]).toEqual(['5.00', '4', 'TRUE']);
    for (const values of [
      { delivery_fee: '-1' }, { delivery_fee: '5.555' }, { delivery_fee: '9999' }, { delivery_limit: '0' }, { delivery_area_json: 'nope' },
      { delivery_notes_json: '[{"text":""}]' }, { pickup_instructions: 'x'.repeat(501) }, { thank_you_message: 'Hi {nobody}' }, { thank_you_subject: '' },
    ]) {
      expect(call('settings.save', { values }), JSON.stringify(values)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    }
    expect(saved('delivery_fee')).toBe('5.00');
  });

  it('won’t turn delivery on without an area, or take away the area while it’s on', async () => {
    const { call } = await signedInShop();
    const noArea = { ok: false, error: { message: expect.stringContaining('Draw your delivery area') } };
    expect(call('settings.save', { values: { delivery_on: 'TRUE' } })).toMatchObject(noArea);
    expect(call('settings.save', { values: { delivery_on: 'TRUE', delivery_area_json: area } }).ok).toBe(true);
    expect(call('settings.save', { values: { delivery_area_json: '' } })).toMatchObject(noArea);
    expect(call('settings.save', { values: { delivery_area_json: '', delivery_on: 'FALSE' } }).ok).toBe(true);
  });
});
