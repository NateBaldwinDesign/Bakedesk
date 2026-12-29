import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * Copies the built app page to `PATH/index.html` for each app address, so GitHub Pages serves every one (D-136).
 * Each copy gets that address's tab title, so it is right before the app starts (D-140).
 */
export async function writeRoutePages(outDir: string, paths: readonly string[], titleFor: (path: string) => string): Promise<void> {
  const page = await readFile(join(outDir, 'index.html'), 'utf8');
  for (const path of paths) {
    const folder = join(outDir, ...path.split('/'));
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'index.html'), page.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(titleFor(path))}</title>`));
  }
  // With a 404.html, Cloudflare Pages answers a missing file with "not found" instead of the app page with "OK", so a
  // browser never keeps the app page in place of a missing script (FIX-LOAD-01, D-248). Addresses without their own
  // copy still open the app, from this page.
  await writeFile(join(outDir, '404.html'), page);
}

export const routePages = (paths: readonly string[], titleFor: (path: string) => string): Plugin => {
  let outDir = 'dist';
  return {
    name: 'bakedesk-route-pages',
    apply: 'build',
    configResolved: (config) => {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle: async () => {
      await writeRoutePages(outDir, paths, titleFor);
    },
  };
};
