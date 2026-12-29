/**
 * Talks to one shop's Apps Script web app using the envelope in plan Section 6.
 * Requests are `text/plain` JSON so the browser sends them without a CORS preflight.
 */
import { z, type ZodType } from 'zod';
import { apiResponseSchema, firebaseUidSchema, pingDataSchema, type ErrorCode, type PingData } from '../logic/contracts';
import { shopUrl } from './shop';
import { firestoreDatabase, isFirebaseApiKey, publishedMenuUrl, readPublishedMenu } from '../logic/publishedMenu';
import { invoiceCopyUrl } from '../logic/invoiceCopy';

export type ClientErrorCode = ErrorCode | 'NETWORK' | 'BAD_RESPONSE';

const FRIENDLY: Record<ClientErrorCode, string> = {
  BAD_REQUEST: 'Something in that request was not valid. Check it and try again.',
  UNAUTHORIZED: 'Please sign in again.',
  FORBIDDEN: 'This account cannot do that.',
  NOT_FOUND: 'That item could not be found. It may have been removed.',
  CONFLICT: 'Something changed while you were working. Refresh and try again.',
  UNAVAILABLE_DATE: 'That date is no longer available.',
  RATE_LIMITED: 'Too many tries. Wait a minute and try again.',
  SERVER: 'The shop had a problem. Try again in a moment.',
  NETWORK: 'Could not reach the shop. Check your connection and try again.',
  BAD_RESPONSE: 'The shop sent an answer this app does not understand. Make sure the shop link is right.',
};

export class ApiError extends Error {
  readonly code: ClientErrorCode;
  /** The plain-English message to show the baker or customer. */
  readonly friendly: string;

  constructor(code: ClientErrorCode, detail?: string) {
    super(detail || FRIENDLY[code]);
    this.name = 'ApiError';
    this.code = code;
    this.friendly = FRIENDLY[code];
  }
}

export interface ShopResult<T> {
  data: T;
  /** The shop script's version. */
  version: string;
  serverTime: string;
}

export interface CallOptions<T> {
  schema: ZodType<T>;
  payload?: unknown;
  token?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** Server time when the app last read the item; the script refuses the change if it changed since (D-134). */
  seenAt?: string;
  /** Sent by the save list (D-134): the list itself refreshes the screens once it has sent everything. */
  background?: boolean;
  /** Lets the browser finish sending the request after the page closes; for short public actions only (D-188). */
  keepalive?: boolean;
}

/** A successful signed-in call. The admin's `LiveUpdates` decides whether it was a save (D-114). */
export interface ShopAnswer {
  shopId: string;
  action: string;
  background: boolean;
}

let clockOffset = 0;

/** How far the shop's clock is ahead of this device's, in milliseconds, from the last answer. */
export const serverClockOffset = () => clockOffset;

type AnswerListener = (answer: ShopAnswer) => void;
const answerListeners = new Set<AnswerListener>();

/** Hears every successful signed-in call, before the caller gets its answer. Returns the stop function. */
export function onShopAnswer(listener: AnswerListener): () => void {
  answerListeners.add(listener);
  return () => void answerListeners.delete(listener);
}

export async function callShop<T>(shopId: string, action: string, options: CallOptions<T>): Promise<ShopResult<T>> {
  const { schema, payload, token, signal, seenAt, background = false, keepalive = false, fetchImpl = fetch } = options;
  let response: Response;
  try {
    response = await fetchImpl(shopUrl(shopId), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, payload, seenAt }),
      redirect: 'follow',
      credentials: 'omit',
      signal,
      ...(keepalive ? { keepalive } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('NETWORK');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(response.ok ? 'BAD_RESPONSE' : 'SERVER');
  }

  const envelope = apiResponseSchema.safeParse(body);
  if (!envelope.success) throw new ApiError('BAD_RESPONSE');
  if (!envelope.data.ok) throw new ApiError(envelope.data.error.code, envelope.data.error.message);

  const data = schema.safeParse(envelope.data.data);
  if (!data.success) throw new ApiError('BAD_RESPONSE');
  const serverMs = Date.parse(envelope.data.serverTime);
  if (!Number.isNaN(serverMs)) clockOffset = serverMs - Date.now();
  if (token) for (const listener of [...answerListeners]) listener({ shopId, action, background });
  return { data: data.data, version: envelope.data.version, serverTime: envelope.data.serverTime };
}

export const ping = (shopId: string, options: Omit<CallOptions<PingData>, 'schema'> = {}) =>
  callShop(shopId, 'ping', { ...options, schema: pingDataSchema });

/**
 * The menu copy the shop script published to the baker's Firestore (STORE-FAST-01): one public read,
 * no sign-in. Returns null on any problem, because the live shop answer follows anyway.
 */
