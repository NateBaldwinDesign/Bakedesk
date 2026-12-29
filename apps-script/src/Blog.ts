/** Blog posts and categories (BLOG-02, D-229): the admin's list and saves, and the public copies the blog is built from. */
import { z } from 'zod';
import {
  BLOG_INDEX_PATH,
  blogAuthorSavePayload,
  BLOG_HOME_BUTTONS_MAX,
  blogHomeButtonSchema,
  blogHomeSavePayload,
  DEFAULT_BLOG_HOME_HEADING,
  DEFAULT_FEATURED_EYEBROW,
  DEFAULT_FEATURED_HEADING,
  isHttpsUrl,
  blogCategorySavePayload,
  blogPostPath,
  blogRemoveCoverPayload,
  blogUploadCoverPayload,
  blogUploadPhotoPayload,
  blogSlugFrom,
  BLOG_HEADING_STYLES,
  CATEGORY_ICONS_MAX,
  isScheduled,
  OUR_STORY_SLUG,
  OUR_STORY_TITLE,
  POST_STATUSES,
  RESERVED_BLOG_SLUGS,
  postSavePayload,
  type BlogAuthor,
  type BlogCategoryRecord,
  type BlogFeatured,
  type BlogHome,
  type BlogHomeButton,
  type BlogHeadingStyle,
  type CategoryIcons,
  type BlogIndex,
  type BlogListData,
  type BlogPhotoData,
  type PageSummary,
  type PostRecord,
  type PublicBlogFeatured,
  type PublicPost,
} from '../../src/logic/blogContracts';
import { adsActive, blogAdsSavePayload, isAdSlotId, isPublisherId, NO_BLOG_ADS, type BlogAds } from '../../src/logic/blogAds';
import { dateInTimezone } from '../../src/logic/availability';
import { instantIn } from '../../src/logic/farmstand';
import type { BlogPageLink, LatestPost } from '../../src/logic/storefrontContracts';
import { photoUrlFor } from '../../src/logic/drive';
import { HERO_ICON_NAMES } from '../../src/logic/heroIcons';
import { postSummary } from '../../src/logic/postText';
import type { SiteUpdate } from '../../src/logic/siteDeploy';
import { boolCell, intCell, textCell } from '../../src/logic/sheetCells';
import { missingColumns, TABS } from '../../src/logic/schema';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache, putSettings, readSettings } from './Settings';
import type { DocWrite } from './FirestoreTabs';
import { appendRow, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';
import { shopFolder } from './DriveFolders';
import { recipeCards } from './BlogRecipes';
import { readGoods } from './Goods';

const stamp = (env: ShopEnv) => env.now().toISOString();

/** The shop-time day of a saved time, or blank when there isn't a usable one. */
function localDay(at: string, timezone: string): string {
  const time = new Date(at);
  return at && !Number.isNaN(time.getTime()) ? dateInTimezone(time, timezone) : '';
}

/** The categories setup adds the first time it makes the tab (owner's choice, 2026-12-28). */
export const STARTER_BLOG_CATEGORIES = ['Homesteading', 'Recipes'] as const;

/** A category's icons cell: known icon names, separated by commas; anything else is left out (BLOG-17). */
function categoryIconsOf(cell: string): CategoryIcons {
  const names = cell.split(',').map((name) => name.trim().toLowerCase());
  return names.filter((name): name is CategoryIcons[number] => (HERO_ICON_NAMES as readonly string[]).includes(name)).slice(0, CATEGORY_ICONS_MAX);
}

const headingStyleOf = (cell: string): BlogHeadingStyle => (BLOG_HEADING_STYLES as readonly string[]).includes(cell) ? (cell as BlogHeadingStyle) : 'page';

const categoryRow = z.object({
  blog_category_id: textCell,
  name: textCell,
  slug: textCell,
  description: textCell,
  sort: intCell,
  cover_file_id: textCell,
  icons: textCell.transform(categoryIconsOf),
  heading_style: textCell.transform(headingStyleOf),
  invitation: textCell,
  updated_at: textCell,
});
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
  // A mistyped cell reads as no disclosure rather than hiding the whole post.
  disclosure: textCell.transform((text) => boolCell.safeParse(text).data ?? false),
  published_at: textCell,
  publish_at: textCell,
  // The good whose recipe is the post's card (RECIPE-LINK-01). The old typed card in recipe_json is ignored (D-252).
  recipe_good_id: z.string().optional().transform((cell) => (cell ?? '').trim()),
  // Blank or mistyped reads as ads allowed (BLOG-23). Blank on older Sheets.
  no_ads: z.unknown().optional().transform((cell) => boolCell.safeParse(cell ?? '').data ?? false),
  // Blank on rows saved before pages arrived: those are posts (PAGES-01).
  kind: z.unknown().optional().transform((cell): PostRecord['kind'] => (String(cell ?? '').trim() === 'page' ? 'page' : 'post')),
  show_in_menu: z.unknown().optional().transform((cell) => boolCell.safeParse(cell ?? '').data ?? false),
  updated_at: textCell,
});

