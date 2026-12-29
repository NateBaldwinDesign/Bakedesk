import { describe, expect, it, vi } from 'vitest';
import { appFilesScript, bakerOnlyFiles, customerFiles, type ChunkInfo } from './appFiles';
import { ADMIN_DEVICE_CACHE, APP_FILES_CACHE, keepAppFilesWorker, type WorkerScope } from './appFilesWorker';

const chunk = (fileName: string, parts: Partial<ChunkInfo> = {}): ChunkInfo => ({
  fileName,
  isEntry: false,
  imports: [],
  dynamicImports: [],
  facadeModuleId: null,
  css: [],
  ...parts,
});

const chunks: ChunkInfo[] = [
  chunk('assets/app.js', {
    isEntry: true,
    css: ['assets/app.css'],
    dynamicImports: ['assets/Storefront.js', 'assets/AdminShell.js', 'assets/BlogAdminShell.js'],
  }),
  chunk('assets/Storefront.js', {
    facadeModuleId: '/repo/src/storefront/StorefrontScreen.tsx',
    imports: ['assets/Calendar.js'],
    dynamicImports: ['assets/firestore.js'],
    css: ['assets/Storefront.css'],
  }),
  chunk('assets/Calendar.js'),
  chunk('assets/firestore.js', { facadeModuleId: '/repo/node_modules/firebase/firestore/index.esm.js' }),
  chunk('assets/AdminShell.js', {
    facadeModuleId: '/repo/src/admin/shell/AdminShell.tsx',
    imports: ['assets/Calendar.js', 'assets/admin-only.js'],
    dynamicImports: ['assets/OrdersScreen.js'],
    css: ['assets/AdminShell.css'],
  }),
  chunk('assets/admin-only.js'),
  chunk('assets/OrdersScreen.js', { facadeModuleId: '/repo/src/admin/orders/OrdersScreen.tsx' }),
  chunk('assets/BlogAdminShell.js', { facadeModuleId: '/repo/src/blogAdmin/BlogAdminShell.tsx' }),
];

describe('the precache split (PERF-01)', () => {
  it('keeps everything customer pages can load, including what they share with the admin', () => {
    expect([...customerFiles(chunks)].sort()).toEqual([
      'assets/Calendar.js',
      'assets/Storefront.css',
      'assets/Storefront.js',
      'assets/app.css',
      'assets/app.js',
      'assets/firestore.js',
    ]);
  });

  it('lists only the baker’s files for the admin to keep', () => {
    expect(bakerOnlyFiles(chunks)).toEqual([
      'assets/AdminShell.css',
      'assets/AdminShell.js',
      'assets/BlogAdminShell.js',
      'assets/OrdersScreen.js',
      'assets/admin-only.js',
    ]);
  });

  it('builds the same service worker add-on every time', async () => {
    const files = bakerOnlyFiles(chunks);
    const script = await appFilesScript(files);
    expect(script).toBe(await appFilesScript(files));
    expect(script).toContain('"assets/OrdersScreen.js"');
  });
});

/** An in-memory service worker: caches, open windows and the network. */
function fakeWorker(windows: string[] = []) {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    const key = (request: RequestInfo | URL) => (request instanceof Request ? request.url : String(request));
    return {
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      match: async (request: RequestInfo | URL) => store.get(key(request))?.clone(),
      put: async (request: RequestInfo | URL, response: Response) => void store.set(key(request), response),
      add: async (url: string) => {
        const response = await network(new Request(url));
        if (!response.ok) throw new TypeError('Bad response');
        store.set(url, response);
      },
      delete: async (request: RequestInfo | URL) => store.delete(key(request)),
    };
  };
  const network = vi.fn(async (request: Request) =>
    request.url.endsWith('missing.js') ? new Response('', { status: 404 }) : new Response(`file ${request.url}`),
  );
  const listeners = new Map<string, (event: never) => void>();
  const scope = {
    registration: { scope: 'https://shop.test/' },
    caches: { open, has: async (name: string) => stores.has(name) } as unknown as CacheStorage,
    clients: { matchAll: async () => windows.map((url) => ({ url })) },
    fetch: network,
    addEventListener: (type: string, listener: (event: never) => void) => listeners.set(type, listener),
  } as unknown as WorkerScope;
  const send = async (type: string, event: object = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)!({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (response: Promise<Response>) => (answer = response),
    } as never);
    await Promise.all(work);
    return answer;
  };
  const kept = () => [...(stores.get(APP_FILES_CACHE)?.keys() ?? [])].sort();
  return { scope, stores, network, send, kept };
}

