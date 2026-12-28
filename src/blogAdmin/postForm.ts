/** The post editor's values and wording, kept apart from the screen so they are easy to test (BLOG-05). */
import type { PostRecord } from '../logic/blogContracts';
import { siteUpdateText, type SiteUpdate } from '../logic/siteDeploy';
import type { PostDraft } from './blogAdminApi';

export type PostStatus = PostRecord['status'];

export interface PostFormValues {
  title: string;
  blogCategoryId: string;
  excerpt: string;
  slug: string;
  status: PostStatus;
  body: string;
  coverAlt: string;
}

export const newPostValues = (): PostFormValues => ({ title: '', blogCategoryId: '', excerpt: '', slug: '', status: 'draft', body: '', coverAlt: '' });

export const postFormValues = (post: PostRecord): PostFormValues => ({
  title: post.title,
  blogCategoryId: post.blogCategoryId,
  excerpt: post.excerpt,
  slug: post.slug,
  status: post.status,
  body: post.body,
  coverAlt: post.coverAlt,
});

export const postDraft = (postId: string | undefined, values: PostFormValues): PostDraft => ({
  ...(postId ? { postId } : {}),
  title: values.title.trim(),
  slug: values.slug.trim().toLowerCase(),
  excerpt: values.excerpt.trim(),
  blogCategoryId: values.blogCategoryId,
  status: values.status,
  body: emptyBody(values.body) ? '' : values.body,
  coverAlt: values.coverAlt.trim(),
});

/** The editor leaves an empty paragraph behind when everything is deleted. */
export const emptyBody = (html: string) => html.replace(/<p>\s*<\/p>/g, '').trim() === '';

/** The Save button says what will happen: saving a draft, publishing, taking a post down or saving its changes. */
export function saveLabel(was: PostStatus | undefined, now: PostStatus): string {
  if (now === 'published') return was === 'published' ? 'Save changes' : 'Publish';
  return was === 'published' ? 'Unpublish' : 'Save draft';
}

/** The toast after a save. */
export function savedMessage(was: PostStatus | undefined, now: PostStatus): string {
  if (now === 'published') return was === 'published' ? 'Post saved' : 'Post published';
  return was === 'published' ? 'Post unpublished' : 'Draft saved';
}

/** A toast that also says when the public blog changes, if the save changed it (BLOG-06). */
export const withSiteUpdate = (title: string, update: SiteUpdate | undefined) => (update ? `${title}. ${siteUpdateText(update)}` : title);

/** The post just saved: the list comes back newest change first. */
export const justSaved = (posts: readonly PostRecord[], postId: string | undefined) =>
  (postId ? posts.find((post) => post.postId === postId) : undefined) ?? posts[0];
