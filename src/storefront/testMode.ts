/**
 * Test mode on this device (TEST-01). The baker's test link (`#/?test=CODE`) saves the code for this tab, so test
 * drops show and orders are marked Test until the tab closes or the baker leaves test mode.
 */
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { TEST_CODE_MAX } from '../logic/storefrontContracts';
import { readSessionJson, writeSessionJson } from '../storage';

const KEY = 'test-link';
const codeSchema = z.string().min(24).max(TEST_CODE_MAX).regex(/^[A-Za-z0-9]+$/);

export interface TestModeState {
  /** The code to send with storefront and order calls; null when not in test mode. */
  code: string | null;
  /** True after the shop turned the code down, so the page can say the link no longer works. */
  expired: boolean;
}

/** The test code in a hash address like `#/?test=CODE`, or null. */
export function testCodeFromHash(hash: string): string | null {
  const query = hash.split('?')[1];
  if (query === undefined) return null;
  return codeSchema.safeParse(new URLSearchParams(query).get('test') ?? '').data ?? null;
}

/** The test code in a page address's query, like `?test=CODE`, or null. */
const testCodeFromQuery = (search: string): string | null => codeSchema.safeParse(new URLSearchParams(search).get('test') ?? '').data ?? null;

const withoutTest = (query: string): string => {
  const params = new URLSearchParams(query);
  params.delete('test');
  const rest = params.toString();
  return rest === '' ? '' : `?${rest}`;
};

/**
 * Saves the code from a test link for this tab and takes it out of the address, before the router tidies old `#/`
 * addresses into clean ones (D-136). Keeps the code out of the address bar, history and shared links.
 */
export function captureTestLink(): void {
  const { pathname, search, hash } = window.location;
  const code = testCodeFromHash(hash) ?? testCodeFromQuery(search);
  if (code === null) return;
  writeSessionJson(KEY, code);
  state = null;
  const [hashPath = '', hashQuery = ''] = hash.split('?');
  const cleanHash = hashQuery === '' ? hash : `${hashPath}${withoutTest(hashQuery)}`;
  window.history.replaceState(window.history.state, '', `${pathname}${withoutTest(search)}${cleanHash === '#/' ? '' : cleanHash}`);
}

let state: TestModeState | null = null;
const listeners = new Set<() => void>();

function load(): TestModeState {
  if (state === null) {
    const fromLink = typeof window === 'undefined' ? null : (testCodeFromHash(window.location.hash) ?? testCodeFromQuery(window.location.search));
    if (fromLink !== null) writeSessionJson(KEY, fromLink);
    state = { code: fromLink ?? readSessionJson(KEY, codeSchema), expired: false };
  }
  return state;
}

function set(next: TestModeState): void {
  state = next;
  writeSessionJson(KEY, next.code);
  for (const listener of listeners) listener();
}

/** The current test code, for one-off calls like order.submit. */
export const readTestCode = (): string | null => load().code;

/** Leaves test mode on this device. */
export const leaveTestMode = (): void => set({ code: null, expired: false });

/** The shop turned the code down: leave test mode and say why. */
export const testLinkExpired = (): void => set({ code: null, expired: true });

/** Forgets what was loaded, so the next read checks the address again. For tests. */
export function resetTestMode(): void {
  state = null;
  writeSessionJson(KEY, null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useTestMode = (): TestModeState => useSyncExternalStore(subscribe, load, load);
