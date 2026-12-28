/** Blog posts and categories (BLOG-02, D-229): the admin's list and saves, and the public copies the blog is built from. */
import { z } from 'zod';
import {
  BLOG_INDEX_PATH,
  blogCategorySavePayload,
  blogPostPath,
  blogSlugFrom,
  POST_STATUSES,
  postSavePayload,
  type BlogCategoryRecord,
  type BlogIndex,
  type BlogListData,
  type PostRecord,
  type PublicPost,
} from '../../src/logic/blogContracts';
import { dateInTimezone } from '../../src/logic/availability';
import type { LatestPost } from '../../src/logic/storefrontContracts';
import { photoUrlFor } from '../../src/logic/drive';
import { intCell, textCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache } from './Settings';
import type { DocWrite } from './FirestoreTabs';
import { appendRow, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const stamp = (env: ShopEnv) => env.now().toISOString();

/** The shop-time day of a saved time, or blank when there isn't a usable one. */
function localDay(at: string, timezone: string): string {
  const time = new Date(at);
  return at && !Number.isNaN(time.getTime()) ? dateInTimezone(time, timezone) : '';
}

/** The categories setup adds the first time it makes the tab (owner's choice, 2026-12-28). */
export const STARTER_BLOG_CATEGORIES = ['Homesteading', 'Recipes'] as const;

const categoryRow = z.object({ blog_category_id: textCell, name: textCell, slug: textCell, description: textCell, sort: intCell, updated_at: textCell });
const postRow = z.object({
  post_id: textCell,
  slug: textCell,
  title: textCell,
  excerpt: textCell,
  blog_category_id: textCell,
  status: textCell.transform((text) => ((POST_STATUSES as readonly string[]).includes(text) ? (text as PostRecord['status']) : 'draft')),
  body: z.string(),
  cover_file_id: textCell,
  cover_alt: textCell,
  published_at: textCell,
  updated_at: textCell,
});

function readCategories(env: ShopEnv): BlogCategoryRecord[] {
  const read = readTable(env, 'BlogCategories', categoryRow);
  logSkipped(env, 'blog.list', read);
  return read.rows
    .filter((row) => row.blog_category_id !== '')
    .map((row) => ({ blogCategoryId: row.blog_category_id, name: row.name, slug: row.slug, description: row.description, sort: row.sort ?? 0, updatedAt: row.updated_at }))
    .sort((a, b) => a.sort - b.sort);
}

function readPosts(env: ShopEnv): PostRecord[] {
  const read = readTable(env, 'Posts', postRow);
  logSkipped(env, 'blog.list', read);
  return read.rows
    .filter((row) => row.post_id !== '')
    .map((row) => ({
      postId: row.post_id,
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      blogCategoryId: row.blog_category_id,
      status: row.status,
      body: row.body,
      coverFileId: row.cover_file_id,
      coverAlt: row.cover_alt,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const listBlog = (env: ShopEnv): BlogListData => ({ posts: readPosts(env), categories: readCategories(env) });

/** Adds the starter categories to a brand-new BlogCategories tab. */
export function seedBlogCategories(env: ShopEnv): void {
  STARTER_BLOG_CATEGORIES.forEach((name, index) => {
    appendRow(env, 'BlogCategories', {
      blog_category_id: newId(env, 'bcat'),
      name,
      slug: blogSlugFrom(name),
      description: '',
      sort: index + 1,
      created_at: stamp(env),
      updated_at: stamp(env),
    });
  });
}

/** `base`, or `base-2`, `base-3`... whichever no one else uses. */
function freeSlug(base: string, taken: ReadonlySet<string>): string {
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

export function savePost(payload: unknown, env: ShopEnv): BlogListData {
  const { post } = parsePayload(postSavePayload, payload);
  if (post.status === 'published' && post.body.trim() === '') throw new ShopError('BAD_REQUEST', 'Add some writing before you publish this post.');
  let before: PostRecord | undefined;
  let after: PostRecord | undefined;
  env.withLock(() => {
    const posts = readPosts(env);
    before = post.postId ? posts.find((p) => p.postId === post.postId) : undefined;
    if (post.postId && !before) throw new ShopError('NOT_FOUND', 'That post is no longer saved. Refresh and try again.');
    if (post.blogCategoryId && !readCategories(env).some((c) => c.blogCategoryId === post.blogCategoryId)) {
      throw new ShopError('BAD_REQUEST', 'That category is no longer there. Pick another one.');
    }
    const taken = new Set(posts.filter((p) => p.postId !== post.postId).map((p) => p.slug));
    if (post.slug && taken.has(post.slug)) throw new ShopError('BAD_REQUEST', 'Another post already uses this web address. Try a different one.');
    const slug = post.slug || before?.slug || freeSlug(blogSlugFrom(post.title) || 'post', taken);
    const publishedAt = post.status === 'published' ? before?.publishedAt || stamp(env) : (before?.publishedAt ?? '');
    const values = {
      slug,
      title: post.title,
      excerpt: post.excerpt,
      blog_category_id: post.blogCategoryId,
      status: post.status,
      body: post.body,
      cover_alt: post.coverAlt,
      published_at: publishedAt,
      updated_at: stamp(env),
    };
    const postId = before?.postId ?? newId(env, 'post');
    if (before) updateRow(env, 'Posts', 'post_id', postId, values);
    else appendRow(env, 'Posts', { ...values, post_id: postId, cover_file_id: '', created_at: stamp(env) });
    after = readPosts(env).find((p) => p.postId === postId);
  });
  // The landing page shows the newest posts, so its menu is rebuilt (BLOG-03).
  clearStorefrontCache(env);
  if (after) publishBlogCopies(env, before, after);
  return listBlog(env);
}

export function saveBlogCategory(payload: unknown, env: ShopEnv): BlogListData {
  const { category } = parsePayload(blogCategorySavePayload, payload);
  env.withLock(() => {
    const categories = readCategories(env);
    const existing = category.blogCategoryId ? categories.find((c) => c.blogCategoryId === category.blogCategoryId) : undefined;
    if (category.blogCategoryId && !existing) throw new ShopError('NOT_FOUND', 'That category is no longer saved. Refresh and try again.');
    const others = categories.filter((c) => c.blogCategoryId !== category.blogCategoryId);
    const slug = category.slug || existing?.slug || blogSlugFrom(category.name);
    if (!slug) throw new ShopError('BAD_REQUEST', 'Use some letters or numbers in the category name.');
    if (others.some((c) => c.slug === slug || c.name.toLowerCase() === category.name.toLowerCase())) {
      throw new ShopError('BAD_REQUEST', 'Another category already has this name or web address.');
    }
    const values = { name: category.name, slug, description: category.description, updated_at: stamp(env) };
    if (existing) updateRow(env, 'BlogCategories', 'blog_category_id', existing.blogCategoryId, values);
    else {
      const sort = categories.reduce((max, c) => Math.max(max, c.sort + 1), 1);
      appendRow(env, 'BlogCategories', { ...values, blog_category_id: newId(env, 'bcat'), sort, created_at: stamp(env) });
    }
  });
  clearStorefrontCache(env);
  publishBlogCopies(env);
  return listBlog(env);
}

/** The public list: published posts newest first, with only what readers see. */
export function blogIndex(posts: readonly PostRecord[], categories: readonly BlogCategoryRecord[], timezone: string): BlogIndex {
  const slugOf = new Map(categories.map((c) => [c.blogCategoryId, c.slug]));
  return {
    categories: categories.map((c) => ({ slug: c.slug, name: c.name, description: c.description })),
    posts: posts
      .filter((p) => p.status === 'published')
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        categorySlug: slugOf.get(p.blogCategoryId) ?? '',
        coverUrl: photoUrlFor(p.coverFileId),
        coverAlt: p.coverAlt,
        publishedAt: p.publishedAt,
        publishedOn: localDay(p.publishedAt, timezone),
        updatedAt: p.updatedAt,
      })),
  };
}

/** How many of the newest posts the landing page shows (BLOG-03). */
export const LATEST_POSTS = 3;

/** The newest published posts for the landing page; none until the blog's tabs exist (BLOG-03). */
export function latestPosts(env: ShopEnv): LatestPost[] {
  let index: BlogIndex;
  try {
    index = blogIndex(readPosts(env), readCategories(env), env.timezone());
  } catch (error) {
    // A shop that hasn't run setup since the blog arrived has no blog tabs yet; its menu still works.
    if (error instanceof ShopError) return [];
    throw error;
  }
  return index.posts
    .slice(0, LATEST_POSTS)
    .map(({ slug, title, excerpt, coverUrl, coverAlt, publishedOn }) => ({ slug, title, excerpt, coverUrl, coverAlt, publishedOn }));
}

/**
 * Rewrites `blog/current`, the changed post's own copy, and removes a copy left at an old address or by unpublishing.
 * Never throws: the save already worked, and the next save writes the copies again.
 */
function publishBlogCopies(env: ShopEnv, before?: PostRecord, after?: PostRecord): void {
  try {
    const store = env.firestore();
    if (!store) return;
    const at = stamp(env);
    const writes: DocWrite[] = [{ kind: 'set', path: BLOG_INDEX_PATH, data: { data: JSON.stringify(blogIndex(readPosts(env), readCategories(env), env.timezone())), publishedAt: at } }];
    if (after?.status === 'published') {
      const copy: PublicPost = { slug: after.slug, body: after.body, updatedAt: after.updatedAt };
      writes.push({ kind: 'set', path: blogPostPath(after.slug), data: { data: JSON.stringify(copy), publishedAt: at } });
    }
    if (before?.status === 'published' && (after?.status !== 'published' || after.slug !== before.slug)) {
      writes.push({ kind: 'delete', path: blogPostPath(before.slug) });
    }
    store.commit(writes);
  } catch (error) {
    env.logError(`Saving the blog's public copy failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
