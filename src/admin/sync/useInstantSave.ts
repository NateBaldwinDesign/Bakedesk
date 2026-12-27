/** How screens use the save list (D-134): change what's on screen now, and let the list send it to the Sheet. */
import { useCallback, useSyncExternalStore } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { saveQueue, type QueueStatus } from './saveQueue';

/** One piece of saved data to change on screen. Build it with `patch` so the types line up. */
export interface CachePatch {
  queryKey: QueryKey;
  update: (old: unknown) => unknown;
}

/** Changes the data saved under `queryKey`, if there is any. */
export function patch<T>(queryKey: QueryKey, update: (old: T) => T): CachePatch {
  return { queryKey, update: (old) => update(old as T) };
}

export interface InstantChange {
  action: string;
  payload: unknown;
  /** What the baker did, in their words, for the list of changes that didn't save. */
  label: string;
  /** The items it changes, such as `goods:g12`. */
  items: string[];
  /** The first patch's data is what the baker was looking at, so its load time is sent for the conflict check. */
  patches: CachePatch[];
  /** Set when the change emails the customer, such as "a receipt for order 2026-0008" (D-188). */
  emailed?: string;
}

/** Returns `save(change)`: shows the change at once, then sends it in the background. */
export function useInstantSave(shopId: string) {
  const client = useQueryClient();
  return useCallback(
    async (change: InstantChange) => {
      const first = change.patches[0];
      const readAt = first ? client.getQueryState(first.queryKey)?.dataUpdatedAt : undefined;
      // Listed first, so a reload that starts now (like the next screen opening) waits for this change (D-215).
      saveQueue.add(shopId, {
        action: change.action,
        payload: change.payload,
        label: change.label,
        items: change.items,
        ...(readAt ? { readAt } : {}),
        ...(change.emailed ? { emailed: change.emailed } : {}),
      });
      // A reload already on its way would bring back the old data over this change.
      await Promise.all(change.patches.map(({ queryKey }) => client.cancelQueries({ queryKey })));
      for (const { queryKey, update } of change.patches) {
        const state = client.getQueryState(queryKey);
        if (state?.data === undefined) continue;
        // Keep the load time, so a second change to the same item still checks against what the Sheet sent.
        client.setQueryData(queryKey, update(state.data), { updatedAt: state.dataUpdatedAt });
      }
    },
    [client, shopId],
  );
}

/** The save list for this shop: what's waiting, what didn't save, and whether it's sending. */
export function useUnsentChanges(shopId: string): QueueStatus {
  return useSyncExternalStore(
    saveQueue.subscribe,
    () => saveQueue.status(shopId),
    () => saveQueue.status(shopId),
  );
}
