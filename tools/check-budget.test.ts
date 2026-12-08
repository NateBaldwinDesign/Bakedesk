import { describe, expect, it } from 'vitest';
import { firstLoadFiles, routeKey } from './check-budget';

const manifest = {
  'index.html': { file: 'assets/index.js' },
  '_AdminShell-abc.js': { file: 'assets/AdminShell-abc.js', name: 'AdminShell', imports: ['index.html'] },
  'src/admin/drops/DropScreen.tsx': { file: 'assets/DropScreen.js', imports: ['_AdminShell-abc.js'] },
};

describe('check-budget routes (NAV-DROPS-01)', () => {
  it('finds a route by its path, or by its shared chunk name', () => {
    expect(routeKey(manifest, 'src/admin/drops/DropScreen.tsx')).toBe('src/admin/drops/DropScreen.tsx');
    expect(routeKey(manifest, 'src/admin/shell/AdminShell.tsx')).toBe('_AdminShell-abc.js');
    expect(routeKey(manifest, 'src/admin/orders/Gone.tsx')).toBeUndefined();
  });

  it('counts a shared-chunk route once in the first load', () => {
    expect(firstLoadFiles(manifest, ['src/admin/shell/AdminShell.tsx', 'src/admin/drops/DropScreen.tsx']).js).toEqual([
      'assets/index.js',
      'assets/AdminShell-abc.js',
      'assets/DropScreen.js',
    ]);
  });
});
