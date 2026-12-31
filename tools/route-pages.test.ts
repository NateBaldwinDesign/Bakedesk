import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BLOG_ADMIN_TITLE, pageTitle } from '../src/siteBrand';
import { writeRoutePages } from './route-pages';

let outDir = '';
afterEach(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe('pageTitle on the landing address (LANDING-01)', () => {
  it('names the landing page for the farm, not the shop, and keeps the blog admin’s title', () => {
    expect(pageTitle('/', true)).toBe('Annathan Farms');
    expect(pageTitle('/landing')).toBe('Annathan Farms');
    expect(pageTitle('/')).toBe('Shop Annathan Farms');
    expect(pageTitle('/admin', true)).toBe(BLOG_ADMIN_TITLE);
  });
});

describe('writeRoutePages (D-136)', () => {
  it('puts a copy of the app page at each address, with that address’s title', async () => {
    outDir = await mkdtemp(join(tmpdir(), 'bakedesk-route-pages-'));
    await writeFile(join(outDir, 'index.html'), '<title>Shop</title><p>app</p>');
    await writeRoutePages(outDir, ['request', 'admin', 'admin/more/alerts'], pageTitle);
    expect(await readFile(join(outDir, 'request', 'index.html'), 'utf8')).toBe('<title>Shop Annathan Farms</title><p>app</p>');
    for (const path of ['admin', 'admin/more/alerts']) {
      expect(await readFile(join(outDir, path, 'index.html'), 'utf8')).toBe('<title>Annathan Farms - Admin</title><p>app</p>');
    }
  });

  it('answers missing files with a 404 page that still opens the app (FIX-LOAD-01)', async () => {
    outDir = await mkdtemp(join(tmpdir(), 'bakedesk-route-pages-'));
    await writeFile(join(outDir, 'index.html'), '<title>Shop</title><p>app</p>');
    await writeRoutePages(outDir, ['admin'], pageTitle);
    expect(await readFile(join(outDir, '404.html'), 'utf8')).toBe('<title>Shop</title><p>app</p>');
  });

  it('escapes the title', async () => {
    outDir = await mkdtemp(join(tmpdir(), 'bakedesk-route-pages-'));
    await writeFile(join(outDir, 'index.html'), '<title>Shop</title>');
    await writeRoutePages(outDir, ['admin'], () => 'Bread & <Butter>');
    expect(await readFile(join(outDir, 'admin', 'index.html'), 'utf8')).toBe('<title>Bread &amp; &lt;Butter&gt;</title>');
  });
});
