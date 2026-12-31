/**
 * Builds the blog's pages into `dist/blog/` after the site build (BLOG-01, BLOG-03, D-227, D-230).
 * It reads the shop's published menu for the name, colors and hero, and the blog's public copies (`blog/current` and
 * one `blogPosts/{slug}` per post), cleans each post's writing, renders the pages with the shop's own parts,
 * and copies the stylesheets and fonts beside them. Readers get plain HTML and CSS, plus the header's small script
 * from the site build so its display switches work (D-228). Readers never call Firestore.
 * Run with `tsx tools/build-blog.ts` (part of `npm run build`).
 */
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { isFirebaseProjectId, publishedMenuUrl, readPublishedMenu } from '../src/logic/publishedMenu.ts';
import { storefrontDataSchema, type StorefrontData } from '../src/logic/storefrontContracts.ts';
import { BLOG_INDEX_PATH, blogCopyUrl, blogIndexSchema, blogPostPath, NO_PUBLIC_BLOG_HOME, publicPostSchema, type BlogIndex } from '../src/logic/blogContracts.ts';
import type { PostRecipe } from '../src/logic/postRecipe.ts';
import { NO_BLOG_ADS } from '../src/logic/blogAds.ts';
import type { BlogBuild, BlogFile } from '../src/blog/render.tsx';
import { imageSources, preparePostBody } from './blogContent.ts';
import { copyBlogPhotos, fetchPhoto, type DownloadPhoto } from './blogPhotos.ts';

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

const NO_POSTS: BlogIndex = { categories: [], posts: [], pages: [], author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, ads: NO_BLOG_ADS };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The blog's list from its public copy; none when there isn't a usable one yet (no posts published). */
export function parseBlogIndex(raw: unknown): BlogIndex {
  const copy = readPublishedMenu(raw);
  if (!copy) return NO_POSTS;
  const parsed = blogIndexSchema.safeParse(parseJson(copy.dataJson));
  return parsed.success ? parsed.data : NO_POSTS;
}

/** One post's writing from its public copy, or null when it isn't a usable copy of that post. */
export function parsePostBody(raw: unknown, slug: string): string | null {
  return parsePublicPost(raw, slug)?.body ?? null;
}

/** One post's recipe card from its public copy (BLOG-24), or null when it has none. */
export function parsePostRecipe(raw: unknown, slug: string): PostRecipe | null {
  return parsePublicPost(raw, slug)?.recipe ?? null;
}

