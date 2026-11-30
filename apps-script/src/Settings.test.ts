import { describe, expect, it } from 'vitest';
import { sessionDataSchema, settingsDataSchema, type ApiResponse } from '../../src/logic/contracts';
import { DEFAULT_ACCENT } from '../../src/logic/theme';
import { handleRequest } from './Main';
import { runSetup } from './Setup';
import { updateRow } from './Table';
import { makeTestEnv, type TestEnv } from './testEnv';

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
