/**
 * Measures the gzipped JavaScript each kind of visitor downloads on first load (plan Section 11)
 * from Vite's build manifest. Run after `npm run build` with `npm run check:budget`.
 */
import { existsSync, readFileSync } from 'node:fs';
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
  /** A separately built page with its own manifest instead of the app's (the blog header, D-228). */
  manifest?: string;
}

export const BUDGETS: Budget[] = [
  {
    name: 'Admin first load',
    // The baker lands on Orders (ADMIN-ORDERS-02, D-201); its list loads just after, as before (D-037).
    routes: ['src/admin/shell/AdminShell.tsx', 'src/admin/orders/OrdersScreen.tsx'],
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
  {
    name: 'Blog admin first load',
    // D-232: the blog admin on annathanfarms.com/admin opens on Posts. The writing editor loads only with a post.
    routes: ['src/blogAdmin/BlogAdminShell.tsx', 'src/blogAdmin/PostsScreen.tsx'],
    maxKb: 240,
    enforced: true,
  },
  {
    name: 'Blog header',
    // D-228: the blog's only script, so the shop header's Dark mode and High contrast switches work there too.
    routes: ['src/blog/client.tsx'],
    maxKb: 150,
    enforced: true,
    manifest: 'blog-manifest.json',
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
export function firstLoadFiles(manifest: Manifest, routes: string[], entries = ['index.html']): { js: string[]; css: string[] } {
  const seen = new Set<string>();
  const visit = (key: string) => {
    if (seen.has(key) || !manifest[key]) return;
    seen.add(key);
    manifest[key].imports?.forEach(visit);
  };
  [...entries, ...routes.map((route) => routeKey(manifest, route) ?? route)].forEach(visit);
  const chunks = [...seen].map((key) => manifest[key]!);
  return { js: chunks.map((c) => c.file), css: [...new Set(chunks.flatMap((c) => c.css ?? []))] };
}

const gzipKb = (dist: URL, files: string[]) =>
  files.reduce((sum, file) => sum + gzipSync(readFileSync(new URL(file, dist))).length, 0) / 1000;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = new URL('../dist/', import.meta.url);
  const readManifest = (name: string) => JSON.parse(readFileSync(new URL(`.vite/${name}`, dist), 'utf8')) as Manifest;
  const appManifest = readManifest('manifest.json');
  let failed = false;
  for (const budget of BUDGETS) {
    // The blog is only built when the Firebase project is set (always in the deploy), so local builds may skip it.
    if (budget.manifest && !existsSync(new URL(`.vite/${budget.manifest}`, dist))) {
      console.log(`${budget.name}: not built here, skipped`);
      continue;
    }
    const manifest = budget.manifest ? readManifest(budget.manifest) : appManifest;
    const missing = budget.routes.filter((r) => !routeKey(manifest, r));
    if (missing.length) throw new Error(`${budget.name}: not in the build manifest: ${missing.join(', ')}`);
    const { js, css } = firstLoadFiles(manifest, budget.routes, budget.manifest ? [] : undefined);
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
