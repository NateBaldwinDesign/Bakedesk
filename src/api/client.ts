/**
 * Talks to one shop's Apps Script web app using the envelope in plan Section 6.
 * Requests are `text/plain` JSON so the browser sends them without a CORS preflight.
 */
import type { ZodType } from 'zod';
import { apiResponseSchema, pingDataSchema, type ErrorCode, type PingData } from '../logic/contracts';
import { shopUrl } from './shop';
import { publishedMenuUrl, readPublishedMenu } from '../logic/publishedMenu';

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
  const { schema, payload, token, signal, seenAt, background = false, fetchImpl = fetch } = options;
  let response: Response;
  try {
    response = await fetchImpl(shopUrl(shopId), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, payload, seenAt }),
      redirect: 'follow',
      credentials: 'omit',
      signal,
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

/** The message to show for any thrown value. */
export function friendlyError(error: unknown): string {
  return error instanceof ApiError ? error.friendly : FRIENDLY.SERVER;
}