export async function fetchPublishedMenu<T>(
  projectId: string,
  schema: ZodType<T>,
  { signal, fetchImpl = fetch }: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<{ publishedAt: number; data: T } | null> {
  try {
    const response = await fetchImpl(publishedMenuUrl(projectId), { credentials: 'omit', signal });
    if (!response.ok) return null;
    const menu = readPublishedMenu(await response.json());
    if (!menu) return null;
    const data = schema.safeParse(JSON.parse(menu.dataJson));
    return data.success ? { publishedAt: menu.publishedAt, data: data.data } : null;
  } catch {
    return null;
  }
}

/**
 * The order page copy the shop script saved for one link (FB-07): one public read, no sign-in. Returns null on any
 * problem, including no copy yet, because the shop script's answer follows anyway.
 */
export async function fetchInvoiceCopy<T>(
  projectId: string,
  token: string,
  schema: ZodType<T>,
  { signal, fetchImpl = fetch }: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<T | null> {
  try {
    const response = await fetchImpl(invoiceCopyUrl(projectId, token), { credentials: 'omit', signal });
    if (!response.ok) return null;
    const copy = readPublishedMenu(await response.json());
    if (!copy) return null;
    const data = schema.safeParse(JSON.parse(copy.dataJson));
    return data.success ? data.data : null;
  } catch {
    return null;
  }
}

const firebaseSignUpSchema = z.object({ localId: firebaseUidSchema, refreshToken: z.string().min(1).max(4096) });

/** This device's own Firebase sign-in: its ID, and the key that renews its short-lived pass. */
export interface FirebaseDevice {
  uid: string;
  refreshToken: string;
}

/**
 * Makes an anonymous Firebase sign-in for this admin device (FB-04, D-168). It can read nothing until the
 * shop script lists its ID, which needs an owner session.
 */
export async function firebaseSignUp(
  apiKey: string,
  { signal, fetchImpl = fetch }: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<FirebaseDevice> {
  if (!isFirebaseApiKey(apiKey)) throw new ApiError('BAD_RESPONSE', 'The Firebase web key is not valid.');
  let response: Response;
  try {
    response = await fetchImpl(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
      credentials: 'omit',
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('NETWORK');
  }
  const parsed = firebaseSignUpSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) throw new ApiError('BAD_RESPONSE');
  return { uid: parsed.data.localId, refreshToken: parsed.data.refreshToken };
}

const firebaseRenewSchema = z.object({
  id_token: z.string().min(1).max(8192),
  refresh_token: z.string().min(1).max(4096),
  expires_in: z.string().regex(/^\d{1,6}$/),
  user_id: firebaseUidSchema,
});

/** A short-lived Firebase pass for reading the shop's data (FB-05, D-169). */
export interface FirebasePass {
  uid: string;
  idToken: string;
  /** Firebase may hand back a new renewal key. */
  refreshToken: string;
  expiresInSeconds: number;
}

/** `FORBIDDEN` when Firebase refuses the renewal key (the device sign-in was removed); the app then makes a new one. */
export async function firebaseRenew(
  apiKey: string,
  refreshToken: string,
  { signal, fetchImpl = fetch }: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<FirebasePass> {
  if (!isFirebaseApiKey(apiKey)) throw new ApiError('BAD_RESPONSE', 'The Firebase web key is not valid.');
  let response: Response;
  try {
    response = await fetchImpl(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }).toString(),
      credentials: 'omit',
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('NETWORK');
  }
  if (response.status >= 400 && response.status < 500) throw new ApiError('FORBIDDEN');
  const parsed = firebaseRenewSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) throw new ApiError('BAD_RESPONSE');
  return {
    uid: parsed.data.user_id,
    idToken: parsed.data.id_token,
    refreshToken: parsed.data.refresh_token,
    expiresInSeconds: Number(parsed.data.expires_in),
  };
}

/** One Firestore document as REST returns it; `fields` still in Firestore's own format. */
export interface FirestoreDoc {
  fields: unknown;
  updateTime: string;
}

const batchGetSchema = z.array(
  z.object({
    found: z.object({ name: z.string(), fields: z.unknown().optional(), updateTime: z.string() }).optional(),
    missing: z.string().optional(),
  }),
);

/**
 * Reads documents (paths below the database root) from the shop's own Firestore with this device's pass (FB-05).
 * Answers in the order asked, with null for a missing document. `FORBIDDEN` when the rules refuse this device.
 */
export async function firestoreGet(
  projectId: string,
  idToken: string,
  paths: readonly string[],
  { signal, fetchImpl = fetch }: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<(FirestoreDoc | null)[]> {
  if (paths.length === 0) return [];
  const database = firestoreDatabase(projectId);
  const prefix = `${database}/documents/`;
  let response: Response;
  try {
    response = await fetchImpl(`https://firestore.googleapis.com/v1/${database}/documents:batchGet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ documents: paths.map((path) => prefix + path) }),
      credentials: 'omit',
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('NETWORK');
  }
  if (response.status === 401 || response.status === 403) throw new ApiError('FORBIDDEN');
  if (response.status === 429) throw new ApiError('RATE_LIMITED');
  if (!response.ok) throw new ApiError('SERVER');
  const parsed = batchGetSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ApiError('BAD_RESPONSE');
  const found = new Map<string, FirestoreDoc>();
  for (const item of parsed.data) {
    if (item.found) found.set(item.found.name, { fields: item.found.fields ?? {}, updateTime: item.found.updateTime });
  }
  return paths.map((path) => found.get(prefix + path) ?? null);
}

const runQuerySchema = z.array(
  z.object({ document: z.object({ name: z.string(), fields: z.unknown().optional(), updateTime: z.string() }).optional() }),
);

/** A record found by `firestoreChangedSince`: its ID within the collection, plus the document. */
export interface FirestoreFound extends FirestoreDoc {
  id: string;
  changedAt: string;
}

const timestampOf = (fields: unknown): string => {
  const value = typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>).changedAt : undefined;
  const stamp = typeof value === 'object' && value !== null ? (value as Record<string, unknown>).timestampValue : undefined;
  return typeof stamp === 'string' ? stamp : '';
};

/**
 * Finds the records in one collection below `parent` whose Firestore-stamped `changedAt` is later than `since`
 * (FB-08 step 3, D-218): a read-only `documents:runQuery` with this device's pass. Pages through the answers
 * oldest first, so a device only downloads what changed since it last looked.
 */
export async function firestoreChangedSince(
  projectId: string,
  idToken: string,
  parent: string,
  collection: string,
  since: string,
  { signal, fetchImpl = fetch, pageSize = 300 }: { signal?: AbortSignal; fetchImpl?: typeof fetch; pageSize?: number } = {},
): Promise<FirestoreFound[]> {
  if (!/^[a-z]+$/i.test(collection) || !/^[A-Za-z0-9_/-]+$/.test(parent)) throw new ApiError('BAD_REQUEST');
  const database = firestoreDatabase(projectId);
  const parentName = `${database}/documents/${parent}`;
  const prefix = `${parentName}/${collection}/`;
  const found: FirestoreFound[] = [];
  let after: { at: string; name: string } | null = null;
  for (;;) {
    const structuredQuery = {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: 'changedAt' }, op: 'GREATER_THAN', value: { timestampValue: since } } },
      orderBy: [
        { field: { fieldPath: 'changedAt' }, direction: 'ASCENDING' },
        { field: { fieldPath: '__name__' }, direction: 'ASCENDING' },
      ],
      limit: pageSize,
      ...(after ? { startAt: { values: [{ timestampValue: after.at }, { referenceValue: after.name }], before: false } } : {}),
    };
    let response: Response;
    try {
      response = await fetchImpl(`https://firestore.googleapis.com/v1/${parentName}:runQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ structuredQuery }),
        credentials: 'omit',
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError('NETWORK');
    }
    if (response.status === 401 || response.status === 403) throw new ApiError('FORBIDDEN');
    if (response.status === 429) throw new ApiError('RATE_LIMITED');
    if (!response.ok) throw new ApiError('SERVER');
    const parsed = runQuerySchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError('BAD_RESPONSE');
    const page = parsed.data.flatMap((item) => (item.document && item.document.name.startsWith(prefix) ? [item.document] : []));
    for (const doc of page) {
      found.push({ id: doc.name.slice(prefix.length), fields: doc.fields ?? {}, updateTime: doc.updateTime, changedAt: timestampOf(doc.fields) });
    }
    const last = page.at(-1);
    if (page.length < pageSize || !last) return found;
    after = { at: timestampOf(last.fields), name: last.name };
  }
}

/** The message to show for any thrown value. */
export function friendlyError(error: unknown): string {
  return error instanceof ApiError ? error.friendly : FRIENDLY.SERVER;
}

/** How long to wait between tries while a just-updated site finishes reaching every server (LOAD-02, D-258). */
export const APP_FILE_WAITS_MS: readonly number[] = [1000, 2000, 4000, 8000];

/**
 * Fetches one of the site's own files again past the browser's saved copy, and drops any copy the service worker kept,
 * so the next load gets the real file (FIX-LOAD-01, D-248). Right after a site update the new file can take a few
 * seconds to reach every server, so it tries again after each wait until the real file arrives (LOAD-02). Never fails:
 * says whether the file came, and the reload that follows tries anyway.
 */
export async function refreshAppFile(
  url: string,
  {
    fetchImpl = fetch,
    cacheStorage = globalThis.caches,
    waits = APP_FILE_WAITS_MS,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { fetchImpl?: typeof fetch; cacheStorage?: CacheStorage; waits?: readonly number[]; sleep?: (ms: number) => Promise<void> } = {},
): Promise<boolean> {
  try {
    if (cacheStorage) {
      const names = await cacheStorage.keys();
      await Promise.all(names.map(async (name) => (await cacheStorage.open(name)).delete(url)));
    }
  } catch {
    // Saved copies are only a speed-up; the fetch below still replaces the browser's own copy.
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetchImpl(url, { cache: 'reload', credentials: 'same-origin' });
      // A page in place of the file means it hasn't arrived yet.
      if (response.ok && !(response.headers.get('content-type') ?? '').includes('text/html')) return true;
    } catch {
      // Offline or blocked: try again after the wait.
    }
    const wait = waits[attempt];
    if (wait === undefined) return false;
    await sleep(wait);
  }
}
