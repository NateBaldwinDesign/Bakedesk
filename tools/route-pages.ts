import { copyFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Copies the built app page to `PATH/index.html` for each app address, so GitHub Pages serves every one (D-136). */
export async function writeRoutePages(outDir: string, paths: readonly string[]): Promise<void> {
  const page = join(outDir, 'index.html');
  for (const path of paths) {
    const folder = join(outDir, ...path.split('/'));
    await mkdir(folder, { recursive: true });
    await copyFile(page, join(folder, 'index.html'));
  }
}

export const routePages = (paths: readonly string[]): Plugin => {
  let outDir = 'dist';
  return {
    name: 'bakedesk-route-pages',
    apply: 'build',
    configResolved: (config) => {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle: async () => {
      await writeRoutePages(outDir, paths);
    },
  };
};
