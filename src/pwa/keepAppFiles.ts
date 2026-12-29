/** The admin sends this to the service worker when it opens (`tools/appFilesWorker.ts`). */
export const KEEP_APP_FILES = 'KEEP_APP_FILES';

/**
 * Asks the service worker to keep every app file on this device, so the baker's admin opens offline (D-191).
 * Customer phones keep only what customer pages need (PERF-01, D-243).
 */
export function keepWholeAppOffline(): void {
  if (!('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready.then((registration) => registration.active?.postMessage({ type: KEEP_APP_FILES }));
}
