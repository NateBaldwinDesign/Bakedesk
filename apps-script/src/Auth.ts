/**
 * Owner sign-in, sessions and device pairing (plan Sections 5.2 and 5.3), with no Google services.
 * The shop keeps only a SHA-256 hash of each session token, so a copy of the Sheet cannot sign anyone in.
 */
import { z } from 'zod';
import {
  PAIR_CODE_ALPHABET,
  PAIR_CODE_LENGTH,
  authLoginPayloadSchema,
  authPairRedeemPayloadSchema,
  type PairCodeData,
  type SessionData,
} from '../../src/logic/contracts';
import { ShopError, type ShopEnv } from './Env';

const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_DAYS = 30;
export const MAX_SESSIONS = 6;
/** Sliding expiry is saved at most this often, so most admin requests only read the Sessions tab. */
const TOUCH_EVERY_MS = 60 * 60 * 1000;
export const PAIR_CODE_SECONDS = 5 * 60;
/** Wrong pairing codes allowed before the current code is thrown away. */
export const PAIR_MAX_FAILURES = 10;

const PAIR_KEY = 'pair:code';
const PAIR_FAILURES_KEY = 'pair:failures';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** One row of the Sessions tab (plan Section 4). Times are ISO strings. */
export interface SessionRecord {
  tokenHash: string;
  deviceLabel: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

/** The parts of Google's token-info answer the shop checks. */
const tokenInfoSchema = z.object({
  aud: z.string(),
  iss: z.string(),
  exp: z.coerce.number(),
  email: z.string(),
  email_verified: z.union([z.literal('true'), z.literal(true)]).optional(),
});

/** Cell values starting with these become formulas in Sheets, so they get an apostrophe (plan Section 0, rule 9). */
export const sheetSafe = (value: string) => (/^[=+\-@]/.test(value) ? `'${value}` : value);

function base64Url(bytes: number[]): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const count = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let j = 0; j < count; j++) out += chars[(n >> (18 - 6 * j)) & 63];
  }
  return out;
}

const iso = (ms: number) => new Date(ms).toISOString();
const isLive = (record: SessionRecord, nowMs: number) => Date.parse(record.expiresAt) > nowMs;

function parse<T>(schema: z.ZodType<T>, payload: unknown, message: string): T {
  const result = schema.safeParse(payload ?? {});
  if (!result.success) throw new ShopError('BAD_REQUEST', message);
  return result.data;
}

/** Makes a new session, keeping only the newest live sessions (plan Section 5.2, step 4). */
function startSession(env: ShopEnv, deviceLabel: string): SessionData {
  const token = base64Url(env.randomBytes(32));
  const nowMs = env.now().getTime();
  const record: SessionRecord = {
    tokenHash: env.sha256Hex(token),
    deviceLabel: sheetSafe(deviceLabel),
    createdAt: iso(nowMs),
    lastUsedAt: iso(nowMs),
    expiresAt: iso(nowMs + SESSION_DAYS * DAY_MS),
  };
  env.withLock(() => {
    const kept = env.sessions
      .read()
      .filter((row) => isLive(row, nowMs))
      .sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt))
      .slice(0, MAX_SESSIONS - 1);
    env.sessions.write([...kept, record]);
  });
  return { token, expiresAt: record.expiresAt };
}

/**
 * Checks an admin request's session token and slides its expiry forward.
 * Throws UNAUTHORIZED for a missing, unknown or expired token.
 */
export function requireSession(token: string | undefined, env: ShopEnv): SessionRecord {
  const signIn = new ShopError('UNAUTHORIZED', 'Please sign in again.');
  if (!token) throw signIn;
  const hash = env.sha256Hex(token);
  const nowMs = env.now().getTime();
  const found = env.sessions.read().find((row) => row.tokenHash === hash);
  if (!found || !isLive(found, nowMs)) throw signIn;
  if (nowMs - Date.parse(found.lastUsedAt) < TOUCH_EVERY_MS) return found;

  const touched = { ...found, lastUsedAt: iso(nowMs), expiresAt: iso(nowMs + SESSION_DAYS * DAY_MS) };
  env.withLock(() => {
    env.sessions.write(env.sessions.read().map((row) => (row.tokenHash === hash ? touched : row)));
  });
  return touched;
}

