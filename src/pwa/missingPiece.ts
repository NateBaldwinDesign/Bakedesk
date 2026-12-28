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
