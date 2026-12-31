/** The post editor's values and wording, kept apart from the screen so they are easy to test (BLOG-05). */
import { blogSlugFrom, isScheduled, type BlogAuthorProfile, type PostKind, type PostRecord } from '../logic/blogContracts';
import { addDays, dateIn, instantIn, wallTimeIn } from '../logic/farmstand';
import { siteUpdateText, type SiteUpdate } from '../logic/siteDeploy';
import { readString, writeString } from '../storage';
import { clockTime, shortDate } from '../components/dates/formatDate';
import type { PostDraft } from './blogAdminApi';

export type PostStatus = PostRecord['status'];
/** Where a post stands for the baker: a scheduled post is a draft with a time to publish (BLOG-22). */
export type PostState = PostStatus | 'scheduled';

export const postState = (post: Pick<PostRecord, 'status' | 'publishAt'>): PostState => (isScheduled(post) ? 'scheduled' : post.status);

/** The time the shop's day and times are in: the shop script's, or this device's for an older script. */
export const shopTimezone = (timezone: string) => timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

/** "Tue, Dec 1, 9:30 AM" in the shop's time zone, for when a scheduled post publishes. */
export function scheduledWhen(publishAt: string, timezone: string): string {
  const { date, time } = wallTimeIn(new Date(publishAt), timezone);
  return `${shortDate(date)}, ${clockTime(time)}`;
}

/** The time a new schedule starts on: 9:00 AM tomorrow in the shop's time zone. */
export const DEFAULT_PUBLISH_TIME = '09:00';
export const firstPublishDay = (now: Date, timezone: string) => addDays(dateIn(now, timezone), 1);

/** What's wrong with the picked day and time, or null. The shop script checks again. */
export function scheduleProblem(values: Pick<PostFormValues, 'publishDate' | 'publishTime'>, timezone: string, now: Date): { field: 'publishDate' | 'publishTime'; message: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.publishDate)) return { field: 'publishDate', message: 'Pick a day.' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.publishTime)) return { field: 'publishTime', message: 'Pick a time.' };
  if (instantIn(values.publishDate, values.publishTime, timezone).getTime() <= now.getTime()) {
    return { field: 'publishTime', message: 'Pick a time in the future.' };
  }
  return null;
}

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
  /** Keeps ads off this post (BLOG-23). */
  noAds: boolean;
  /** The cover photo, saved with the post (BLOG-07). Blank for none. */
  coverFileId: string;
  /** Only for showing the cover in the form. */
  coverUrl: string;
  /** Publish by itself at the day and time below, in the shop's time zone (BLOG-22). */
  scheduled: boolean;
  publishDate: string;
  publishTime: string;
  /** The good whose recipe is the post's card, or blank for none (RECIPE-LINK-01). */
  recipeGoodId: string;
  /** Who wrote it, or blank for the default author (BLOG-AUTHORS-01). */
  authorId: string;
  /** A Page in the site menu (PAGES-01). */
  showInMenu: boolean;
}

/** A new post, by the author last picked on this device, or a new Page, which starts with ads off (PAGES-01). */
export const newPostValues = (kind: PostKind = 'post', authorId = ''): PostFormValues => ({
  title: '',
  blogCategoryId: '',
  excerpt: '',
  slug: '',
  status: 'draft',
  body: '',
  coverAlt: '',
  disclosure: false,
  noAds: kind === 'page',
  coverFileId: '',
  coverUrl: '',
  scheduled: false,
  publishDate: '',
  publishTime: DEFAULT_PUBLISH_TIME,
  recipeGoodId: '',
  authorId,
  showInMenu: false,
});

export const postFormValues = (post: PostRecord, timezone: string): PostFormValues => ({
  title: post.title,
  blogCategoryId: post.blogCategoryId,
  excerpt: post.excerpt,
  slug: post.slug,
  status: post.status,
  body: post.body,
  coverAlt: post.coverAlt,
  disclosure: post.disclosure,
  noAds: post.noAds,
  coverFileId: post.coverFileId,
  coverUrl: post.coverUrl,
  ...(isScheduled(post)
    ? (({ date, time }) => ({ scheduled: true, publishDate: date, publishTime: time }))(wallTimeIn(new Date(post.publishAt), timezone))
    : { scheduled: false, publishDate: '', publishTime: DEFAULT_PUBLISH_TIME }),
  recipeGoodId: post.recipeGoodId,
  authorId: post.authorId,
  showInMenu: post.showInMenu,
});

