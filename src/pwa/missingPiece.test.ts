import { describe, expect, it } from 'vitest';
import { isMissingAppPiece, missingPieceUrl, shouldReloadForMissingPiece } from './missingPiece';

const chrome = 'Failed to fetch dynamically imported module: https://annathanfarms.com/assets/BlogAdminShell-DOsRf0OT.js';

describe('missing app pieces after an update', () => {
  it('spots the failure in each browser’s wording', () => {
    expect(isMissingAppPiece(chrome)).toBe(true);
    expect(isMissingAppPiece('Importing a module script failed.')).toBe(true);
    expect(isMissingAppPiece('error loading dynamically imported module: https://x.test/a.js')).toBe(true);
    expect(isMissingAppPiece('Cannot read properties of undefined')).toBe(false);
  });

  it('reloads once, then not again within a minute', () => {
    expect(shouldReloadForMissingPiece(chrome, null, 1_000_000)).toBe(true);
    expect(shouldReloadForMissingPiece(chrome, 1_000_000, 1_030_000)).toBe(false);
    expect(shouldReloadForMissingPiece(chrome, 1_000_000, 1_061_000)).toBe(true);
    expect(shouldReloadForMissingPiece('Some other error', null, 1_000_000)).toBe(false);
  });

  it('names the site’s own missing file, and nothing else (FIX-LOAD-01)', () => {
    expect(missingPieceUrl(chrome, 'https://annathanfarms.com')).toBe('https://annathanfarms.com/assets/BlogAdminShell-DOsRf0OT.js');
    expect(missingPieceUrl(chrome, 'https://shop.annathanfarms.com')).toBeNull();
    expect(missingPieceUrl('Failed to fetch dynamically imported module: https://annathanfarms.com/admin', 'https://annathanfarms.com')).toBeNull();
    expect(missingPieceUrl('Importing a module script failed.', 'https://annathanfarms.com')).toBeNull();
  });
});
