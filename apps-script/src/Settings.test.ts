import { describe, expect, it } from 'vitest';
import { sessionDataSchema, settingsDataSchema, type ApiResponse } from '../../src/logic/contracts';
import { DEFAULT_ACCENT } from '../../src/logic/theme';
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
    expect(result.settings).toMatchObject({ business_name: 'Crumb & Co', lead_time_days: '3', accent_color: '#b5462f' });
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
    const nine = Array.from({ length: 9 }, (_, i) => ({ label: `Link ${i}`, url: 'https://example.com' }));
    expect(refusal({ social_links_json: JSON.stringify(nine) })).toContain('up to 8 links');
    expect(JSON.stringify(env.tabs.readRows('Settings'))).toBe(before);
  });

  it('with a new accent, clears the theme and storefront caches and returns the new theme', async () => {
    const { env, call } = await signedInShop();
    call('settings.get');
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    env.store.set(themeCacheKey('#B5462F'), 'stale');
    const reply = call('settings.save', { values: { accent_color: '#b5462f' } });
    const result = settingsDataSchema.parse(reply.ok && reply.data);
    expect(result.theme.accent).toBe('#B5462F');
    expect(result.settings.accent_color).toBe('#B5462F');
    expect(env.store.has(themeCacheKey(DEFAULT_ACCENT))).toBe(false);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });

  it('adds a setting row back when the baker deleted it', async () => {
    const { env, call } = await signedInShop();
    const sheet = env.sheet.get('Settings');
    if (sheet) sheet.rows = sheet.rows.filter((row) => row[0] !== 'tagline');
    call('settings.save', { values: { tagline: 'Back again' } });
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'tagline')).toMatchObject({ value: 'Back again', public: 'TRUE' });
  });
});
