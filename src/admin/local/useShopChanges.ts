/**
 * Watches the shop's change numbers on this device (FB-06): one small Firestore read every 15 seconds, only while a
 * screen that uses it is open and the app is on screen. When a number moves, `onChange` runs.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { readSessionToken } from '../auth/session';
import { tryReadChanges } from './localGate';

export const CHANGES_POLL_MS = 15_000;

/** True when any tab's change number differs between two reads. */
export function changedSince(before: Readonly<Record<string, number>>, after: Readonly<Record<string, number>>): boolean {
  const tabs = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...tabs].some((tab) => before[tab] !== after[tab]);
}

/** Returns true while the device can watch; false means the caller should keep asking the script itself. */
export function useShopChanges(shopId: string, enabled: boolean, onChange: () => void): boolean {
  const changes = useQuery({
    queryKey: ['shopChanges', shopId],
    queryFn: async ({ signal }) => {
      const token = readSessionToken(shopId);
      return token ? tryReadChanges(shopId, token, signal) : null;
    },
    enabled,
    refetchInterval: CHANGES_POLL_MS,
    retry: false,
    staleTime: 0,
  });
  const last = useRef<Record<string, number> | null>(null);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  const now = changes.data ?? null;
  useEffect(() => {
    if (!now) return;
    if (last.current && changedSince(last.current, now)) latest.current();
    last.current = now;
  }, [now]);
  return enabled && now !== null;
}
