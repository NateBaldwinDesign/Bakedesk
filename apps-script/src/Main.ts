/**
 * The shop script's request handling, with no Google services (those live in Google.ts).
 * Every reply is an API envelope (plan Section 6), because Apps Script cannot set HTTP status codes.
 */
import { apiRequestSchema, type ApiResponse, type ErrorCode, type PingData } from '../../src/logic/contracts';

/** Bump with every script change; the app compares it with MIN_SCRIPT_VERSION. */
export const SCRIPT_VERSION = '0.1.0';

/** What the handlers need from Google, so tests can pass in-memory versions. */
export interface ShopEnv {
  shopName(): string;
  setupComplete(): boolean;
  now(): Date;
}

export class ShopError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

type Handler = (payload: unknown, env: ShopEnv) => unknown;

/** Actions anyone may call without signing in (plan Section 6). */
const PUBLIC_ACTIONS: Record<string, Handler> = {
  ping: (_payload, env): PingData => ({
    scriptVersion: SCRIPT_VERSION,
    shopName: env.shopName(),
    setupComplete: env.setupComplete(),
  }),
};

const fail = (code: ErrorCode, message: string): ApiResponse => ({
  ok: false,
  error: { code, message },
  version: SCRIPT_VERSION,
});

/** A GET may only run `ping`, as a health check from a browser address bar. */
export function handleGet(action: string | undefined, env: ShopEnv): ApiResponse {
  if (action !== 'ping') return fail('BAD_REQUEST', 'Only ping works from a web address. The app sends everything else.');
  return handleRequest(JSON.stringify({ action }), env);
}

/** Runs one request body and always returns an envelope, never throws. */
export function handleRequest(body: string, env: ShopEnv): ApiResponse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return fail('BAD_REQUEST', 'The request was not valid JSON.');
  }
  const request = apiRequestSchema.safeParse(parsed);
  if (!request.success) return fail('BAD_REQUEST', 'The request needs an action.');

  const { action, payload } = request.data;
  const handler = Object.prototype.hasOwnProperty.call(PUBLIC_ACTIONS, action) ? PUBLIC_ACTIONS[action] : undefined;
  if (!handler) return fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.');

  try {
    return { ok: true, data: handler(payload, env), version: SCRIPT_VERSION, serverTime: env.now().toISOString() };
  } catch (error) {
    if (error instanceof ShopError) return fail(error.code, error.message);
    return fail('SERVER', 'Something went wrong in the shop script.');
  }
}