function parsePublicPost(raw: unknown, slug: string) {
  const copy = readPublishedMenu(raw);
  if (!copy) return null;
  const parsed = publicPostSchema.safeParse(parseJson(copy.dataJson));
  return parsed.success && parsed.data.slug === slug ? parsed.data : null;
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

async function readCopy(projectId: string, path: string): Promise<unknown> {
  const response = await fetch(blogCopyUrl(projectId, path));
  return response.ok ? response.json() : null;
}

/**
 * The blog's list and the writing of each post and Page (PAGES-01) as saved. Nothing here may stop the deploy: a
 * missing list means no posts yet, and a post or Page whose writing can't be read is left out until the next deploy.
 */
async function fetchBlog(projectId: string): Promise<{ index: BlogIndex; bodies: Map<string, string>; recipes: Map<string, PostRecipe> }> {
  const index = parseBlogIndex(await readCopy(projectId, BLOG_INDEX_PATH).catch(() => null));
  const bodies = new Map<string, string>();
  const recipes = new Map<string, PostRecipe>();
  for (const post of [...index.posts, ...index.pages]) {
    const raw = await readCopy(projectId, blogPostPath(post.slug)).catch(() => null);
    const body = parsePostBody(raw, post.slug);
    if (body === null) console.warn(`Blog post skipped: the writing for "${post.slug}" could not be read.`);
    else bodies.set(post.slug, body);
    const recipe = parsePostRecipe(raw, post.slug);
    if (recipe) recipes.set(post.slug, recipe);
  }
  return { index, bodies, recipes };
}

/**
 * Copies the posts', Pages' and categories' Drive photos into the site (BLOG-06, BLOG-17) and cleans each post's and Page's writing. Covers get full addresses,
 * since share previews need them; photos in the writing get site paths.
 */
export async function preparePosts({
  index,
  bodies,
  siteDir,
  siteOrigin,
  download = fetchPhoto,
}: {
  index: BlogIndex;
  bodies: ReadonlyMap<string, string>;
  siteDir: string;
  siteOrigin: string;
  download?: DownloadPhoto;
}): Promise<{ index: BlogIndex; bodies: Map<string, string> }> {
  const urls = [
    ...index.posts.map((post) => post.coverUrl),
    ...index.pages.map((page) => page.coverUrl),
    ...index.categories.map((category) => category.coverUrl),
    index.author.imageUrl,
    ...index.authors.map((author) => author.imageUrl),
    index.home.imageUrl,
    ...[...bodies.values()].flatMap(imageSources)].filter(Boolean);
  const paths = await copyBlogPhotos(urls, download, async (path, bytes) => {
    await mkdir(dirname(join(siteDir, path)), { recursive: true });
    await writeFile(join(siteDir, path), bytes);
  });
  const cover = (url: string) => {
    const path = paths.get(url);
    return path ? `${siteOrigin}${path}` : url;
  };
  return {
    index: {
      ...index,
      posts: index.posts.map((post) => ({ ...post, coverUrl: cover(post.coverUrl) })),
      pages: index.pages.map((page) => ({ ...page, coverUrl: cover(page.coverUrl) })),
      categories: index.categories.map((category) => ({ ...category, coverUrl: category.coverUrl && cover(category.coverUrl) })),
      author: { ...index.author, imageUrl: index.author.imageUrl && cover(index.author.imageUrl) },
      authors: index.authors.map((author) => ({ ...author, imageUrl: author.imageUrl && cover(author.imageUrl) })),
      home: { ...index.home, imageUrl: index.home.imageUrl && cover(index.home.imageUrl) },
    },
    bodies: new Map([...bodies].map(([slug, body]) => [slug, preparePostBody(body, (src) => paths.get(src) ?? '')])),
  };
}

const readSiteConfig = async () =>
  JSON.parse(await readFile(join(root, 'site.config.json'), 'utf8')) as { shopOrigin: string; landingHosts: string[] };

export async function buildBlog({
  siteDir,
  data,
  year,
  index = NO_POSTS,
  bodies = new Map(),
  recipes = new Map(),
}: {
  siteDir: string;
  data: StorefrontData;
  year: number;
  index?: BlogIndex;
  bodies?: ReadonlyMap<string, string>;
  recipes?: ReadonlyMap<string, PostRecipe>;
}): Promise<BlogFile[]> {
  const config = await readSiteConfig();
  const work = await mkdtemp(join(tmpdir(), 'bakedesk-blog-'));
  try {
    const { entry, styles } = await bundleRenderer(work);
    const { renderBlogPages } = (await import(pathToFileURL(entry).href)) as {
      renderBlogPages: (
        build: BlogBuild & { index: BlogIndex; bodies: ReadonlyMap<string, string>; recipes?: ReadonlyMap<string, PostRecipe> },
      ) => BlogFile[];
    };
    const script = await bundleHeaderScript(siteDir);
    const files = renderBlogPages({ data, year, styles, script, index, bodies, recipes, ...blogOrigins(config) });
    for (const file of files) {
      await mkdir(dirname(join(siteDir, file.path)), { recursive: true });
      await writeFile(join(siteDir, file.path), file.text);
    }
    // Only stylesheets and fonts go to the site; the Node bundle stays behind.
    const assets = await readdir(join(work, 'assets')).catch(() => []);
    await mkdir(join(siteDir, 'assets'), { recursive: true });
    for (const file of assets.filter((name) => !name.endsWith('.js'))) {
      await cp(join(work, 'assets', file), join(siteDir, 'assets', file));
    }
    return files;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function main() {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  if (!isFirebaseProjectId(projectId)) {
    console.log('Blog skipped: no Firebase project is set (FIREBASE_PROJECT_ID).');
    return;
  }
  const data = await fetchMenu(projectId).catch(() => null);
  // A missing menu must never stop the shop from deploying; the blog page just waits for the next deploy.
  if (!data) {
    console.warn('Blog skipped: the published menu could not be read.');
    return;
  }
  const siteDir = join(root, 'dist');
  const saved = await fetchBlog(projectId);
  const { index, bodies } = await preparePosts({ ...saved, siteDir, siteOrigin: blogOrigins(await readSiteConfig()).siteOrigin });
  const files = await buildBlog({ siteDir, data, year: new Date().getFullYear(), index, bodies, recipes: saved.recipes });
  console.log(`Blog built: ${files.length} files (pages, sitemap, feed, robots.txt and ads.txt when there's a publisher ID).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
