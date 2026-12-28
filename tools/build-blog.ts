/**
 * Builds the blog's front page into `dist/blog/index.html` after the site build (BLOG-01, D-227).
 * It reads the shop's published menu for the name, colors and hero, renders the page with the shop's own parts,
 * and copies the stylesheets and fonts beside it. Readers get plain HTML and CSS, plus the header's small script
 * from the site build so its display switches work (D-228). No Firestore.
 * Run with `tsx tools/build-blog.ts` (part of `npm run build`).
 */
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { isFirebaseProjectId, publishedMenuUrl, readPublishedMenu } from '../src/logic/publishedMenu.ts';
import { storefrontDataSchema, type StorefrontData } from '../src/logic/storefrontContracts.ts';
import type { BlogBuild } from '../src/blog/render.tsx';

const root = fileURLToPath(new URL('../', import.meta.url));
const ENTRY = 'src/blog/render.tsx';
const CLIENT_ENTRY = 'src/blog/client.tsx';

type Manifest = Record<string, { file: string; css?: string[]; assets?: string[] }>;

/** The shop's address and the landing domain the blog lives on (`site.config.json`, D-226). */
export function blogOrigins(config: { shopOrigin: string; landingHosts: string[] }) {
  const host = config.landingHosts[0];
  if (!host) throw new Error('site.config.json needs a landing host for the blog.');
  return { siteOrigin: `https://${host}`, shopUrl: `${config.shopOrigin}/` };
}

/** The published menu's data, or null when there isn't a usable copy. */
export function parsePublishedMenu(raw: unknown): StorefrontData | null {
  const menu = readPublishedMenu(raw);
  if (!menu) return null;
  const parsed = storefrontDataSchema.safeParse(JSON.parse(menu.dataJson));
  return parsed.success ? parsed.data : null;
}

/** Bundles the render module for Node; its CSS and fonts come out under `assets/`. */
async function bundleRenderer(outDir: string): Promise<{ entry: string; styles: string[] }> {
  await build({
    configFile: false,
    root,
    base: '/',
    logLevel: 'error',
    plugins: [react()],
    ssr: { noExternal: true },
    build: { ssr: ENTRY, ssrEmitAssets: true, manifest: true, outDir, emptyOutDir: true, target: 'es2022' },
  });
  const manifest = JSON.parse(await readFile(join(outDir, '.vite/manifest.json'), 'utf8')) as Manifest;
  const chunk = manifest[ENTRY];
  if (!chunk) throw new Error('The blog build did not produce its render module.');
  return { entry: join(outDir, chunk.file), styles: (chunk.css ?? []).map((file) => `/${file}`) };
}

/** The blog header's script from its build manifest (D-228), as a site path. */
export function headerScript(manifest: Manifest): string | undefined {
  const file = manifest[CLIENT_ENTRY]?.file;
  return file ? `/${file}` : undefined;
}

/**
 * Builds the header's script into the site's `assets/` on its own (D-228), so the shop's own files split exactly as
 * before. Its manifest goes to `.vite/blog-manifest.json` for `npm run check:budget`.
 */
async function bundleHeaderScript(siteDir: string): Promise<string | undefined> {
  const outDir = await mkdtemp(join(tmpdir(), 'bakedesk-blog-client-'));
  try {
    await build({
      configFile: false,
      root,
      base: '/',
      logLevel: 'error',
      plugins: [react()],
      build: {
        manifest: true,
        outDir,
        emptyOutDir: true,
        target: 'es2022',
        cssCodeSplit: false,
        rolldownOptions: { input: join(root, CLIENT_ENTRY) },
      },
    });
    const manifestText = await readFile(join(outDir, '.vite/manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestText) as Manifest;
    await mkdir(join(siteDir, '.vite'), { recursive: true });
    await writeFile(join(siteDir, '.vite/blog-manifest.json'), manifestText);
    // Only the scripts: the page's stylesheet already comes from the render build, with the same class names.
    const files = (await readdir(join(outDir, 'assets'))).filter((name) => name.endsWith('.js'));
    await mkdir(join(siteDir, 'assets'), { recursive: true });
    for (const file of files) await cp(join(outDir, 'assets', file), join(siteDir, 'assets', file));
    return headerScript(manifest);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
}

async function fetchMenu(projectId: string): Promise<StorefrontData | null> {
  const response = await fetch(publishedMenuUrl(projectId));
  if (!response.ok) return null;
  return parsePublishedMenu(await response.json());
}

export async function buildBlog({ siteDir, data, year }: { siteDir: string; data: StorefrontData; year: number }) {
  const config = JSON.parse(await readFile(join(root, 'site.config.json'), 'utf8')) as {
    shopOrigin: string;
    landingHosts: string[];
  };
  const work = await mkdtemp(join(tmpdir(), 'bakedesk-blog-'));
  try {
    const { entry, styles } = await bundleRenderer(work);
    const { renderBlogHome } = (await import(pathToFileURL(entry).href)) as {
      renderBlogHome: (build: BlogBuild) => string;
    };
    const script = await bundleHeaderScript(siteDir);
    const html = renderBlogHome({ data, year, styles, script, ...blogOrigins(config) });
    await mkdir(join(siteDir, 'blog'), { recursive: true });
    await writeFile(join(siteDir, 'blog/index.html'), html);
    // Only stylesheets and fonts go to the site; the Node bundle stays behind.
    const assets = await readdir(join(work, 'assets')).catch(() => []);
    await mkdir(join(siteDir, 'assets'), { recursive: true });
    for (const file of assets.filter((name) => !name.endsWith('.js'))) {
      await cp(join(work, 'assets', file), join(siteDir, 'assets', file));
    }
    return html;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function main() {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  if (!isFirebaseProjectId(projectId)) {
    console.log('Blog page skipped: no Firebase project is set (FIREBASE_PROJECT_ID).');
    return;
  }
  const data = await fetchMenu(projectId).catch(() => null);
  // A missing menu must never stop the shop from deploying; the blog page just waits for the next deploy.
  if (!data) {
    console.warn('Blog page skipped: the published menu could not be read.');
    return;
  }
  await buildBlog({ siteDir: join(root, 'dist'), data, year: new Date().getFullYear() });
  console.log('Blog page built: dist/blog/index.html');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
