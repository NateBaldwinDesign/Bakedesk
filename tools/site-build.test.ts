import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DEFAULT_SHOP_THEME } from '../src/theme/generated/defaultTheme';
import { ROUTE_PATHS } from '../src/routePaths';
import { decodePng } from './build-icons';
import { deploymentVersion } from './deployment-version';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://shop.annathanfarms.com/';
const manifestSchema = z.object({
  id: z.string(),
  start_url: z.string(),
  scope: z.string(),
  icons: z.array(z.object({ src: z.string() })),
});

describe('custom-domain production build', () => {
  it('serves deployed assets and the Home Screen app from the domain root', async () => {
    const workflow = await readFile(join(root, '.github/workflows/deploy.yml'), 'utf8');
    const base = /^[ \t]+VITE_BASE:[ \t]*([^\r\n]+)$/m.exec(workflow)?.[1]?.trim();
    if (!base) throw new Error('The deployment workflow must specify VITE_BASE.');
    // Same code, same version: a blog Publish doesn't send customers an update (PERF-01).
    expect(workflow).toContain('BAKEDESK_DEPLOYMENT_NUMBER=$(git rev-list --count HEAD)');
    expect(workflow).toContain('fetch-depth: 0');

    const outDir = await mkdtemp(join(tmpdir(), 'bakedesk-site-build-'));
    try {
      await exec(process.execPath, [
        join(root, 'node_modules/vite/bin/vite.js'),
        'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error',
      ], {
        cwd: root,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          VITE_BASE: base.replace('${{ github.event.repository.name }}', 'Bakedesk'),
          BAKEDESK_DEPLOYMENT_NUMBER: '42',
          GITHUB_SHA: 'abcdef0123456789abcdef0123456789abcdef0123',
        },
        timeout: 90_000,
      });

      const pkg = z.object({ version: z.string() }).parse(JSON.parse(await readFile(join(root, 'package.json'), 'utf8')));
      const scripts = await Promise.all(
        (await readdir(join(outDir, 'assets')))
          .filter((name) => name.endsWith('.js'))
          .map((name) => readFile(join(outDir, 'assets', name), 'utf8')),
      );
      const versions = scripts.flatMap((script) =>
        [...script.matchAll(/["'`](\d+\.\d+\.\d+)["'`]/g)].map((match) => match[1]),
      );
      expect(versions).toContain(deploymentVersion(pkg.version, '42'));
      expect(scripts.some((script) => /["'`]abcdef0["'`]/.test(script))).toBe(true);

      const html = await readFile(join(outDir, 'index.html'), 'utf8');
      for (const path of ['', ...ROUTE_PATHS]) {
        const page = await readFile(join(outDir, path, 'index.html'), 'utf8');
        const links = [...page.matchAll(/<link\b[^>]*rel="apple-touch-icon"[^>]*>/g)];
        expect(links, path).toHaveLength(1);
        expect(links[0]![0], path).toContain('href="/icons/apple-touch-icon-180.png"');
        expect(links[0]![0], path).toContain('sizes="180x180"');
        expect(links[0]![0], path).toContain('type="image/png"');
        // A full path, so pages under /admin/ don't ask for /admin/icons/favicon.png (BLOG-16).
        expect(page, path).toContain('<link rel="icon" type="image/png" href="/icons/favicon.png" />');
      }
      const icon = decodePng(await readFile(join(outDir, 'icons/apple-touch-icon-180.png')));
      expect([icon.width, icon.height]).toEqual([180, 180]);
      expect(icon.rgba.filter((_, index) => index % 4 === 3).every((alpha) => alpha === 255)).toBe(true);
      const checkoutHtml = await readFile(join(outDir, 'request/index.html'), 'utf8');
      for (const page of [html, checkoutHtml]) {
        expect(page).toMatch(new RegExp(
          `html\\s*\\{\\s*background:\\s*var\\(--mantine-color-body,\\s*${DEFAULT_SHOP_THEME.roles.light.background}\\)\\s*;?\\s*\\}`,
        ));
        expect(page).toMatch(new RegExp(
          `html\\[data-mantine-color-scheme=['"]?dark['"]?\\]\\s*\\{\\s*background:\\s*var\\(--mantine-color-body,\\s*${DEFAULT_SHOP_THEME.roles.dark.background}\\)\\s*;?\\s*\\}`,
        ));
      }
      const assets = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
        .map((match) => match[1]!);
      expect(assets).toEqual(expect.arrayContaining([
        expect.stringMatching(/^\/assets\/.+\.js$/),
        expect.stringMatching(/^\/assets\/.+\.css$/),
        '/manifest.webmanifest',
      ]));
      for (const asset of assets) {
        const url = new URL(asset, origin);
        expect(url.origin).toBe(new URL(origin).origin);
        await access(join(outDir, url.pathname));
      }

      const manifest = manifestSchema.parse(JSON.parse(await readFile(join(outDir, 'manifest.webmanifest'), 'utf8')));
      expect(new URL(manifest.id, origin).href).toBe(origin);
      expect(new URL(manifest.start_url, origin).href).toBe(`${origin}admin/`);
      expect(html).toContain('<title>Shop Annathan Farms</title>');
      expect(await readFile(join(outDir, 'admin/order/edit/index.html'), 'utf8')).toContain('<title>Annathan Farms - Admin</title>');
      expect(new URL(manifest.scope, origin).href).toBe(origin);
      for (const icon of manifest.icons) await access(join(outDir, new URL(icon.src, origin).pathname));
      // Customers' phones keep only customer pages' files; the baker's are listed for admin devices (PERF-01).
      const worker = await readFile(join(outDir, 'sw.js'), 'utf8');
      const precached = [...worker.matchAll(/url:"([^"]+)"/g)].map((match) => match[1]!);
      const appFiles = await readFile(join(outDir, 'sw-app-files.js'), 'utf8');
      const bakerFiles = [...appFiles.matchAll(/"(assets\/[^"]+)"/g)].map((match) => match[1]!);
      expect(worker).toContain('importScripts("sw-app-files.js")');
      expect(precached).toEqual(expect.arrayContaining(['index.html', 'sw-app-files.js', ...assets.map((asset) => asset.slice(1)).filter((asset) => asset.startsWith('assets/'))]));
      expect(bakerFiles.some((file) => file.startsWith('assets/AdminShell-'))).toBe(true);
      expect(precached.filter((file) => bakerFiles.includes(file))).toEqual([]);
      for (const file of bakerFiles) await access(join(outDir, file));
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  }, 120_000);
  it('publishes the one verified build to Cloudflare Pages without dropping GitHub Pages', async () => {
    const workflow = await readFile(join(root, '.github/workflows/deploy.yml'), 'utf8');
    const cloudflare = workflow.slice(workflow.indexOf('\n  cloudflare:'));
    expect(workflow).toContain('uses: actions/deploy-pages@v4');
    expect(cloudflare).toContain('needs: verify');
    expect(cloudflare).toContain("vars.CLOUDFLARE_PROJECT_NAME != ''");
    expect(cloudflare).toContain('pages deploy dist');
    expect(cloudflare).not.toContain('npm run build');
  });

  it('runs every check on a push, but only rebuilds the site for a blog Publish (D-237)', async () => {
    const workflow = await readFile(join(root, '.github/workflows/deploy.yml'), 'utf8');
    const step = /^[ \t]+- run: (\$\{\{ github\.event_name == 'workflow_dispatch'[^\r\n]+)$/m.exec(workflow)?.[1] ?? '';
    expect(step).toContain("&& 'npm run build:script && npm run build && npm run check:budget'");
    expect(step).toContain("|| 'npm run verify'");
  });
});