function readCategories(env: ShopEnv): BlogCategoryRecord[] {
  const read = readTable(env, 'BlogCategories', categoryRow);
  logSkipped(env, 'blog.list', read);
  return read.rows
    .filter((row) => row.blog_category_id !== '')
    .map((row) => ({
      blogCategoryId: row.blog_category_id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      sort: row.sort ?? 0,
      updatedAt: row.updated_at,
      coverFileId: row.cover_file_id,
      coverUrl: photoUrlFor(row.cover_file_id),
      icons: row.icons,
      headingStyle: row.heading_style,
      invitation: row.invitation,
    }))
    .sort((a, b) => a.sort - b.sort);
}

/** Every post and page, newest change first. */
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
      coverUrl: photoUrlFor(row.cover_file_id),
      coverAlt: row.cover_alt,
      disclosure: row.disclosure,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
      publishAt: row.publish_at,
      recipeGoodId: row.recipe_good_id,
      noAds: row.no_ads,
      kind: row.kind,
      showInMenu: row.kind === 'page' && row.show_in_menu,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const isPage = (post: Pick<PostRecord, 'kind'>) => post.kind === 'page';

export function listBlog(env: ShopEnv): BlogListData {
  const all = readPosts(env);
  return {
    posts: all.filter((post) => !isPage(post)),
    pages: all.filter(isPage),
    categories: readCategories(env),
    author: readAuthor(env),
    home: readHome(env),
    timezone: env.timezone(),
    recipeLinks: true,
    ads: readAds(env),
  };
}

/**
 * Adds the Our story page as a private draft the first time the blog admin opens (PAGES-01, D-254), in the menu and
 * with no ads. Safe to run any number of times: it's added only while no post or page uses its web address.
 */
export function ensureOurStoryPage(env: ShopEnv): void {
  const taken = () => readPosts(env).some((post) => post.slug === OUR_STORY_SLUG);
  if (taken()) return;
  env.withLock(() => {
    if (taken()) return;
    appendRow(env, 'Posts', {
      post_id: newId(env, 'post'),
      kind: 'page',
      slug: OUR_STORY_SLUG,
      title: OUR_STORY_TITLE,
      excerpt: '',
      blog_category_id: '',
      status: 'draft',
      body: '',
      cover_file_id: '',
      cover_alt: '',
      disclosure: 'FALSE',
      published_at: '',
      publish_at: '',
      recipe_good_id: '',
      no_ads: 'TRUE',
      show_in_menu: 'TRUE',
      created_at: stamp(env),
      updated_at: stamp(env),
    });
  });
}

/** The Settings > Ads page as saved (BLOG-23). */
function readAds(env: ShopEnv): BlogAds {
  const settings = readSettings(env);
  return {
    on: boolCell.safeParse(settings.blog_ads_on ?? '').data ?? false,
    publisherId: (settings.blog_ads_publisher_id ?? '').trim(),
    slotId: (settings.blog_ads_slot_id ?? '').trim(),
  };
}

/** What a post page shows for ads: only valid IDs ever reach the public copy, so a hand edit in the Sheet can't break a page. */
const publicAds = (ads: BlogAds): BlogAds => ({
  on: ads.on,
  publisherId: isPublisherId(ads.publisherId) ? ads.publisherId : '',
  slotId: isAdSlotId(ads.slotId) ? ads.slotId : '',
});

/**
 * `blog.saveAds` (BLOG-23, D-251). The site rebuilds when readers would see the change: ads turning on or off, a new
 * ID while they're on (with a post published), or a new publisher ID at all, because the site's ads.txt carries it
 * and Google checks that file before approving the site.
 */
export function saveBlogAds(payload: unknown, env: ShopEnv): BlogListData {
  const ads = parsePayload(blogAdsSavePayload, payload);
  const before = publicAds(readAds(env));
  env.withLock(() => putSettings(env, { blog_ads_on: ads.on ? 'TRUE' : 'FALSE', blog_ads_publisher_id: ads.publisherId, blog_ads_slot_id: ads.slotId }));
  const published = publishBlogCopies(env);
  const newPublisher = before.publisherId !== ads.publisherId;
  const pagesChange = adsActive(before) !== adsActive(ads) || (adsActive(ads) && (newPublisher || before.slotId !== ads.slotId));
  return withSiteUpdate(env, listBlog(env), published && (newPublisher || (pagesChange && readPosts(env).some((p) => p.status === 'published'))));
}

/** The About the author words and photo the baker saved; blank means the shop's Our story is used (BLOG-14). */
function readAuthor(env: ShopEnv): BlogAuthor {
  const settings = readSettings(env);
  const imageFileId = (settings.blog_author_image_file_id ?? '').trim();
  return { text: settings.blog_author_text ?? '', imageFileId, imageUrl: imageFileId ? photoUrlFor(imageFileId) : '' };
}

