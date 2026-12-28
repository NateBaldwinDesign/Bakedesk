/** The post editor's values and wording, kept apart from the screen so they are easy to test (BLOG-05). */
import { blogSlugFrom, type PostRecord } from '../logic/blogContracts';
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
  /** Shows the affiliate disclosure on the post (BLOG-10). */
  disclosure: boolean;
  /** The cover photo, saved with the post (BLOG-07). Blank for none. */
  coverFileId: string;
  /** Only for showing the cover in the form. */
  coverUrl: string;
}

export const newPostValues = (): PostFormValues => ({
  title: '',
  blogCategoryId: '',
  excerpt: '',
  slug: '',
  status: 'draft',
  body: '',
  coverAlt: '',
  disclosure: false,
  coverFileId: '',
  coverUrl: '',
});

export const postFormValues = (post: PostRecord): PostFormValues => ({
  title: post.title,
  blogCategoryId: post.blogCategoryId,
  excerpt: post.excerpt,
  slug: post.slug,
  status: post.status,
  body: post.body,
  coverAlt: post.coverAlt,
  disclosure: post.disclosure,
  coverFileId: post.coverFileId,
  coverUrl: post.coverUrl,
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
  disclosure: values.disclosure,
  coverFileId: values.coverFileId,
});

/**
 * The web address follows the title while it still matches it, but never once the post has been published,
 * because changing it then breaks links people already have.
 */
export const slugFollowsTitle = (values: Pick<PostFormValues, 'title' | 'slug'>, published: boolean) =>
  !published && (values.slug.trim() === '' || values.slug.trim() === blogSlugFrom(values.title));

/** True when the baker has typed a web address that no longer matches the title. */
export const slugDiffers = (values: Pick<PostFormValues, 'title' | 'slug'>) =>
  values.slug.trim() !== '' && values.title.trim() !== '' && values.slug.trim().toLowerCase() !== blogSlugFrom(values.title);

/** The editor leaves an empty paragraph behind when everything is deleted. */
export const emptyBody = (html: string) => html.replace(/<p>\s*<\/p>/g, '').trim() === '';

export interface PostAction {
  label: string;
  status: PostStatus;
}

/**
 * The editor's two buttons, like WordPress (BLOG-07). A draft gets Save draft and Publish; a published post gets
 * Switch to draft and Update. The second one is the main button.
 */
export function postActions(was: PostStatus | undefined): { secondary: PostAction; primary: PostAction } {
  return was === 'published'
    ? { secondary: { label: 'Switch to draft', status: 'draft' }, primary: { label: 'Update', status: 'published' } }
    : { secondary: { label: 'Save draft', status: 'draft' }, primary: { label: 'Publish', status: 'published' } };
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
