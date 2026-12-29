import { KEEP_APP_FILES } from '../src/pwa/keepAppFiles.ts';

export const APP_FILES_CACHE = 'app-files';
/** Exists once this device has opened the admin. */
export const ADMIN_DEVICE_CACHE = 'admin-device';

interface WaitEvent {
  waitUntil(work: Promise<unknown>): void;
}
interface FetchEvent extends WaitEvent {
  request: Request;
  respondWith(response: Promise<Response>): void;
}
interface WorkerMessage extends WaitEvent {
  data: unknown;
}
export interface WorkerScope {
  registration: { scope: string };
  caches: CacheStorage;
  clients: { matchAll(options: { type: 'window'; includeUncontrolled: boolean }): Promise<ReadonlyArray<{ url: string }>> };
  fetch(request: Request): Promise<Response>;
  addEventListener(type: 'install' | 'activate', listener: (event: WaitEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: WorkerMessage) => void): void;
}

/**
 * Runs inside the service worker (PERF-01, D-243). The service worker's own list (the precache) holds only what customer
 * pages need, so a customer's phone downloads only that. A device that has opened the admin also keeps every other app
 * file here, so the admin works offline as before. The build bundles this file into `sw-app-files.js` with the list of
 * those files (`tools/appFiles.ts`).
 */
export function keepAppFilesWorker(scope: WorkerScope, files: readonly string[]): void {
  const base = scope.registration.scope;
  const urls = new Set(files.map((file) => new URL(file, base).href));
  const adminPath = new URL('admin', base).pathname;
  const isAdminPage = (url: string) => {
    const { pathname } = new URL(url);
    return pathname === adminPath || pathname.startsWith(`${adminPath}/`);
  };

  const keepAll = async () => {
    await scope.caches.open(ADMIN_DEVICE_CACHE);
    const cache = await scope.caches.open(APP_FILES_CACHE);
    const kept = new Set((await cache.keys()).map((request) => request.url));
    await Promise.all([...urls].filter((url) => !kept.has(url)).map((url) => cache.add(url)));
  };
  const dropOld = async () => {
    const cache = await scope.caches.open(APP_FILES_CACHE);
    const old = (await cache.keys()).filter((request) => !urls.has(request.url));
    await Promise.all(old.map((request) => cache.delete(request)));
  };
  const onAdminDevice = async () =>
    (await scope.caches.has(ADMIN_DEVICE_CACHE)) ||
    (await scope.clients.matchAll({ type: 'window', includeUncontrolled: true })).some((client) => isAdminPage(client.url));
  const fromCache = async (request: Request) => {
    const cache = await scope.caches.open(APP_FILES_CACHE);
    const kept = await cache.match(request);
    if (kept) return kept;
    const response = await scope.fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  };

  // On the baker's devices a new version is complete before it takes over, as when every file was in the precache.
  scope.addEventListener('install', (event) => {
    event.waitUntil(onAdminDevice().then((admin) => (admin ? keepAll() : undefined)));
  });
  scope.addEventListener('activate', (event) => {
    event.waitUntil(dropOld());
  });
  scope.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET' || !urls.has(event.request.url)) return;
    event.respondWith(fromCache(event.request));
  });
  scope.addEventListener('message', (event) => {
    const data = event.data;
    if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== KEEP_APP_FILES) return;
    // A file that can't download now is fetched the next time the admin opens.
    event.waitUntil(keepAll().catch(() => undefined));
  });
}
