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