/** `blog.saveAuthor` (BLOG-14). Every published post shows the section, so the site rebuilds when any is published. */
export function saveBlogAuthor(payload: unknown, env: ShopEnv): BlogListData {
  const { text, imageFileId } = parsePayload(blogAuthorSavePayload, payload);
  const before = readAuthor(env);
  if (imageFileId && imageFileId !== before.imageFileId) checkBlogPhoto(env, imageFileId);
  env.withLock(() => putSettings(env, { blog_author_text: text, blog_author_image_file_id: imageFileId }));
  if (before.imageFileId !== imageFileId) trashOldPhoto(env, 'blog.saveAuthor', before.imageFileId);
  const published = publishBlogCopies(env);
  return withSiteUpdate(env, listBlog(env), published && readPosts(env).some((p) => p.status === 'published'));
}

/** Saved hero buttons; a cell edited by hand into something else reads as no buttons. */
function homeButtonsOf(cell: string | undefined): BlogHomeButton[] {
  let raw: unknown;
  try {
    raw = JSON.parse(cell || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => blogHomeButtonSchema.safeParse(item).data)
    .filter((button): button is BlogHomeButton => button !== undefined && (button.url === '' || isHttpsUrl(button.url)))
    .slice(0, BLOG_HOME_BUTTONS_MAX);
}

/** The blog front page's hero the baker saved (BLOG-20). Never the shop's hero: blank keeps the default heading. */
function readHome(env: ShopEnv): BlogHome {
  const settings = readSettings(env);
  const imageFileId = (settings.blog_home_image_file_id ?? '').trim();
  return {
    eyebrow: (settings.blog_home_eyebrow ?? '').trim(),
    heading: (settings.blog_home_heading ?? '').trim() || DEFAULT_BLOG_HOME_HEADING,
    text: (settings.blog_home_text ?? '').trim(),
    imageFileId,
    imageUrl: imageFileId ? photoUrlFor(imageFileId) : '',
    icons: categoryIconsOf(settings.blog_home_icons ?? ''),
    buttons: homeButtonsOf(settings.blog_home_buttons_json),
    featured: {
      postId: (settings.blog_featured_post_id ?? '').trim(),
      // A shop that hasn't saved these yet has no rows: it gets the defaults. A blank eyebrow the baker saved stays blank.
      eyebrow: (settings.blog_featured_eyebrow ?? DEFAULT_FEATURED_EYEBROW).trim(),
      heading: (settings.blog_featured_heading ?? '').trim() || DEFAULT_FEATURED_HEADING,
      text: (settings.blog_featured_text ?? '').trim(),
    },
  };
}

/** The Featured story's Settings; a post that's gone can't be picked (BLOG-27). Drafts can, and show once published. */
function featuredSettings(env: ShopEnv, featured: NonNullable<z.infer<typeof blogHomeSavePayload>['featured']>): Record<string, string> {
  if (featured.postId && !readPosts(env).some((post) => post.postId === featured.postId && !isPage(post))) {
    throw new ShopError('BAD_REQUEST', 'That post is no longer there. Pick another one.');
  }
  return {
    blog_featured_post_id: featured.postId,
    blog_featured_eyebrow: featured.eyebrow,
    blog_featured_heading: featured.heading,
    blog_featured_text: featured.text,
  };
}

/** `blog.saveHome` (BLOG-20). The front page exists once a post is published, so only then does the site rebuild. */
export function saveBlogHome(payload: unknown, env: ShopEnv): BlogListData {
  const home = parsePayload(blogHomeSavePayload, payload);
  const before = readHome(env);
  if (home.imageFileId && home.imageFileId !== before.imageFileId) checkBlogPhoto(env, home.imageFileId);
  env.withLock(() => {
    const categories = new Set(readCategories(env).map((c) => c.blogCategoryId));
    const buttons = home.buttons.map((button): BlogHomeButton => {
      const blogCategoryId = button.destination === 'category' ? button.blogCategoryId : '';
      if (blogCategoryId && !categories.has(blogCategoryId)) {
        // A button with no words isn't shown; its missing category is just dropped.
        if (button.label) throw new ShopError('BAD_REQUEST', 'That category is no longer there. Pick another one.');
        return { ...button, blogCategoryId: '' };
      }
      return { ...button, blogCategoryId, url: button.destination === 'web' ? button.url : '' };
    });
    putSettings(env, {
      blog_home_eyebrow: home.eyebrow,
      blog_home_heading: home.heading,
      blog_home_text: home.text,
      blog_home_image_file_id: home.imageFileId,
      blog_home_icons: home.icons.join(','),
      blog_home_buttons_json: JSON.stringify(buttons),
      ...(home.featured ? featuredSettings(env, home.featured) : {}),
    });
  });
  if (before.imageFileId !== home.imageFileId) trashOldPhoto(env, 'blog.saveHome', before.imageFileId);
  const published = publishBlogCopies(env);
  return withSiteUpdate(env, listBlog(env), published && readPosts(env).some((p) => p.status === 'published'));
}

const BLOG_TABS = ['BlogCategories', 'Posts'] as const;
const blogTabsReady = (env: ShopEnv) =>
  BLOG_TABS.every((tab) => {
    const headers = env.tabs.headers(tab);
    return headers !== null && missingColumns(headers, TABS[tab]).length === 0;
  });

/**
 * Adds the blog's tabs and columns when they're missing, so a shop that set up before the blog arrived works without
 * running setup by hand. Only adds; never changes what's there. A new BlogCategories tab gets the starter categories.
 */
export function ensureBlogTabs(env: ShopEnv): void {
  if (blogTabsReady(env)) return;
  env.withLock(() => {
    BLOG_TABS.forEach((tab) => {
      const headers = env.tabs.headers(tab);
      if (headers === null) {
        env.tabs.create(tab, TABS[tab]);
        if (tab === 'BlogCategories') seedBlogCategories(env);
        return;
      }
      const missing = missingColumns(headers, TABS[tab]);
      if (missing.length > 0) env.tabs.addColumns(tab, missing);
    });
  });
}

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

/**
 * The web address a save leaves: the one typed, the one saved, or one made from the title. Posts and pages share the
 * blog's addresses, so none can take another's or one the blog uses itself; Our story's never changes (PAGES-01).
 */
function slugFor(post: z.infer<typeof postSavePayload>['post'], before: PostRecord | undefined, posts: readonly PostRecord[]): string {
  if (before?.kind === 'page' && before.slug === OUR_STORY_SLUG && post.slug && post.slug !== OUR_STORY_SLUG) {
    throw new ShopError('BAD_REQUEST', 'Our story’s web address can’t change.');
  }
  const taken = new Set(posts.filter((p) => p.postId !== post.postId).map((p) => p.slug));
  if (post.slug && RESERVED_BLOG_SLUGS.includes(post.slug)) throw new ShopError('BAD_REQUEST', 'The blog uses this web address itself. Try a different one.');
  if (post.slug && taken.has(post.slug)) throw new ShopError('BAD_REQUEST', 'Another post or page already uses this web address. Try a different one.');
  RESERVED_BLOG_SLUGS.forEach((slug) => taken.add(slug));
  return post.slug || before?.slug || freeSlug(blogSlugFrom(post.title) || before?.kind || post.kind, taken);
}

/** `base`, or `base-2`, `base-3`... whichever no one else uses. */
function freeSlug(base: string, taken: ReadonlySet<string>): string {
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

export function savePost(payload: unknown, env: ShopEnv): BlogListData {
  const { post } = parsePayload(postSavePayload, payload);
  if (post.coverFileId) checkBlogPhoto(env, post.coverFileId);
  let before: PostRecord | undefined;
  let after: PostRecord | undefined;
  env.withLock(() => {
    const posts = readPosts(env);
    before = post.postId ? posts.find((p) => p.postId === post.postId) : undefined;
    if (post.postId && !before) throw new ShopError('NOT_FOUND', 'That post is no longer saved. Refresh and try again.');
    // A post never turns into a page or back (PAGES-01).
    const kind = before?.kind ?? post.kind;
    const page = kind === 'page';
    if (post.status === 'published' && post.body.trim() === '') throw new ShopError('BAD_REQUEST', `Add some writing before you publish this ${kind}.`);
    if (!page && post.recipeGoodId && !readGoods(env, 'blog.savePost').rows.some((good) => good.goodId === post.recipeGoodId && good.kind === 'good')) {
      throw new ShopError('BAD_REQUEST', 'That good isn’t in your shop anymore. Pick another recipe.');
    }
    if (!page && post.blogCategoryId && !readCategories(env).some((c) => c.blogCategoryId === post.blogCategoryId)) {
      throw new ShopError('BAD_REQUEST', 'That category is no longer there. Pick another one.');
    }
    const slug = slugFor(post, before, posts);
    const publishedAt = post.status === 'published' ? before?.publishedAt || stamp(env) : (before?.publishedAt ?? '');
    // A page has no category, recipe, disclosure or schedule (PAGES-01).
    const publishAt = page ? '' : scheduleFor(env, post, before);
    const values = {
      slug,
      title: post.title,
      excerpt: post.excerpt,
      blog_category_id: page ? '' : post.blogCategoryId,
      status: post.status,
      body: post.body,
      cover_alt: post.coverAlt,
      disclosure: post.disclosure && !page ? 'TRUE' : 'FALSE',
      ...(post.coverFileId === undefined ? {} : { cover_file_id: post.coverFileId }),
      published_at: publishedAt,
      publish_at: publishAt,
      // Left out keeps the linked recipe as it is; blank removes it (RECIPE-LINK-01).
      ...(page ? { recipe_good_id: '' } : post.recipeGoodId === undefined ? {} : { recipe_good_id: post.recipeGoodId }),
      // Left out keeps it as it is (BLOG-23, PAGES-01).
      ...(post.noAds === undefined ? {} : { no_ads: post.noAds ? 'TRUE' : 'FALSE' }),
      ...(page && post.showInMenu !== undefined ? { show_in_menu: post.showInMenu ? 'TRUE' : 'FALSE' } : {}),
      updated_at: stamp(env),
    };
    const postId = before?.postId ?? newId(env, 'post');
    if (before) updateRow(env, 'Posts', 'post_id', postId, values);
    else {
      // A new page starts with no ads and out of the menu unless the admin says otherwise.
      const starting = { cover_file_id: '', recipe_good_id: '', no_ads: page ? 'TRUE' : 'FALSE', show_in_menu: 'FALSE', kind };
      appendRow(env, 'Posts', { ...starting, ...values, post_id: postId, created_at: stamp(env) });
    }
    // The timer's note of the next scheduled time may be out of date now (BLOG-22).
    env.cache.remove(NEXT_SCHEDULED_KEY);
    after = readPosts(env).find((p) => p.postId === postId);
  });
  if (before && after && before.coverFileId !== after.coverFileId) trashOldPhoto(env, 'blog.savePost', before.coverFileId);
  // The landing page shows the newest posts, so its menu is rebuilt (BLOG-03).
  clearStorefrontCache(env);
  const published = after ? publishBlogCopies(env, [{ before, after }]) : false;
  return withSiteUpdate(env, listBlog(env), published && readersSee(before, after));
}

/**
 * The `publish_at` a save leaves (BLOG-22, D-249): blank when publishing now or cancelling with `null`, what was saved
 * when the admin leaves it out (an older admin), or the picked day and time in the shop's time zone, which must be
 * in the future. A scheduled post needs writing, the same as publishing.
 */
function scheduleFor(env: ShopEnv, post: z.infer<typeof postSavePayload>['post'], before: PostRecord | undefined): string {
  if (post.status === 'published' || post.publishAt === null) return '';
  let publishAt = before?.publishAt ?? '';
  if (post.publishAt) {
    const at = instantIn(post.publishAt.date, post.publishAt.time, env.timezone());
    if (!(at.getTime() > env.now().getTime())) throw new ShopError('BAD_REQUEST', 'Pick a time in the future to publish this post.');
    publishAt = at.toISOString();
  }
  if (publishAt && post.body.trim() === '') throw new ShopError('BAD_REQUEST', 'Add some writing before you schedule this post.');
  return publishAt;
}

/** Where the timer notes the next scheduled time, or `none`, so it reads the posts only when one could be due. */
const NEXT_SCHEDULED_KEY = 'blog-next-scheduled';
const NEXT_SCHEDULED_SECONDS = 60 * 60;

/**
 * Run by the shop script's 10-minute timer (BLOG-22, D-249): publishes every scheduled post whose time has come, dated
 * the time it was scheduled for, writes the public copies, then starts one site update for all of them. The posts
 * stay published even when the site can't update; the baker can tap Update the blog.
 */
export function publishDuePosts(env: ShopEnv): { published: number; siteUpdate?: SiteUpdate } {
  if (!blogTabsReady(env)) return { published: 0 };
  const now = env.now().getTime();
  const next = env.cache.get(NEXT_SCHEDULED_KEY);
  if (next === 'none' || (next && Date.parse(next) > now)) return { published: 0 };
  const changes = env.withLock(() => {
    const waiting = readPosts(env).filter((p) => isScheduled(p) && p.body.trim() !== '' && Number.isFinite(Date.parse(p.publishAt)));
    const due = waiting.filter((p) => Date.parse(p.publishAt) <= now);
    due.forEach((post) => {
      updateRow(env, 'Posts', 'post_id', post.postId, { status: 'published', published_at: post.publishedAt || post.publishAt, publish_at: '', updated_at: stamp(env) });
      logLine(env, 'info', 'blog.schedule', `Published “${post.title}” as scheduled.`);
    });
    const later = waiting.filter((p) => !due.includes(p)).map((p) => Date.parse(p.publishAt));
    env.cache.put(NEXT_SCHEDULED_KEY, later.length > 0 ? new Date(Math.min(...later)).toISOString() : 'none', NEXT_SCHEDULED_SECONDS);
    if (due.length === 0) return [];
    const posts = readPosts(env);
    return due.map((before) => ({ before, after: posts.find((p) => p.postId === before.postId) }));
  });
  if (changes.length === 0) return { published: 0 };
  clearStorefrontCache(env);
  if (!publishBlogCopies(env, changes)) return { published: changes.length };
  const siteUpdate = startSiteDeploy(env);
  if (siteUpdate === 'off') {
    logLine(env, 'warn', 'blog.schedule', 'Scheduled posts were published, but the blog site didn’t update: GitHub isn’t set up for this shop yet. Once it is, tap Update the blog in the blog admin’s Posts list.');
  }
  return { published: changes.length, siteUpdate };
}

/** A cover must be a photo the shop saved in the Blog folder, so a post can't show some other Drive file (BLOG-07). */
function checkBlogPhoto(env: ShopEnv, fileId: string): void {
  const folderId = env.withLock(() => shopFolder(env, 'blog'));
  if (!env.drive.fileInFolder(fileId, folderId)) {
    throw new ShopError('BAD_REQUEST', 'That cover photo isn’t in the Blog folder anymore. Add it again.');
  }
}

function readPost(env: ShopEnv, postId: string): PostRecord {
  const post = readPosts(env).find((p) => p.postId === postId);
  if (!post) throw new ShopError('NOT_FOUND', 'That post is no longer saved. Refresh and try again.');
  return post;
}

/** Moves a replaced photo to the Drive trash. Never throws: the new photo is already saved. */
function trashOldPhoto(env: ShopEnv, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    env.drive.trash(fileId);
  } catch {
    logLine(env, 'warn', action, `The old blog photo (${fileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
  }
}

const photoName = (env: ShopEnv, label: string) => `${label}-${env.now().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}.jpg`;

/** Sets a post's cover photo, saved in the Blog folder in Drive, and trashes the one it replaces (BLOG-05). */
function setCover(env: ShopEnv, action: string, postId: string, fileId: string): BlogListData {
  let before: PostRecord | undefined;
  let after: PostRecord | undefined;
  try {
    env.withLock(() => {
      before = readPost(env, postId);
      updateRow(env, 'Posts', 'post_id', postId, { cover_file_id: fileId, updated_at: stamp(env) });
      after = readPost(env, postId);
    });
  } catch (error) {
    if (fileId) env.drive.trash(fileId);
    throw error;
  }
  if (before && before.coverFileId !== fileId) trashOldPhoto(env, action, before.coverFileId);
  clearStorefrontCache(env);
  const published = after ? publishBlogCopies(env, [{ before, after }]) : false;
  return withSiteUpdate(env, listBlog(env), published && readersSee(before, after));
}

export function uploadPostCover(payload: unknown, env: ShopEnv): BlogListData {
  const { postId, image } = parsePayload(blogUploadCoverPayload, payload);
  const { folderId, slug } = env.withLock(() => ({ slug: readPost(env, postId).slug, folderId: shopFolder(env, 'blog') }));
  return setCover(env, 'blog.uploadCover', postId, env.drive.saveImage(folderId, photoName(env, `${slug}-cover`), image));
}

export function removePostCover(payload: unknown, env: ShopEnv): BlogListData {
  const { postId } = parsePayload(blogRemoveCoverPayload, payload);
  return setCover(env, 'blog.removeCover', postId, '');
}

/** Saves a photo for inside a post's writing and gives back its web address (BLOG-05). */
export function uploadPostPhoto(payload: unknown, env: ShopEnv): BlogPhotoData {
  const { image } = parsePayload(blogUploadPhotoPayload, payload);
  const folderId = env.withLock(() => shopFolder(env, 'blog'));
  const fileId = env.drive.saveImage(folderId, photoName(env, 'post-photo'), image);
  return { fileId, url: photoUrlFor(fileId) };
}

export function saveBlogCategory(payload: unknown, env: ShopEnv): BlogListData {
  const { category } = parsePayload(blogCategorySavePayload, payload);
  if (category.coverFileId) checkBlogPhoto(env, category.coverFileId);
  let replacedCover = '';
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
    const values = {
      name: category.name,
      slug,
      description: category.description,
      cover_file_id: category.coverFileId,
      icons: category.icons?.join(','),
      heading_style: category.headingStyle,
      invitation: category.invitation,
      updated_at: stamp(env),
    };
    if (existing && category.coverFileId !== undefined && existing.coverFileId !== category.coverFileId) replacedCover = existing.coverFileId;
    if (existing) updateRow(env, 'BlogCategories', 'blog_category_id', existing.blogCategoryId, values);
    else {
      const sort = categories.reduce((max, c) => Math.max(max, c.sort + 1), 1);
      appendRow(env, 'BlogCategories', { ...values, blog_category_id: newId(env, 'bcat'), sort, created_at: stamp(env) });
    }
  });
  trashOldPhoto(env, 'blog.saveCategory', replacedCover);
  clearStorefrontCache(env);
  const published = publishBlogCopies(env);
  return withSiteUpdate(env, listBlog(env), published && readPosts(env).some((p) => p.status === 'published'));
}

/** `blog.updateSite`: rebuilds the site now, for a deploy that didn't start or a change made in the Sheet (BLOG-06). */
export function updateBlogSite(env: ShopEnv): { siteUpdate: SiteUpdate } {
  return { siteUpdate: startSiteDeploy(env) };
}

/** A post change readers see: it was or is published. Drafts stay private, so they don't rebuild the site. */
const readersSee = (before?: PostRecord, after?: PostRecord) => before?.status === 'published' || after?.status === 'published';

function withSiteUpdate(env: ShopEnv, data: BlogListData, rebuild: boolean): BlogListData {
  return rebuild ? { ...data, siteUpdate: startSiteDeploy(env) } : data;
}

/**
 * The Settings the blog's pages show (BLOG-16): the shop name, the hero and Our story words and photos, the logos and
 * header, and the colors. Contact details, policies and ordering rules aren't on the blog.
 */
const BLOG_SETTINGS =
  /^(business_name|tagline|hero_(text|eyebrow|icons|logo_on|logo_shape)|logo_file_id|logo_mask|cover_file_id|about_text|about_image_file_id|header_.+|accent_color|tint_color|secondary_color|background_(light|dark)|card_contrast|exact_buttons_(light|dark))$/;

/** Whether a Settings change reaches the blog's pages. */
function blogSettingsChanged(before: Record<string, string>, after: Record<string, string>): boolean {
  return Object.keys({ ...before, ...after }).some((key) => BLOG_SETTINGS.test(key) && (before[key] ?? '').trim() !== (after[key] ?? '').trim());
}

/**
 * Runs a Settings save, then rebuilds the blog when the save changed something its pages show and a post is published
 * (BLOG-16): the blog's pages have the shop's name, story, logo and colors built in. Never fails the save.
 */
export function withShopSiteUpdate<T extends object>(env: ShopEnv, save: () => T): T & { siteUpdate?: SiteUpdate } {
  const before = readSettings(env);
  const data = save();
  try {
    if (!blogSettingsChanged(before, readSettings(env))) return data;
    if (!env.tabs.headers('Posts') || !readPosts(env).some((post) => post.status === 'published')) return data;
  } catch (error) {
    env.logError(`Checking whether the blog needs updating failed: ${error instanceof Error ? error.message : String(error)}`);
    return data;
  }
  return { ...data, siteUpdate: startSiteDeploy(env) };
}

/** Each published post that links a good's recipe, with its card as JSON, so a goods save can tell what changed. */
function linkedCards(env: ShopEnv): { post: PostRecord; card: string }[] {
  if (!blogTabsReady(env)) return [];
  const linked = readPosts(env).filter((post) => post.status === 'published' && post.recipeGoodId !== '');
  if (linked.length === 0) return [];
  const cardFor = recipeCards(env, 'blog.publish');
  return linked.map((post) => ({ post, card: JSON.stringify(cardFor(post.recipeGoodId)) }));
}

/**
 * Runs a goods save, then rewrites the public copy of each published post whose recipe card the save changed and
 * rebuilds the blog (RECIPE-LINK-01, D-252), so a post's card always matches its good. Never fails the save.
 */
export function withRecipeSiteUpdate<T extends object>(env: ShopEnv, save: () => T): T & { siteUpdate?: SiteUpdate } {
  let before: { post: PostRecord; card: string }[] = [];
  try {
    before = linkedCards(env);
  } catch (error) {
    env.logError(`Checking the blog's recipe cards failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const data = save();
  if (before.length === 0) return data;
  try {
    const after = new Map(linkedCards(env).map(({ post, card }) => [post.postId, card]));
    const changed = before.filter(({ post, card }) => after.has(post.postId) && after.get(post.postId) !== card).map(({ post }) => ({ before: post, after: post }));
    if (changed.length === 0 || !publishBlogCopies(env, changed)) return data;
  } catch (error) {
    env.logError(`Updating the blog's recipe cards failed: ${error instanceof Error ? error.message : String(error)}`);
    return data;
  }
  return { ...data, siteUpdate: startSiteDeploy(env) };
}

/** Never throws: the save already worked, and the baker can try again with Update the blog. */
function startSiteDeploy(env: ShopEnv): SiteUpdate {
  try {
    return env.startSiteDeploy();
  } catch (error) {
    env.logError(`Starting the blog update failed: ${error instanceof Error ? error.message : String(error)}`);
    return 'failed';
  }
}

/** The Featured story for readers: only while its post is published, by the post's address name (BLOG-27). */
function publicFeatured(posts: readonly PostRecord[], featured: BlogFeatured | undefined): PublicBlogFeatured | null {
  const post = featured?.postId ? posts.find((p) => p.postId === featured.postId && p.status === 'published' && !isPage(p)) : undefined;
  if (!featured || !post) return null;
  return { slug: post.slug, eyebrow: featured.eyebrow, heading: featured.heading || DEFAULT_FEATURED_HEADING, text: featured.text };
}

/** The public list: published posts newest first, with only what readers see. */
export function blogIndex(
  posts: readonly PostRecord[],
  categories: readonly BlogCategoryRecord[],
  timezone: string,
  author: Pick<BlogAuthor, 'text' | 'imageUrl'> = { text: '', imageUrl: '' },
  home?: BlogHome,
  ads?: BlogAds,
): BlogIndex {
  const slugOf = new Map(categories.map((c) => [c.blogCategoryId, c.slug]));
  return {
    author: { text: author.text, imageUrl: author.imageUrl },
    home: {
      eyebrow: home?.eyebrow ?? '',
      heading: home?.heading || DEFAULT_BLOG_HOME_HEADING,
      text: home?.text ?? '',
      imageUrl: home?.imageUrl ?? '',
      icons: [...(home?.icons ?? [])],
      // Readers get a category's address name; a button whose category is gone, or that has no words, is left out.
      buttons: (home?.buttons ?? []).flatMap(({ label, destination, blogCategoryId, url }) => {
        const categorySlug = destination === 'category' ? slugOf.get(blogCategoryId) : '';
        if (!label || categorySlug === undefined) return [];
        return [{ label, destination, categorySlug, url: destination === 'web' ? url : '' }];
      }),
      featured: publicFeatured(posts, home?.featured),
    },
    ads: publicAds(ads ?? NO_BLOG_ADS),
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      description: c.description,
      coverUrl: photoUrlFor(c.coverFileId),
      icons: [...c.icons],
      headingStyle: c.headingStyle,
      invitation: c.invitation,
    })),
    pages: publicPages(posts),
    posts: posts
      .filter((p) => p.status === 'published' && !isPage(p))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        summary: postSummary(p.body),
        categorySlug: slugOf.get(p.blogCategoryId) ?? '',
        coverUrl: photoUrlFor(p.coverFileId),
        coverAlt: p.coverAlt,
        disclosure: p.disclosure,
        noAds: p.noAds,
        publishedAt: p.publishedAt,
        publishedOn: localDay(p.publishedAt, timezone),
        updatedAt: p.updatedAt,
      })),
  };
}

