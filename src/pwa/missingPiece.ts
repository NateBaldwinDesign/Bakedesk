/**
 * After a site update, a page opened earlier can ask for a piece of the old app that the update replaced. Browsers word
 * that failure differently; a reload fetches the new app. One automatic reload a minute at most, so it can't loop.
 */
const MISSING_PIECE = [
  'Failed to fetch dynamically imported module', // Chrome, Edge
  'Importing a module script failed', // Safari
  'error loading dynamically imported module', // Firefox
  'Unable to preload CSS',
];

const RETRY_GAP_MS = 60_000;

export function isMissingAppPiece(message: string): boolean {
  return MISSING_PIECE.some((text) => message.includes(text));
}

export function shouldReloadForMissingPiece(message: string, lastReloadAt: number | null, now: number): boolean {
  return isMissingAppPiece(message) && (lastReloadAt === null || now - lastReloadAt > RETRY_GAP_MS);
}

/**
 * The app file named in the failure, when it is one of this site's own script or style files. A browser that once got
 * a page in place of that file keeps reusing it, so the file is fetched again before reloading (FIX-LOAD-01, D-248).
 */
export function missingPieceUrl(message: string, origin: string): string | null {
  const match = /https?:\/\/[^\s'"]+/.exec(message);
  if (!match) return null;
  try {
    const url = new URL(match[0]);
    return url.origin === origin && /^\/assets\/[\w.-]+\.(js|css)$/.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}
