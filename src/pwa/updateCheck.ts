/**
 * Asks the site for a newer version of the app. The Home Screen app on iPhone often wakes up without
 * reloading, so the app asks whenever it comes back to the front, every hour, and from Settings.
 */
let registration: ServiceWorkerRegistration | undefined;

export function rememberRegistration(next: ServiceWorkerRegistration | undefined): void {
  registration = next;
}

export type UpdateCheck = 'updating' | 'latest' | 'offline' | 'unavailable';

export async function checkForUpdate(): Promise<UpdateCheck> {
  if (!registration) return 'unavailable';
  if (!navigator.onLine) return 'offline';
  try {
    await registration.update();
  } catch {
    return 'offline';
  }
  return registration.installing || registration.waiting ? 'updating' : 'latest';
}

/**
 * Tells `onChange` when a new version starts downloading (true), and if that download fails (false).
 * A finished download is followed by the reload, so it stays true. The very first install isn't a new version.
 */
export function watchInstalls(next: ServiceWorkerRegistration, onChange: (downloading: boolean) => void): void {
  const follow = (worker: ServiceWorker | null) => {
    if (!worker || !navigator.serviceWorker.controller) return;
    onChange(true);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant') onChange(false);
    });
  };
  follow(next.installing);
  next.addEventListener('updatefound', () => follow(next.installing));
}