/** Asking Google throws (rather than returning null) when the owner hasn't approved the script's permissions. */
function askGoogle(env: ShopEnv, idToken: string): unknown {
  try {
    return env.fetchTokenInfo(idToken);
  } catch {
    throw new ShopError(
      'SERVER',
      'The shop script doesn’t have permission to check sign-ins with Google yet. In Apps Script, choose authorize, click Run and approve, then try again.',
    );
  }
}

/**
 * The Google accounts allowed to sign in: the one the shop script runs as, plus any listed in the private
 * `admin_emails` setting (D-124). Reads the Settings tab directly, so sign-in works before `setup` has made it.
 */
function allowedEmails(env: ShopEnv): Set<string> {
  const listed = env.tabs.readRows('Settings').find((row) => (row.key ?? '').trim() === 'admin_emails')?.value ?? '';
  const extra = listed.split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter(Boolean);
  return new Set([env.ownerEmail().toLowerCase(), ...extra]);
}

/** `auth.login`: trade a Google ID token for a shop session (plan Section 5.2, step 3). */
export function login(payload: unknown, env: ShopEnv): SessionData {
  const { idToken, deviceLabel } = parse(authLoginPayloadSchema, payload, 'The sign-in request was not valid.');
  const clientId = env.googleClientId();
  if (!clientId) {
    throw new ShopError(
      'SERVER',
      'This shop script was built without the Google client ID. Add it, rebuild the script and paste it again (see the setup guide).',
    );
  }
  const info = tokenInfoSchema.safeParse(askGoogle(env, idToken));
  const notConfirmed = new ShopError('UNAUTHORIZED', 'Google could not confirm that sign-in. Try again.');
  if (!info.success) throw notConfirmed;
  const claims = info.data;
  if (claims.aud !== clientId || !GOOGLE_ISSUERS.includes(claims.iss)) throw notConfirmed;
  if (claims.exp * 1000 <= env.now().getTime()) throw notConfirmed;
  if (!claims.email_verified) throw new ShopError('FORBIDDEN', 'Verify this Google account’s email address, then try again.');
  if (!allowedEmails(env).has(claims.email.toLowerCase())) {
    throw new ShopError(
      'FORBIDDEN',
      'This Google account can’t sign in to this shop. Use the shop’s Google account, or ask the owner to add yours to admin_emails in the Settings tab.',
    );
  }
  return startSession(env, deviceLabel);
}

/** `auth.logout`: end this device's session (plan Section 5.2, step 6). */
export function logout(session: SessionRecord, env: ShopEnv): Record<string, never> {
  env.withLock(() => {
    env.sessions.write(env.sessions.read().filter((row) => row.tokenHash !== session.tokenHash));
  });
  return {};
}

/** `auth.pairCreate`: a one-time code that signs in another device (plan Section 5.3). Replaces any earlier code. */
export function createPairCode(env: ShopEnv): PairCodeData {
  const bytes = env.randomBytes(PAIR_CODE_LENGTH);
  const code = bytes.map((byte) => PAIR_CODE_ALPHABET[byte % PAIR_CODE_ALPHABET.length]).join('');
  env.cache.put(PAIR_KEY, code, PAIR_CODE_SECONDS);
  env.cache.remove(PAIR_FAILURES_KEY);
  return { code, expiresAt: iso(env.now().getTime() + PAIR_CODE_SECONDS * 1000) };
}

/** `auth.pairRedeem`: trade a pairing code for a session. Each code works once. */
export function redeemPairCode(payload: unknown, env: ShopEnv): SessionData {
  const { code, deviceLabel } = parse(authPairRedeemPayloadSchema, payload, 'Enter the 8-character pairing code.');
  // Under the lock, so two devices can never use the same code and every wrong try is counted.
  env.withLock(() => {
    const failures = Number(env.cache.get(PAIR_FAILURES_KEY) ?? '0');
    if (failures >= PAIR_MAX_FAILURES) {
      throw new ShopError('RATE_LIMITED', 'Too many wrong codes. Make a new code on your signed-in device.');
    }
    const expected = env.cache.get(PAIR_KEY);
    if (!expected || expected !== code) {
      if (failures + 1 >= PAIR_MAX_FAILURES) env.cache.remove(PAIR_KEY);
      env.cache.put(PAIR_FAILURES_KEY, String(failures + 1), PAIR_CODE_SECONDS);
      throw new ShopError('UNAUTHORIZED', 'That code didn’t work. Check it, or make a new one on your signed-in device.');
    }
    env.cache.remove(PAIR_KEY);
  });
  return startSession(env, deviceLabel);
}
