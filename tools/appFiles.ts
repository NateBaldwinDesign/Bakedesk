import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/** The parts of a built chunk this split reads. */
export interface ChunkInfo {
  fileName: string;
  isEntry: boolean;
  imports: readonly string[];
  dynamicImports: readonly string[];
  facadeModuleId: string | null;
  css: readonly string[];
}

/** The baker's screens: the shop admin and the blog admin. */
const BAKER_ONLY = /[\\/]src[\\/](admin|blogAdmin)[\\/]/;

/**
 * Every file a customer page can load: from the entry, follow every import, but don't go into the baker's screens
 * (PERF-01, D-243). A piece the baker's screens share with customer pages is reached from the customer side.
 */
export function customerFiles(chunks: readonly ChunkInfo[]): Set<string> {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const files = new Set<string>();
  const visit = (name: string) => {
    const chunk = byName.get(name);
    if (!chunk || files.has(name)) return;
    files.add(name);
    chunk.css.forEach((css) => files.add(css));
    chunk.imports.forEach(visit);
    chunk.dynamicImports.filter((target) => !BAKER_ONLY.test(byName.get(target)?.facadeModuleId ?? '')).forEach(visit);
  };
  chunks.filter((chunk) => chunk.isEntry).forEach((chunk) => visit(chunk.fileName));
  return files;
}

/** The code files only the baker's screens use. Pictures and fonts always stay with the customer pages. */
export function bakerOnlyFiles(chunks: readonly ChunkInfo[]): string[] {
  const customer = customerFiles(chunks);
  const code = chunks.flatMap((chunk) => [chunk.fileName, ...chunk.css]);
  return [...new Set(code)].filter((name) => !customer.has(name)).sort();
}

interface PrecacheEntry {
  url: string;
  revision: string | null;
  size: number;
}
/** Workbox's `manifestTransforms` step. */
type ManifestTransform = (entries: PrecacheEntry[]) => Promise<{ manifest: PrecacheEntry[]; warnings: string[] }>;

const workerSource = fileURLToPath(new URL('./appFilesWorker.ts', import.meta.url));

/** The service worker add-on: `keepAppFilesWorker` with this build's list of the baker's files. */
export async function appFilesScript(files: readonly string[]): Promise<string> {
  const result = await build({
    stdin: {
      contents: `import { keepAppFilesWorker } from ${JSON.stringify(workerSource)};\nkeepAppFilesWorker(self, ${JSON.stringify(files)});\n`,
      resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
    logLevel: 'silent',
  });
  return result.outputFiles[0]!.text;
}

export const APP_FILES_SCRIPT = 'sw-app-files.js';

/**
 * Splits the service worker's list (PERF-01, D-243). The precache keeps only what customer pages need; the baker's
 * files go in `sw-app-files.js`, which the service worker loads and which keeps them on devices that open the admin.
 */
export function appFilesSplit(): { plugin: Plugin; manifestTransform: ManifestTransform } {
  let bakerOnly = new Set<string>();
  const plugin: Plugin = {
    name: 'bakedesk-app-files',
    apply: 'build',
    async generateBundle(_, bundle) {
      const chunks: ChunkInfo[] = [];
      for (const output of Object.values(bundle)) {
        if (output.type === 'asset') continue;
        chunks.push({
          fileName: output.fileName,
          isEntry: output.isEntry,
          imports: output.imports,
          dynamicImports: output.dynamicImports,
          facadeModuleId: output.facadeModuleId,
          css: [...(output.viteMetadata?.importedCss ?? [])],
        });
      }
      const files = bakerOnlyFiles(chunks);
      bakerOnly = new Set(files);
      this.emitFile({ type: 'asset', fileName: APP_FILES_SCRIPT, source: await appFilesScript(files) });
    },
  };
  const manifestTransform: ManifestTransform = async (entries) => ({
    manifest: entries.filter((entry) => !bakerOnly.has(entry.url)),
    warnings: [],
  });
  return { plugin, manifestTransform };
}
