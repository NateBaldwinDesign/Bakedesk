/** Runs after the browser has finished its own work; Safari has no idle callback, so it waits a moment instead. */
export function whenIdle(run: () => void): () => void {
  const request = window.requestIdleCallback?.bind(window);
  const cancelRequest = window.cancelIdleCallback?.bind(window);
  if (typeof request === 'function' && typeof cancelRequest === 'function') {
    const handle = request(run, { timeout: 3000 });
    return () => cancelRequest(handle);
  }
  const handle = window.setTimeout(run, 1500);
  return () => window.clearTimeout(handle);
}