describe('keeping the baker’s files on admin devices (PERF-01, D-191)', () => {
  const files = ['assets/admin-a.js', 'assets/admin-b.css'];
  const urls = files.map((file) => `https://shop.test/${file}`);

  it('downloads nothing extra on a customer’s phone', async () => {
    const worker = fakeWorker(['https://shop.test/', 'https://shop.test/admin-notes']);
    keepAppFilesWorker(worker.scope, files);
    await worker.send('install');
    expect(worker.network).not.toHaveBeenCalled();
    expect(worker.stores.has(ADMIN_DEVICE_CACHE)).toBe(false);
  });

  it('keeps every file before a new version takes over on a device with the admin open', async () => {
    const worker = fakeWorker(['https://shop.test/admin/orders']);
    keepAppFilesWorker(worker.scope, files);
    await worker.send('install');
    expect(worker.kept()).toEqual(urls);
    expect(worker.stores.has(ADMIN_DEVICE_CACHE)).toBe(true);
  });

  it('remembers an admin device, downloads only what is new and drops old versions’ files', async () => {
    const worker = fakeWorker();
    keepAppFilesWorker(worker.scope, ['assets/admin-old.js', files[0]!]);
    await worker.send('message', { data: { type: 'KEEP_APP_FILES' } });
    expect(worker.kept()).toEqual(['https://shop.test/assets/admin-a.js', 'https://shop.test/assets/admin-old.js']);

    const next = fakeWorker();
    next.stores.set(ADMIN_DEVICE_CACHE, new Map());
    next.stores.set(APP_FILES_CACHE, worker.stores.get(APP_FILES_CACHE)!);
    keepAppFilesWorker(next.scope, files);
    await next.send('install');
    expect(next.network).toHaveBeenCalledTimes(1);
    await next.send('activate');
    expect(next.kept()).toEqual(urls);
  });

  it('ignores other messages and survives a failed download', async () => {
    const worker = fakeWorker();
    keepAppFilesWorker(worker.scope, ['assets/missing.js']);
    await worker.send('message', { data: { type: 'SKIP_WAITING' } });
    expect(worker.network).not.toHaveBeenCalled();
    await expect(worker.send('message', { data: { type: 'KEEP_APP_FILES' } })).resolves.toBeUndefined();
  });

  it('answers the baker’s files from the device, and leaves everything else alone', async () => {
    const worker = fakeWorker(['https://shop.test/admin']);
    keepAppFilesWorker(worker.scope, files);
    await worker.send('install');
    worker.network.mockClear();
    const kept = await worker.send('fetch', { request: new Request(urls[0]!) });
    expect(await kept?.text()).toBe(`file ${urls[0]}`);
    expect(worker.network).not.toHaveBeenCalled();
    expect(await worker.send('fetch', { request: new Request('https://shop.test/assets/app.js') })).toBeUndefined();
    expect(await worker.send('fetch', { request: new Request(urls[0]!, { method: 'POST' }) })).toBeUndefined();
  });

  it('fetches and keeps a baker’s file that isn’t on the device yet', async () => {
    const worker = fakeWorker();
    keepAppFilesWorker(worker.scope, files);
    const response = await worker.send('fetch', { request: new Request(urls[1]!) });
    expect(response?.ok).toBe(true);
    expect(worker.kept()).toEqual([urls[1]]);
  });
});