type Authors = readonly Pick<BlogAuthorProfile, 'authorId'>[] | null;

/** The author's ID while they're still one of the blog's authors, or blank for the default author (BLOG-AUTHORS-01). */
export const knownAuthor = (authors: Authors, authorId: string | null): string => authors?.find((author) => author.authorId === authorId)?.authorId ?? '';

const lastAuthorKey = (shopId: string) => `blog-last-author:${shopId}`;
/** The author a new post starts with: the last one picked on this device, if they're still there. */
export const lastAuthor = (shopId: string, authors: Authors) => knownAuthor(authors, readString(lastAuthorKey(shopId)));
export const rememberAuthor = (shopId: string, authorId: string) => writeString(lastAuthorKey(shopId), authorId);

/** What a post and a Page both send. */
const sharedDraft = (postId: string | undefined, values: PostFormValues): PostDraft => ({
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
 * `schedules` is false for a shop script older than 0.121.0, which can't schedule posts (BLOG-22); `recipes` is false
 * for one older than 0.124.0, which can't link a good's recipe (RECIPE-LINK-01); `ads` is false for one older than
 * 0.123.0, which has no No ads switch (BLOG-23). A Page (PAGES-01) needs a script from 0.126.0, has no schedule or
 * recipe, and always sends its No ads and Show in menu. `authors` is null for a script older than 0.132.0, which has no
 * authors; a picked author who's gone since is sent as the default author (BLOG-AUTHORS-01).
 */
export const postDraft = (postId: string | undefined, values: PostFormValues, schedules = true, recipes = false, ads = false, kind: PostKind = 'post', authors: Authors = null): PostDraft =>
  kind === 'page'
    ? { ...sharedDraft(postId, values), kind, noAds: values.noAds, showInMenu: values.showInMenu }
    : {
        ...sharedDraft(postId, values),
        // Publishing clears a schedule by itself; a draft sends its schedule, or null to cancel one.
        ...(schedules && values.status === 'draft' ? { publishAt: values.scheduled ? { date: values.publishDate, time: values.publishTime } : null } : {}),
        ...(recipes ? { recipeGoodId: values.recipeGoodId } : {}),
        ...(ads ? { noAds: values.noAds } : {}),
        ...(authors ? { authorId: knownAuthor(authors, values.authorId) } : {}),
      };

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
 * Switch to draft and Update. A draft set to publish later gets Publish now and Schedule (BLOG-22). The second one is
 * the main button.
 */
export function postActions(was: PostState | undefined, scheduling = false): { secondary: PostAction; primary: PostAction } {
  if (was === 'published') return { secondary: { label: 'Switch to draft', status: 'draft' }, primary: { label: 'Update', status: 'published' } };
  if (scheduling) return { secondary: { label: 'Publish now', status: 'published' }, primary: { label: 'Schedule', status: 'draft' } };
  return { secondary: { label: 'Save draft', status: 'draft' }, primary: { label: 'Publish', status: 'published' } };
}

/** The shop script needs 0.126.0 for Pages (PAGES-01). */
export const PAGES_UPDATE_TEXT = 'Update your shop script to version 0.126.0 to add pages, like Our story. The setup guide shows how.';

/** "Post" or "Page", for the editor's words (PAGES-01). */
export const kindNoun = (kind: PostKind) => (kind === 'page' ? 'Page' : 'Post');

/** The toast after a save. */
export function savedMessage(was: PostState | undefined, now: PostState, kind: PostKind = 'post'): string {
  const noun = kindNoun(kind);
  switch (now) {
    case 'published':
      return was === 'published' ? `${noun} saved` : `${noun} published`;
    case 'scheduled':
      return was === 'scheduled' ? 'Schedule saved' : `${noun} scheduled`;
    case 'draft':
      if (was === 'published') return `${noun} unpublished`;
      return was === 'scheduled' ? 'Schedule cancelled. Saved as a draft' : 'Draft saved';
  }
}

/** A toast that also says when the public blog changes, if the save changed it (BLOG-06). */
export const withSiteUpdate = (title: string, update: SiteUpdate | undefined) => (update ? `${title}. ${siteUpdateText(update)}` : title);

/** "1 post" or "3 posts". */
export const countPosts = (count: number) => `${count} ${count === 1 ? 'post' : 'posts'}`;

/** The post just saved: the list comes back newest change first. */
export const justSaved = (posts: readonly PostRecord[], postId: string | undefined) =>
  (postId ? posts.find((post) => post.postId === postId) : undefined) ?? posts[0];
