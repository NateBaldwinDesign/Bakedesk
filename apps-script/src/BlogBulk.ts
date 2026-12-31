/** Changing or deleting several blog posts at once (BLOG-BULK-01, D-266). */
import {
  blogBulkUpdatePayload,
  blogDeletePostsPayload,
  isScheduled,
  OUR_STORY_SLUG,
  type BlogBulkChange,
  type BlogBulkData,
  type PostRecord,
} from '../../src/logic/blogContracts';
import { photoIdsIn } from '../../src/logic/drive';
import { instantIn } from '../../src/logic/farmstand';
import { ShopError, type ShopEnv } from './Env';
import { listBlog, NEXT_SCHEDULED_KEY, publishBlogCopies, readCategories, readersSee, readPosts, trashOldPhoto, withSiteUpdate, type PostChange } from './Blog';
import { shopFolder } from './DriveFolders';
import { clearStorefrontCache, putSettings, readSettings } from './Settings';
import { logLine, parsePayload, updateRow } from './Table';

type Skipped = BlogBulkData['skipped'];
const GONE = 'It’s no longer in the Sheet.';

/** Why this post can't take the change, or null when it can. */
function cannot(post: PostRecord, to: BlogBulkChange['to']): string | null {
  if (post.kind === 'page') return 'Pages can’t be changed in bulk. Open the page instead.';
  switch (to) {
    case 'published':
      if (post.status === 'published') return 'It’s already published.';
      return post.body.trim() === '' ? 'Add some writing before you publish it.' : null;
    case 'scheduled':
      if (post.status === 'published') return 'It’s already published. Set it as a draft first.';
      return post.body.trim() === '' ? 'Add some writing before you schedule it.' : null;
    case 'draft':
      return post.status === 'draft' && !isScheduled(post) ? 'It’s already a draft.' : null;
  }
}

/** Clears what depends on the posts, rewrites the public copies, and starts one site update for all of them. */
function finish(env: ShopEnv, changes: readonly PostChange[], changed: string[], skipped: Skipped): BlogBulkData {
  if (changed.length === 0) return { ...listBlog(env), changed, skipped };
  clearStorefrontCache(env);
  const written = publishBlogCopies(env, changes);
  const rebuild = written && changes.some(({ before, after }) => readersSee(before, after));
  return { ...withSiteUpdate(env, listBlog(env), rebuild), changed, skipped };
}

/** `blog.bulkUpdatePosts`: publishes, schedules or unpublishes several posts. One that can't change is skipped with the reason. */
export function bulkUpdatePosts(payload: unknown, env: ShopEnv): BlogBulkData {
  const { postIds, change } = parsePayload(blogBulkUpdatePayload, payload);
  let publishAt = '';
  if (change.to === 'scheduled') {
    const at = instantIn(change.publishAt.date, change.publishAt.time, env.timezone());
    if (!(at.getTime() > env.now().getTime())) throw new ShopError('BAD_REQUEST', 'Pick a time in the future to publish these posts.');
    publishAt = at.toISOString();
  }
  const changed: string[] = [];
  const skipped: Skipped = [];
  const changes = env.withLock(() => {
    const posts = readPosts(env);
    const now = env.now().toISOString();
    for (const postId of new Set(postIds)) {
      const post = posts.find((p) => p.postId === postId);
      const reason = post ? cannot(post, change.to) : GONE;
      if (!post || reason !== null) {
        skipped.push({ postId, title: post?.title ?? '', reason: reason ?? GONE });
        continue;
      }
      const publishing = change.to === 'published';
      updateRow(env, 'Posts', 'post_id', postId, {
        status: publishing ? 'published' : 'draft',
        // The first published day stays, like saving in the editor.
        ...(publishing ? { published_at: post.publishedAt || now } : {}),
        publish_at: publishAt,
        updated_at: now,
      });
      changed.push(postId);
    }
    if (changed.length === 0) return [];
    env.cache.remove(NEXT_SCHEDULED_KEY);
    const after = readPosts(env);
    return changed.map((postId) => ({ before: posts.find((p) => p.postId === postId), after: after.find((p) => p.postId === postId) }));
  });
  return finish(env, changes, changed, skipped);
}

/** `blog.deletePosts`: deletes posts and pages for good, and moves the photos only they used to the Drive trash. */
export function deletePosts(payload: unknown, env: ShopEnv): BlogBulkData {
  const ids = new Set(parsePayload(blogDeletePostsPayload, payload).postIds);
  const skipped: Skipped = [];
  const deleted = env.withLock(() => {
    const posts = readPosts(env);
    const going: PostRecord[] = [];
    for (const postId of ids) {
      const post = posts.find((p) => p.postId === postId);
      if (!post) skipped.push({ postId, title: '', reason: GONE });
      else if (post.kind === 'page' && post.slug === OUR_STORY_SLUG) {
        skipped.push({ postId, title: post.title, reason: 'Our story is always there. Set it as a draft to hide it.' });
      } else going.push(post);
    }
    if (going.length === 0) return going;
    const goingIds = new Set(going.map((post) => post.postId));
    const rows = env.tabs.readRows('Posts');
    // Last first, so the row numbers stay right.
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      if (goingIds.has((rows[index]?.post_id ?? '').trim())) env.tabs.deleteRow('Posts', index);
    }
    // The Home page can't feature a post that's gone.
    if (goingIds.has((readSettings(env).blog_featured_post_id ?? '').trim())) putSettings(env, { blog_featured_post_id: '' });
    env.cache.remove(NEXT_SCHEDULED_KEY);
    return going;
  });
  deleted.forEach((post) => logLine(env, 'info', 'blog.deletePosts', `Deleted the ${post.kind} “${post.title}”.`));
  const data = finish(env, deleted.map((before) => ({ before })), deleted.map((post) => post.postId), skipped);
  trashUnusedPhotos(env, deleted);
  return data;
}

/**
 * Trashes the deleted posts' covers and the photos in their writing, but only photos in the Blog folder that nothing
 * else on the blog uses. Never throws: the posts are already gone.
 */
function trashUnusedPhotos(env: ShopEnv, deleted: readonly PostRecord[]): void {
  const photos = new Set(deleted.flatMap((post) => [post.coverFileId, ...photoIdsIn(post.body)]).filter(Boolean));
  if (photos.size === 0) return;
  try {
    const inUse = [
      ...readPosts(env).flatMap((post) => [post.coverFileId, post.body]),
      ...readCategories(env).map((category) => category.coverFileId),
      ...Object.values(readSettings(env)),
    ].join('\n');
    const folderId = env.withLock(() => shopFolder(env, 'blog'));
    photos.forEach((fileId) => {
      if (!inUse.includes(fileId) && env.drive.fileInFolder(fileId, folderId)) trashOldPhoto(env, 'blog.deletePosts', fileId);
    });
  } catch (error) {
    env.logError(`Moving deleted posts' photos to the trash failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
