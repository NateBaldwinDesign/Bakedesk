import { describe, expect, it } from 'vitest';
import { pairCodeDataSchema, sessionDataSchema, type ApiResponse } from '../../src/logic/contracts';
import { MAX_SESSIONS, PAIR_MAX_FAILURES, sheetSafe } from './Auth';
import { TABS } from '../../src/logic/schema';
import { handleRequest } from './Main';
import { makeTestEnv, type TestEnv } from './testEnv';

const call = (env: TestEnv, action: string, payload?: unknown, token?: string): ApiResponse =>
  handleRequest(JSON.stringify({ action, payload, token }), env);

const dataOf = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(`${reply.error.code}: ${reply.error.message}`);
  return reply.data;
};

const ID_TOKEN = 'header.payload.signature-from-google';
const signIn = (env: TestEnv, deviceLabel = 'Browser') =>
  sessionDataSchema.parse(dataOf(call(env, 'auth.login', { idToken: ID_TOKEN, deviceLabel })));
const later = (env: TestEnv, days: number) => {
  env.clock.now = new Date(env.clock.now.getTime() + days * 24 * 60 * 60 * 1000);
  env.tokenInfo = { ...env.tokenInfo, exp: String(env.clock.now.getTime() / 1000 + 3600) };
};

describe('auth.login', () => {
  it('trades a Google sign-in for a 30-day session and stores only a hash', () => {
    const env = makeTestEnv();
    const session = signIn(env, 'Home Screen app');
    expect(session.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(session.expiresAt).toBe('2026-12-30T12:00:00.000Z');
    expect(env.rows).toEqual([
      {
        tokenHash: env.sha256Hex(session.token),
        deviceLabel: 'Home Screen app',
        createdAt: '2026-11-30T12:00:00.000Z',
        lastUsedAt: '2026-11-30T12:00:00.000Z',
        expiresAt: '2026-12-30T12:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(env.rows)).not.toContain(session.token);
  });

  it('explains how to grant permission when the script cannot ask Google', () => {
    const env = makeTestEnv();
    env.fetchTokenInfo = () => {
      throw new Error('You do not have permission to call UrlFetchApp.fetch');
    };
    const reply = call(env, 'auth.login', { idToken: ID_TOKEN });
    expect(reply).toMatchObject({ ok: false, error: { code: 'SERVER', message: expect.stringContaining('choose authorize') } });
    expect(env.rows).toEqual([]);
  });

  it.each([
    ['Google rejects the token', { tokenInfo: null }, 'UNAUTHORIZED'],
    ['the token is for another app', { aud: 'someone-else.apps.googleusercontent.com' }, 'UNAUTHORIZED'],
    ['the token is not from Google', { iss: 'https://evil.example' }, 'UNAUTHORIZED'],
    ['the token has expired', { exp: String(Date.parse('2026-11-30T11:59:59Z') / 1000) }, 'UNAUTHORIZED'],
    ['the email is not verified', { email_verified: 'false' }, 'UNAUTHORIZED'],
    ['another Google account signs in', { email: 'stranger@example.com' }, 'FORBIDDEN'],
  ])('refuses when %s, without a session', (_name, change, code) => {
    const env = makeTestEnv();
    env.tokenInfo = 'tokenInfo' in change ? null : { ...env.tokenInfo, ...change };
    const reply = call(env, 'auth.login', { idToken: ID_TOKEN });
    expect(reply).toMatchObject({ ok: false, error: { code } });
    expect(env.rows).toEqual([]);
  });

  it('matches the owner email without caring about capital letters', () => {
    const env = makeTestEnv();
    env.tokenInfo = { ...env.tokenInfo, email: 'Baker@Example.com', email_verified: true };
    expect(call(env, 'auth.login', { idToken: ID_TOKEN })).toMatchObject({ ok: true });
  });

  it('never tells a stranger who the owner is', () => {
    const env = makeTestEnv();
    env.tokenInfo = { ...env.tokenInfo, email: 'stranger@example.com' };
    expect(JSON.stringify(call(env, 'auth.login', { idToken: ID_TOKEN }))).not.toContain(env.ownerEmail());
  });

  it('explains a script built without the client ID', () => {
    const env = makeTestEnv({ googleClientId: () => '' });
    const reply = call(env, 'auth.login', { idToken: ID_TOKEN });
    expect(reply).toMatchObject({ ok: false, error: { code: 'SERVER', message: expect.stringMatching(/client ID/) } });
  });

  it.each([
    ['no token', {}],
    ['a device name that could be a formula', { idToken: ID_TOKEN, deviceLabel: '=HYPERLINK("x")' }],
  ])('rejects %s', (_name, payload) => {
    expect(call(makeTestEnv(), 'auth.login', payload)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it(`keeps at most ${MAX_SESSIONS} sessions, dropping the least recently used`, () => {
    expect(MAX_SESSIONS).toBe(6);
    const env = makeTestEnv();
    const first = signIn(env, 'Device 1');
    for (let n = 2; n <= MAX_SESSIONS + 1; n++) {
      later(env, 1);
      signIn(env, `Device ${n}`);
    }
    expect(env.rows).toHaveLength(MAX_SESSIONS);
    expect(env.rows.map((row) => row.deviceLabel)).not.toContain('Device 1');
    expect(call(env, 'auth.session', undefined, first.token)).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });
});

describe('extra sign-in accounts (admin_emails)', () => {
  const withAdminEmails = (value: string) => {
    const env = makeTestEnv();
    env.tabs.create('Settings', TABS.Settings);
    env.tabs.appendRows('Settings', [{ key: 'admin_emails', value, public: 'FALSE' }]);
    return env;
  };
  const tryEmail = (env: TestEnv, email: string) => {
    env.tokenInfo = { ...env.tokenInfo, email };
    return call(env, 'auth.login', { idToken: ID_TOKEN });
  };

  it('lets in an account listed in the admin_emails setting', () => {
    const env = withAdminEmails('helper@example.com');
    expect(tryEmail(env, 'helper@example.com')).toMatchObject({ ok: true });
    expect(env.rows).toHaveLength(1);
  });

  it('ignores capital letters, spaces and separators in the list', () => {
    const env = withAdminEmails(' First@Example.com ;  HELPER@example.com\n');
    expect(tryEmail(env, 'helper@EXAMPLE.com')).toMatchObject({ ok: true });
    expect(tryEmail(env, 'first@example.com')).toMatchObject({ ok: true });
  });

  it('still lets in the owner', () => {
    expect(tryEmail(withAdminEmails('helper@example.com'), 'baker@example.com')).toMatchObject({ ok: true });
  });

  it.each([
    ['an account not on the list', 'helper@example.com', 'stranger@example.com'],
    ['a blank list', '', 'helper@example.com'],
    ['only part of a listed address', 'helper@example.com', 'per@example.com'],
  ])('refuses %s', (_name, list, email) => {
    const env = withAdminEmails(list);
    expect(tryEmail(env, email)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(env.rows).toEqual([]);
  });

  it('works before setup has made the Settings tab (owner only)', () => {
    const env = makeTestEnv();
    expect(tryEmail(env, 'helper@example.com')).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(tryEmail(env, 'baker@example.com')).toMatchObject({ ok: true });
  });
});

describe('admin actions', () => {
  it.each([
    ['no token', undefined],
    ['an unknown token', 'x'.repeat(43)],
  ])('need a session: %s', (_name, token) => {
    const env = makeTestEnv();
    signIn(env);
    expect(call(env, 'auth.pairCreate', undefined, token)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('accept a live session and slide its expiry forward', () => {
    const env = makeTestEnv();
    const { token } = signIn(env);
    later(env, 20);
    expect(dataOf(call(env, 'auth.session', undefined, token))).toEqual({ expiresAt: '2027-01-19T12:00:00.000Z' });
  });

  it('save the sliding expiry at most once an hour', () => {
    const env = makeTestEnv();
    const { token } = signIn(env);
    const writes = env.writes;
    call(env, 'auth.session', undefined, token);
    call(env, 'auth.session', undefined, token);
    expect(env.writes).toBe(writes);
  });

  it('refuse a session that has run out', () => {
    const env = makeTestEnv();
    const { token } = signIn(env);
    later(env, 31);
    expect(call(env, 'auth.session', undefined, token)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });
});

describe('auth.logout', () => {
  it('ends only this device’s session', () => {
    const env = makeTestEnv();
    const phone = signIn(env, 'Phone');
    const laptop = signIn(env, 'Laptop');
    expect(dataOf(call(env, 'auth.logout', undefined, phone.token))).toEqual({});
    expect(call(env, 'auth.session', undefined, phone.token)).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(call(env, 'auth.session', undefined, laptop.token)).toMatchObject({ ok: true });
  });
});

describe('pairing', () => {
  const makeCode = (env: TestEnv, token: string) => pairCodeDataSchema.parse(dataOf(call(env, 'auth.pairCreate', undefined, token)));

  it('signs in a second device once with a 5-minute code', () => {
    const env = makeTestEnv();
    const { token } = signIn(env);
    const pair = makeCode(env, token);
    expect(pair.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(pair.expiresAt).toBe('2026-11-30T12:05:00.000Z');

    const typed = `${pair.code.slice(0, 4).toLowerCase()} - ${pair.code.slice(4)}`;
    const paired = sessionDataSchema.parse(dataOf(call(env, 'auth.pairRedeem', { code: typed, deviceLabel: 'Home Screen app' })));
    expect(call(env, 'auth.session', undefined, paired.token)).toMatchObject({ ok: true });
    expect(call(env, 'auth.pairRedeem', { code: pair.code })).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('refuses codes when none was made', () => {
    expect(call(makeTestEnv(), 'auth.pairRedeem', { code: 'ABCDEFGH' })).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });

  it('rejects a code of the wrong length', () => {
    expect(call(makeTestEnv(), 'auth.pairRedeem', { code: 'ABC' })).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it(`throws the code away after ${PAIR_MAX_FAILURES} wrong guesses`, () => {
    const env = makeTestEnv();
    const pair = makeCode(env, signIn(env).token);
    for (let i = 0; i < PAIR_MAX_FAILURES; i++) call(env, 'auth.pairRedeem', { code: 'WRONGCDE' });
    expect(call(env, 'auth.pairRedeem', { code: pair.code })).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });

  it('a new code clears earlier wrong guesses', () => {
    const env = makeTestEnv();
    const { token } = signIn(env);
    makeCode(env, token);
    for (let i = 0; i < PAIR_MAX_FAILURES; i++) call(env, 'auth.pairRedeem', { code: 'WRONGCDE' });
    const fresh = makeCode(env, token);
    expect(call(env, 'auth.pairRedeem', { code: fresh.code })).toMatchObject({ ok: true });
  });
});

describe('sheetSafe', () => {
  it.each(['=1+1', '+1', '-1', '@x'])('adds an apostrophe to %s', (value) => expect(sheetSafe(value)).toBe(`'${value}`));
  it('leaves other text alone', () => expect(sheetSafe('Home Screen app')).toBe('Home Screen app'));
});
