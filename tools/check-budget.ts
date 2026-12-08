/**
 * Measures the gzipped JavaScript each kind of visitor downloads on first load (plan Section 11)
 * from Vite's build manifest. Run after `npm run build` with `npm run check:budget`.
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

type Manifest = Record<string, { file: string; name?: string; imports?: string[]; css?: string[] }>;

export interface Budget {
  name: string;
  /** Lazy route modules this visitor loads first, as manifest keys. */
  routes: string[];
  maxKb: number;
  /** When false the number is reported but does not fail the build (see `note`). */
  enforced: boolean;
  note?: string;
}

export const BUDGETS: Budget[] = [
  {
    name: 'Admin first load',
    // The baker lands on the current drop's page (NAV-DROPS-01); its orders list loads just after, as before (D-037).
    routes: ['src/admin/shell/AdminShell.tsx', 'src/admin/drops/AdminLanding.tsx', 'src/admin/drops/DropScreen.tsx'],
    maxKb: 240, // D-047 allowed over 200 KB; D-086 raised it to 220 KB; D-119: the owner raised it to 240 KB
    enforced: true,
  },
  {
    name: 'Storefront first load',
    routes: ['src/storefront/StorefrontScreen.tsx'],
    // D-027 set 185 KB; D-052: the owner raised it to 225 KB for the full storefront and request form;
    // D-119: the owner raised it to 240 KB; D-161: the owner raised it to 260 KB.
    maxKb: 260,
    enforced: true,
  },
  {
    name: 'Invoice first load',
    routes: ['src/invoice/InvoiceScreen.tsx'],
    // D-027 set 185 KB; D-061: the full order page needs about 201 KB, and the owner allowed going over 200 KB.
    // D-161: the owner raised it to 230 KB.
    maxKb: 230,
    enforced: true,
  },
];

/**
 * The manifest key for a route module. A module that lazy routes also import directly is put in a shared
 * chunk keyed by its chunk name (`_AdminShell-hash.js`) instead of its path.
 */
export function routeKey(manifest: Manifest, route: string): string | undefined {
  if (manifest[route]) return route;
  const name = route.split('/').at(-1)?.replace(/\.tsx?$/, '');
  const shared = Object.keys(manifest).filter((key) => key.startsWith('_') && manifest[key]!.name === name);
  return shared.length === 1 ? shared[0] : undefined;
}

/** Every file a visitor downloads before the page shows: the entry, the routes and their static imports. */
export function firstLoadFiles(manifest: Manifest, routes: string[]): { js: string[]; css: string[] } {
  const seen = new Set<string>();
  const visit = (key: string) => {
    if (seen.has(key) || !manifest[key]) return;
    seen.add(key);
    manifest[key].imports?.forEach(visit);
  };
  ['index.html', ...routes.map((route) => routeKey(manifest, route) ?? route)].forEach(visit);
  const chunks = [...seen].map((key) => manifest[key]!);
  return { js: chunks.map((c) => c.file), css: [...new Set(chunks.flatMap((c) => c.css ?? []))] };
}

const gzipKb = (dist: URL, files: string[]) =>
  files.reduce((sum, file) => sum + gzipSync(readFileSync(new URL(file, dist))).length, 0) / 1000;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = new URL('../dist/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8')) as Manifest;
  let failed = false;
  for (const budget of BUDGETS) {
    const missing = budget.routes.filter((r) => !routeKey(manifest, r));
    if (missing.length) throw new Error(`${budget.name}: not in the build manifest: ${missing.join(', ')}`);
    const { js, css } = firstLoadFiles(manifest, budget.routes);
    const jsKb = gzipKb(dist, js);
    const over = jsKb > budget.maxKb;
    const status = !over ? 'ok' : budget.enforced ? 'OVER BUDGET' : 'over (not enforced yet)';
    console.log(
      `${budget.name}: ${jsKb.toFixed(1)} KB JS / ${budget.maxKb} KB, ${gzipKb(dist, css).toFixed(1)} KB CSS, gzipped: ${status}`,
    );
    if (over && budget.note) console.log(`  ${budget.note}`);
    failed ||= over && budget.enforced;
  }
  if (failed) process.exit(1);
}
