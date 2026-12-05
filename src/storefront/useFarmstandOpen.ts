import { useCallback, useSyncExternalStore } from 'react';
import { isFarmstandOpen } from '../logic/farmstandStatus';

/** The longest wait a browser timer allows. */
const LONGEST_TIMER = 2_147_483_647;

/**
 * Whether the farmstand is open, by this device's clock (FS-03, D-155). It shows Closed the moment it closes itself,
 * and checks again when the customer comes back to the page, so a saved copy never says open after closing time.
 */
export function useFarmstandOpen(openUntil: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      document.addEventListener('visibilitychange', changed);
      const wait = Date.parse(openUntil) - Date.now() + 500;
      const timer = wait > 0 ? setTimeout(changed, Math.min(wait, LONGEST_TIMER)) : undefined;
      return () => {
        document.removeEventListener('visibilitychange', changed);
        clearTimeout(timer);
      };
    },
    [openUntil],
  );
  return useSyncExternalStore(subscribe, () => isFarmstandOpen(openUntil, new Date()));
}
