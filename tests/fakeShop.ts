/** A stand-in for the shop's web app in UI tests: answers each action from a table of replies. */
import { vi } from 'vitest';

export type FakeReply = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } };

export const ok = (data: unknown): FakeReply => ({ ok: true, data });
export const fail = (code: string, message: string): FakeReply => ({ ok: false, error: { code, message } });

/** Stubs `fetch`; actions not in `replies` answer NOT_FOUND. Returns the mock so tests can read the requests. */
export function stubShop(replies: Record<string, FakeReply | (() => FakeReply)>) {
  const mock = vi.fn(async (_url: string, init?: RequestInit) => {
    const { action } = JSON.parse(String(init?.body)) as { action: string };
    const entry = replies[action] ?? fail('NOT_FOUND', 'Unknown action');
    const reply = typeof entry === 'function' ? entry() : entry;
    return Response.json({ ...reply, version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

/** The parsed body of every request sent to the fake shop. */
export const sentRequests = (mock: ReturnType<typeof stubShop>) =>
  mock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as { action: string; token?: string; payload?: unknown });

export const PING = ok({ shopName: 'Crumb & Co', scriptVersion: '0.2.0', setupComplete: true });
export const SESSION_TOKEN = 't'.repeat(43);