/** Published pages for readers, first published first, so the menu keeps its order (PAGES-01). */
function publicPages(posts: readonly PostRecord[]): PageSummary[] {
  return posts
    .filter((p) => p.status === 'published' && isPage(p))
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      summary: postSummary(p.body),
      coverUrl: photoUrlFor(p.coverFileId),
      coverAlt: p.coverAlt,
      noAds: p.noAds,
      showInMenu: p.showInMenu,
      updatedAt: p.updatedAt,
    }));
}

/** How many of the newest posts the landing page shows (BLOG-03). */
export const LATEST_POSTS = 3;

/**
 * What the shop's pages show of the blog: the newest published posts for the landing page (BLOG-03), and the published
 * pages for the site menu and Read our full story (PAGES-01). None until the blog's tabs exist.
 */
export function storefrontBlog(env: ShopEnv): { blogLatest: LatestPost[]; blogPages: BlogPageLink[] } {
  let index: BlogIndex;
  try {
    index = blogIndex(readPosts(env), readCategories(env), env.timezone());
  } catch (error) {
    // A shop that hasn't run setup since the blog arrived has no blog tabs yet; its menu still works.
    if (error instanceof ShopError) return { blogLatest: [], blogPages: [] };
    throw error;
  }
  return { blogLatest: latestOf(index), blogPages: index.pages.map(({ slug, title, showInMenu }) => ({ slug, title, inMenu: showInMenu })) };
}

