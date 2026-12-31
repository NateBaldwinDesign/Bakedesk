/** The people who write blog posts, each with their own About the author section (BLOG-AUTHORS-01, D-271). */
import { blogAuthorProfileSavePayload, blogDeleteAuthorPayload, type BlogListData } from '../../src/logic/blogContracts';
import { ShopError, type ShopEnv } from './Env';
import { blogPhotosInUse, checkBlogPhoto, listBlog, publishBlogCopies, readAuthors, readPosts, trashOldPhoto, withSiteUpdate } from './Blog';
import { appendRow, logLine, newId, parsePayload, updateRow } from './Table';

const GONE = 'That author is no longer saved. Refresh and try again.';

const readersSeeAuthor = (env: ShopEnv, authorId: string) => readPosts(env).some((post) => post.status === 'published' && post.authorId === authorId);

/** Trashes a photo an author no longer uses, unless something else on the blog does. Never throws: the save already worked. */
function trashAuthorPhoto(env: ShopEnv, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    if (!blogPhotosInUse(env).includes(fileId)) trashOldPhoto(env, action, fileId);
  } catch (error) {
    env.logError(`Moving an author's old photo to the trash failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** `blog.saveAuthorProfile`: adds or changes an author. The site rebuilds only when a published post is theirs. */
export function saveBlogAuthorProfile(payload: unknown, env: ShopEnv): BlogListData {
  const { author } = parsePayload(blogAuthorProfileSavePayload, payload);
  const saved = author.authorId ? readAuthors(env).find((a) => a.authorId === author.authorId) : undefined;
  if (author.imageFileId && author.imageFileId !== saved?.imageFileId) checkBlogPhoto(env, author.imageFileId);
  const { authorId, oldPhoto } = env.withLock(() => {
    const authors = readAuthors(env);
    const existing = author.authorId ? authors.find((a) => a.authorId === author.authorId) : undefined;
    if (author.authorId && !existing) throw new ShopError('NOT_FOUND', GONE);
    if (authors.some((a) => a.authorId !== author.authorId && a.name.toLowerCase() === author.name.toLowerCase())) {
      throw new ShopError('BAD_REQUEST', 'Another author already has this name.');
    }
    const now = env.now().toISOString();
    const values = { name: author.name, about: author.about, image_file_id: author.imageFileId, updated_at: now };
    if (existing) {
      updateRow(env, 'BlogAuthors', 'author_id', existing.authorId, values);
      return { authorId: existing.authorId, oldPhoto: existing.imageFileId === author.imageFileId ? '' : existing.imageFileId };
    }
    const id = newId(env, 'auth');
    appendRow(env, 'BlogAuthors', { ...values, author_id: id, created_at: now });
    return { authorId: id, oldPhoto: '' };
  });
  trashAuthorPhoto(env, 'blog.saveAuthorProfile', oldPhoto);
  if (!readersSeeAuthor(env, authorId)) return listBlog(env);
  return withSiteUpdate(env, listBlog(env), publishBlogCopies(env));
}

/**
 * `blog.deleteAuthor`: removes the author and gives their posts back to the default author. The posts' own changed
 * dates stay, because readers see them as "Updated" and the writing didn't change.
 */
export function deleteBlogAuthor(payload: unknown, env: ShopEnv): BlogListData {
  const { authorId } = parsePayload(blogDeleteAuthorPayload, payload);
  const { author, shown } = env.withLock(() => {
    const found = readAuthors(env).find((a) => a.authorId === authorId);
    if (!found) throw new ShopError('NOT_FOUND', GONE);
    const visible = readersSeeAuthor(env, authorId);
    readPosts(env)
      .filter((post) => post.authorId === authorId)
      .forEach((post) => updateRow(env, 'Posts', 'post_id', post.postId, { author_id: '' }));
    const rows = env.tabs.readRows('BlogAuthors');
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      if ((rows[index]?.author_id ?? '').trim() === authorId) env.tabs.deleteRow('BlogAuthors', index);
    }
    return { author: found, shown: visible };
  });
  logLine(env, 'info', 'blog.deleteAuthor', `Deleted the author “${author.name}”.`);
  trashAuthorPhoto(env, 'blog.deleteAuthor', author.imageFileId);
  if (!shown) return listBlog(env);
  return withSiteUpdate(env, listBlog(env), publishBlogCopies(env));
}