function latestOf(index: BlogIndex): LatestPost[] {
  const names = new Map(index.categories.map((category) => [category.slug, category.name]));
  return index.posts.slice(0, LATEST_POSTS).map(({ slug, title, excerpt, summary, coverUrl, coverAlt, publishedOn, categorySlug }) => {
    const categoryName = names.get(categorySlug);
    // The landing page's cards name their category (BLOG-29); a post without one simply leaves it out.
    return { slug, title, excerpt: excerpt || summary, coverUrl, coverAlt, publishedOn, ...(categoryName ? { categoryName } : {}) };
  });
}

/** One post's change: how it was, and how it is now. */
type PostChange = { before?: PostRecord | undefined; after?: PostRecord | undefined };

/**
 * Rewrites `blog/current`, each changed post's own copy, and removes a copy left at an old address or by unpublishing.
 * Never throws: the save already worked, and the next save writes the copies again. True when the copies were written.
 */
function publishBlogCopies(env: ShopEnv, changes: readonly PostChange[] = []): boolean {
  try {
    const store = env.firestore();
    if (!store) return false;
    const at = stamp(env);
    const cardFor = recipeCards(env, 'blog.publish');
    const writes: DocWrite[] = [{ kind: 'set', path: BLOG_INDEX_PATH, data: { data: JSON.stringify(blogIndex(readPosts(env), readCategories(env), env.timezone(), readAuthor(env), readHome(env), readAds(env))), publishedAt: at } }];
    changes.forEach(({ before, after }) => {
      if (after?.status === 'published') {
        const copy: PublicPost = { slug: after.slug, body: after.body, updatedAt: after.updatedAt, recipe: after.recipeGoodId ? cardFor(after.recipeGoodId) : null };
        writes.push({ kind: 'set', path: blogPostPath(after.slug), data: { data: JSON.stringify(copy), publishedAt: at } });
      }
      if (before?.status === 'published' && (after?.status !== 'published' || after.slug !== before.slug)) {
        writes.push({ kind: 'delete', path: blogPostPath(before.slug) });
      }
    });
    store.commit(writes);
    return true;
  } catch (error) {
    env.logError(`Saving the blog's public copy failed: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}
