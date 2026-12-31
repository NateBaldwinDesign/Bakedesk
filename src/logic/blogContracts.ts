/**
 * Blog posts and categories (BLOG-02, D-229): the admin's requests and replies, and the public copies the blog build
 * reads. Posts and categories are shop tabs (main copy in Firestore, backed up to the Sheet). Published posts are also
 * written to `blog/current` (the list) and `blogPosts/{slug}` (one post), which anyone may read.
 */
import { z } from 'zod';
import { SITE_UPDATES } from './siteDeploy';
import { slugWords } from './drops';
import { base64Length, JPEG_BASE64 } from './drive';
import { MAX_PHOTO_BYTES } from './contracts';
import { isFirebaseProjectId } from './publishedMenu';
import { heroIconNameSchema } from './heroIcons';
import { isHttpsUrl } from './webAddress';
import { postRecipeSchema } from './postRecipe';
import { blogAdsSchema, NO_BLOG_ADS } from './blogAds';

export const POST_STATUSES = ['draft', 'published'] as const;
/**
 * A post goes in the blog's lists; a page (PAGES-01, D-254) is a standalone piece like Our story: no date, category or
 * recipe, not in the lists or the RSS feed, and it can show in the site menu.
 */
export const POST_KINDS = ['post', 'page'] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** The Our story page every blog starts with (PAGES-01, D-254). Its web address never changes. */
export const OUR_STORY_SLUG = 'our-story';
export const OUR_STORY_TITLE = 'Our story';
/** Web addresses the blog uses itself, so no post or page can take them (PAGES-01). */
export const RESERVED_BLOG_SLUGS: readonly string[] = ['about', 'privacy', 'category'];
export type PostStatus = (typeof POST_STATUSES)[number];

/** Limits that keep every post inside one Sheet cell (50,000 characters) for the backup. */
export const BLOG_LIMITS = { title: 150, excerpt: 300, body: 45_000, slug: 80, categoryName: 60, description: 300, coverAlt: 200, authorName: 80, authorText: 1500, invitation: 140,
  homeEyebrow: 60, homeHeading: 120, homeText: 600, buttonLabel: 40, buttonUrl: 500 } as const;

/** Lowercase letters, numbers and single dashes: the part of the address after `/blog/`. */
export const BLOG_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isBlogSlug = (text: string): boolean => text.length <= BLOG_LIMITS.slug && BLOG_SLUG.test(text);

/** A short address name made from a title: `Sourdough Starter, Day 1!` → `sourdough-starter-day-1`. */
export const blogSlugFrom = (title: string): string => slugWords(title, BLOG_LIMITS.slug);

const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .max(BLOG_LIMITS.slug, `Keep the web address under ${BLOG_LIMITS.slug} characters.`)
  .refine((slug) => slug === '' || BLOG_SLUG.test(slug), 'Use only letters, numbers and dashes in the web address.');

/* ---------- Admin ---------- */

/**
 * How a category page's heading looks (BLOG-17): on the page's own background, or on a dark version of the accent
 * color with dark-mode text, whatever the reader's color mode.
 */
export const BLOG_HEADING_STYLES = ['page', 'darkAccent'] as const;
export type BlogHeadingStyle = (typeof BLOG_HEADING_STYLES)[number];

/** A category's icons (BLOG-17): up to three from the hero icon list, shown in an arc in its page's heading. */
export const CATEGORY_ICONS_MAX = 3;
const categoryIconsSchema = z.array(heroIconNameSchema).max(CATEGORY_ICONS_MAX, `Pick up to ${CATEGORY_ICONS_MAX} icons.`);
export type CategoryIcons = z.infer<typeof categoryIconsSchema>;

export const blogCategorySchema = z.object({
  blogCategoryId: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  sort: z.number().int(),
  updatedAt: z.string(),
  /** The cover photo for the category's card on the blog's front page, or blank (BLOG-17). Older scripts send none. */
  coverFileId: z.string().default(''),
  coverUrl: z.string().default(''),
  icons: categoryIconsSchema.default([]),
  headingStyle: z.enum(BLOG_HEADING_STYLES).default('page'),
  /** A short line inviting readers in, on its card and page (BLOG-28). Older scripts send none. */
  invitation: z.string().default(''),
});
export type BlogCategoryRecord = z.infer<typeof blogCategorySchema>;

export const postSchema = z.object({
  postId: z.string(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  blogCategoryId: z.string(),
  status: z.enum(POST_STATUSES),
  body: z.string(),
  coverFileId: z.string(),
  coverAlt: z.string(),
  /** Shows the affiliate disclosure at the top of the post (BLOG-10). */
  disclosure: z.boolean().default(false),
  publishedAt: z.string(),
  updatedAt: z.string(),
  /** The cover's web address, or blank (BLOG-05). */
  coverUrl: z.string().default(''),
  /**
   * When a draft publishes by itself, as an ISO time, or blank when it isn't scheduled (BLOG-22, D-249). A scheduled
   * post stays a draft, so it stays private until the shop script's timer publishes it. Older scripts send none.
   */
  publishAt: z.string().default(''),
  /**
   * The good whose recipe is the post's recipe card, or blank for none (RECIPE-LINK-01, D-252). The card is built from
   * the good each time the public copy is written. Older scripts send none.
   */
  recipeGoodId: z.string().default(''),
  /** Shows no ads on this post, even when the blog's ads are on (BLOG-23). */
  noAds: z.boolean().default(false),
  /** A post or a page (PAGES-01). Older scripts send none: everything was a post. */
  kind: z.enum(POST_KINDS).default('post'),
  /** A page that shows in the site menu once it's published (PAGES-01). Always false for a post. */
  showInMenu: z.boolean().default(false),
  /** Who wrote the post, or blank for the default author (BLOG-AUTHORS-01). Always blank for a page. Older scripts send none. */
  authorId: z.string().default(''),
});
export type PostRecord = z.infer<typeof postSchema>;

/**
 * The About the author section under each post (BLOG-14). Blank text or photo means the shop's Our story text or
 * photo is used instead.
 */
export const blogAuthorSchema = z.object({ text: z.string(), imageFileId: z.string(), imageUrl: z.string() });
export type BlogAuthor = z.infer<typeof blogAuthorSchema>;
export const NO_BLOG_AUTHOR: BlogAuthor = { text: '', imageFileId: '', imageUrl: '' };

/** One person who writes posts, with their own About the author section (BLOG-AUTHORS-01, D-271). */
export const blogAuthorProfileSchema = z.object({
  authorId: z.string(),
  name: z.string(),
  about: z.string(),
  imageFileId: z.string(),
  imageUrl: z.string(),
  updatedAt: z.string(),
});
export type BlogAuthorProfile = z.infer<typeof blogAuthorProfileSchema>;

/**
 * The blog front page's hero (BLOG-20, D-242): its own words, photo, icons and buttons, never the shop's hero. A button
 * goes to one of the blog's categories, the newest posts on the front page, the shop, or any `https://` address.
 */
export const BLOG_HOME_DESTINATIONS = ['category', 'latest', 'shop', 'web'] as const;
export type BlogHomeDestination = (typeof BLOG_HOME_DESTINATIONS)[number];
export const BLOG_HOME_BUTTONS_MAX = 2;
/** The hero's background (HOME-BG-01): the page's own, or the light accent tint the blog's post and page headings use. */
export const BLOG_HOME_BACKGROUNDS = ['plain', 'accent'] as const;
export type BlogHomeBackground = (typeof BLOG_HOME_BACKGROUNDS)[number];
export const DEFAULT_BLOG_HOME_HEADING = 'From the farm';
/** The Featured story section's words until the baker changes them (BLOG-27). */
export const DEFAULT_FEATURED_EYEBROW = 'Start here';
export const DEFAULT_FEATURED_HEADING = 'A good place to begin';

export { isHttpsUrl };

export const blogHomeButtonSchema = z.object({
  label: z.string(),
  destination: z.enum(BLOG_HOME_DESTINATIONS),
  blogCategoryId: z.string().default(''),
  url: z.string().default(''),
});
export type BlogHomeButton = z.infer<typeof blogHomeButtonSchema>;

/** The Featured story section (BLOG-27): one post, by its ID, introduced by its own eyebrow, heading and words. */
export const blogFeaturedSchema = z.object({ postId: z.string(), eyebrow: z.string(), heading: z.string(), text: z.string() });
export type BlogFeatured = z.infer<typeof blogFeaturedSchema>;
export const NO_BLOG_FEATURED: BlogFeatured = { postId: '', eyebrow: DEFAULT_FEATURED_EYEBROW, heading: DEFAULT_FEATURED_HEADING, text: '' };

export const blogHomeSchema = z.object({
  eyebrow: z.string(),
  heading: z.string(),
  text: z.string(),
  imageFileId: z.string(),
  imageUrl: z.string(),
  icons: categoryIconsSchema,
  buttons: z.array(blogHomeButtonSchema).max(BLOG_HOME_BUTTONS_MAX),
  /** Scripts older than 0.120.0 don't send it. */
  featured: blogFeaturedSchema.default(NO_BLOG_FEATURED),
  /** Scripts older than 0.127.0 don't send it. */
  background: z.enum(BLOG_HOME_BACKGROUNDS).default('plain'),
});
export type BlogHome = z.infer<typeof blogHomeSchema>;
export const NO_BLOG_HOME: BlogHome = { eyebrow: '', heading: DEFAULT_BLOG_HOME_HEADING, text: '', imageFileId: '', imageUrl: '', icons: [], buttons: [], featured: NO_BLOG_FEATURED, background: 'plain' };

export const siteUpdateSchema = z.enum(SITE_UPDATES);
/** `siteUpdate` is there only when the save changed what readers see (BLOG-06). */
export const blogListDataSchema = z.object({
  posts: z.array(postSchema),
  categories: z.array(blogCategorySchema),
  /** Scripts older than 0.116.0 don't send it. */
  author: blogAuthorSchema.default(NO_BLOG_AUTHOR),
  /** Scripts older than 0.119.0 don't send it. */
  home: blogHomeSchema.default(NO_BLOG_HOME),
  siteUpdate: siteUpdateSchema.optional(),
  /** The shop's time zone, for scheduling posts (BLOG-22). Scripts older than 0.121.0 send none, so Schedule hides. */
  timezone: z.string().default(''),
  /** True when the shop script can link a post to a good's recipe (RECIPE-LINK-01). Scripts older than 0.124.0 send none, so the picker hides. */
  recipeLinks: z.boolean().default(false),
  /** The Settings > Ads page (BLOG-23, D-251). Scripts older than 0.123.0 send none, so Ads and No ads hide. */
  ads: blogAdsSchema.nullable().default(null),
  /**
   * The blog's pages, like Our story (PAGES-01, D-254), newest change first. `posts` holds only posts. Scripts older
   * than 0.126.0 send none, so Pages hides.
   */
  pages: z.array(postSchema).nullable().default(null),
  /** The blog's authors by name (BLOG-AUTHORS-01). Scripts older than 0.132.0 send none, so Authors and the picker hide. */
  authors: z.array(blogAuthorProfileSchema).nullable().default(null),
});
export type BlogListData = z.infer<typeof blogListDataSchema>;

/** A day and a time of day (24-hour `HH:MM`) in the shop's time zone, when a scheduled post publishes (BLOG-22). */
export const postScheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day.'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time.'),
});
export type PostSchedule = z.infer<typeof postScheduleSchema>;

/** True when the post is a draft waiting for the timer to publish it (BLOG-22). */
export function isScheduled(post: Pick<PostRecord, 'status' | 'publishAt'>): boolean {
  return post.status === 'draft' && post.publishAt !== '';
}

/** Leave out `postId` to start a post; include it to change one. A blank web address is made from the title. */
export const postSavePayload = z.object({
  post: z.object({
    postId: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1, 'Add a title.').max(BLOG_LIMITS.title, `Keep the title under ${BLOG_LIMITS.title} characters.`),
    slug: slugField.default(''),
    excerpt: z.string().trim().max(BLOG_LIMITS.excerpt, `Keep the summary under ${BLOG_LIMITS.excerpt} characters.`).default(''),
    blogCategoryId: z.string().trim().default(''),
    status: z.enum(POST_STATUSES).default('draft'),
    body: z.string().max(BLOG_LIMITS.body, 'This post is too long to save. Split it into two posts.').default(''),
    coverAlt: z.string().trim().max(BLOG_LIMITS.coverAlt, `Keep the photo description under ${BLOG_LIMITS.coverAlt} characters.`).default(''),
    disclosure: z.boolean().default(false),
    /** A photo from `blog.uploadPhoto` to use as the cover, or blank for none. Left out keeps the cover as it is (BLOG-07). */
    coverFileId: z.string().trim().max(200).optional(),
    /**
     * A draft's publish day and time in the shop's time zone (BLOG-22). `null` cancels the schedule; left out keeps
     * it as it is, so an older admin never clears it. Publishing now always clears it.
     */
    publishAt: postScheduleSchema.nullable().optional(),
    /** The good whose recipe is the post's card (RECIPE-LINK-01). Blank removes it; left out keeps it, so an older admin never clears it. */
    recipeGoodId: z.string().trim().max(200).optional(),
    /** No ads on this post (BLOG-23). Left out keeps it as it is. */
    noAds: z.boolean().optional(),
    /** Only read when starting one; a post never turns into a page or back (PAGES-01). */
    kind: z.enum(POST_KINDS).default('post'),
    /** A page in the site menu (PAGES-01). Left out keeps it as it is; ignored for a post. */
    showInMenu: z.boolean().optional(),
    /** Who wrote it (BLOG-AUTHORS-01). Blank is the default author; left out keeps it as it is; ignored for a page. */
    authorId: z.string().trim().max(200).optional(),
  }),
});

/** How many posts one bulk change or delete takes, so the script finishes in the time Google allows (BLOG-BULK-01). */
export const MAX_BULK_POSTS = 100;

const bulkPostIds = z
  .array(z.string().trim().min(1).max(200))
  .min(1, 'Select at least one post.')
  .max(MAX_BULK_POSTS, `Change up to ${MAX_BULK_POSTS} posts at a time.`);

/** `blog.bulkUpdatePosts`: one change for several posts (BLOG-BULK-01). A schedule is in the shop's time zone. */
export const blogBulkUpdatePayload = z.object({
  postIds: bulkPostIds,
  change: z.discriminatedUnion('to', [
    z.object({ to: z.literal('published') }),
    z.object({ to: z.literal('draft') }),
    z.object({ to: z.literal('scheduled'), publishAt: postScheduleSchema }),
  ]),
});
export type BlogBulkChange = z.infer<typeof blogBulkUpdatePayload>['change'];

/** `blog.deletePosts`: posts or pages to delete for good. Our story is always kept. */
export const blogDeletePostsPayload = z.object({ postIds: bulkPostIds });

export const blogBulkDataSchema = blogListDataSchema.extend({
  /** Posts that were changed or deleted. */
  changed: z.array(z.string()),
  /** Posts left as they were, with the reason in plain words. */
  skipped: z.array(z.object({ postId: z.string(), title: z.string(), reason: z.string() })),
});
export type BlogBulkData = z.infer<typeof blogBulkDataSchema>;

/** Leave out `blogCategoryId` to add a category. New categories go to the end. */
export const blogCategorySavePayload = z.object({
  category: z.object({
    blogCategoryId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1, 'Add a name.').max(BLOG_LIMITS.categoryName, `Keep the name under ${BLOG_LIMITS.categoryName} characters.`),
    slug: slugField.default(''),
    description: z.string().trim().max(BLOG_LIMITS.description, `Keep the description under ${BLOG_LIMITS.description} characters.`).default(''),
    /** BLOG-17. Each one left out keeps what is saved, so an older admin never clears them. */
    coverFileId: z.string().trim().max(200).optional(),
    icons: categoryIconsSchema.optional(),
    headingStyle: z.enum(BLOG_HEADING_STYLES).optional(),
    /** BLOG-28. Left out keeps what is saved. */
    invitation: z.string().trim().max(BLOG_LIMITS.invitation, `Keep the invitation under ${BLOG_LIMITS.invitation} characters.`).optional(),
  }),
});

/** `blog.saveAuthor`: the About the author words and photo. A blank photo uses the shop's Our story photo. */
export const blogAuthorSavePayload = z.object({
  text: z.string().trim().max(BLOG_LIMITS.authorText, `Keep it under ${BLOG_LIMITS.authorText} characters.`),
  imageFileId: z.string().trim().max(200),
});

/** `blog.saveAuthorProfile` (BLOG-AUTHORS-01): leave out `authorId` to add an author. A blank photo means none. */
export const blogAuthorProfileSavePayload = z.object({
  author: z.object({
    authorId: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1, 'Add a name.').max(BLOG_LIMITS.authorName, `Keep the name under ${BLOG_LIMITS.authorName} characters.`),
    about: z.string().trim().min(1, 'Add a few words about this author.').max(BLOG_LIMITS.authorText, `Keep it under ${BLOG_LIMITS.authorText} characters.`),
    imageFileId: z.string().trim().max(200),
  }),
});
export type BlogAuthorProfileDraft = z.input<typeof blogAuthorProfileSavePayload>['author'];

/** `blog.deleteAuthor`: that author's posts go back to the default author. */
export const blogDeleteAuthorPayload = z.object({ authorId: z.string().trim().min(1).max(200) });

const homeButtonPayload = z
  .object({
    label: z.string().trim().max(BLOG_LIMITS.buttonLabel, `Keep each button’s words under ${BLOG_LIMITS.buttonLabel} characters.`),
    destination: z.enum(BLOG_HOME_DESTINATIONS),
    blogCategoryId: z.string().trim().max(200).default(''),
    url: z.string().trim().max(BLOG_LIMITS.buttonUrl, `Keep the web address under ${BLOG_LIMITS.buttonUrl} characters.`).default(''),
  })
  .superRefine((button, context) => {
    if (button.url !== '' && !isHttpsUrl(button.url)) {
      context.addIssue({ code: 'custom', path: ['url'], message: 'Use a full web address that starts with https://' });
    }
    if (button.label === '') return;
    if (button.destination === 'web' && button.url === '') context.addIssue({ code: 'custom', path: ['url'], message: 'Add the web address the button goes to.' });
    if (button.destination === 'category' && button.blogCategoryId === '') {
      context.addIssue({ code: 'custom', path: ['blogCategoryId'], message: 'Pick the category the button goes to.' });
    }
  });

/** `blog.saveHome` (BLOG-20): the blog front page's hero. A blank photo means a hero of words only; no icons means none. */
export const blogHomeSavePayload = z.object({
  eyebrow: z.string().trim().max(BLOG_LIMITS.homeEyebrow, `Keep the eyebrow under ${BLOG_LIMITS.homeEyebrow} characters.`),
  heading: z.string().trim().min(1, 'Add a heading.').max(BLOG_LIMITS.homeHeading, `Keep the heading under ${BLOG_LIMITS.homeHeading} characters.`),
  text: z.string().trim().max(BLOG_LIMITS.homeText, `Keep the words under ${BLOG_LIMITS.homeText} characters.`),
  imageFileId: z.string().trim().max(200),
  icons: categoryIconsSchema,
  buttons: z.array(homeButtonPayload).max(BLOG_HOME_BUTTONS_MAX, `Add up to ${BLOG_HOME_BUTTONS_MAX} buttons.`),
  /** HOME-BG-01. Left out keeps what is saved. */
  background: z.enum(BLOG_HOME_BACKGROUNDS).optional(),
  /** BLOG-27. Left out keeps what is saved. A blank heading reads as the default. */
  featured: z
    .object({
      postId: z.string().trim().max(200),
      eyebrow: z.string().trim().max(BLOG_LIMITS.homeEyebrow, `Keep the eyebrow under ${BLOG_LIMITS.homeEyebrow} characters.`),
      heading: z.string().trim().max(BLOG_LIMITS.homeHeading, `Keep the heading under ${BLOG_LIMITS.homeHeading} characters.`),
      text: z.string().trim().max(BLOG_LIMITS.homeText, `Keep the words under ${BLOG_LIMITS.homeText} characters.`),
    })
    .optional(),
});
export type BlogHomeDraft = z.input<typeof blogHomeSavePayload>;

const jpegField = z
  .string()
  .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
  .regex(JPEG_BASE64, 'The photo must be a JPEG image.');

/** `blog.uploadCover`: a JPEG for the post's cover, as base64 without the `data:` prefix (BLOG-05). */
export const blogUploadCoverPayload = z.object({ postId: z.string().trim().min(1), image: jpegField });
export const blogRemoveCoverPayload = z.object({ postId: z.string().trim().min(1) });

/** `blog.uploadPhoto`: a JPEG to show inside a post's writing (BLOG-05). */
export const blogUploadPhotoPayload = z.object({ image: jpegField });
export const blogPhotoDataSchema = z.object({ fileId: z.string(), url: z.string() });
export type BlogPhotoData = z.infer<typeof blogPhotoDataSchema>;

/**
 * `blog.recipeGoods` (RECIPE-LINK-01, D-252): the goods with a recipe, by name, each with the card a post linking it
 * would show (null until it has ingredients and steps). `stepsInDoc` is true when its steps are still only in its
 * old recipe Google Doc.
 */
export const blogRecipeGoodsDataSchema = z.object({
  goods: z.array(z.object({ goodId: z.string(), name: z.string(), card: postRecipeSchema.nullable(), stepsInDoc: z.boolean() })),
});
export type BlogRecipeGoods = z.infer<typeof blogRecipeGoodsDataSchema>;
export type BlogRecipeGood = BlogRecipeGoods['goods'][number];

/** `blog.updateSite`: asks GitHub to rebuild the site now (BLOG-06). */
export const blogUpdateSiteDataSchema = z.object({ siteUpdate: siteUpdateSchema });

/* ---------- Public copies ---------- */

export const publicBlogCategorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  /** BLOG-17; copies made before have none. */
  coverUrl: z.string().default(''),
  icons: categoryIconsSchema.default([]),
  headingStyle: z.enum(BLOG_HEADING_STYLES).default('page'),
  /** BLOG-28; copies made before have none. */
  invitation: z.string().default(''),
});
export type PublicBlogCategory = z.infer<typeof publicBlogCategorySchema>;
export const postSummarySchema = z.object({
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  /** The first few lines of the writing as plain text, for cards when there's no excerpt (BLOG-17); blank in older copies. */
  summary: z.string().default(''),
  categorySlug: z.string(),
  coverUrl: z.string(),
  coverAlt: z.string(),
  /** Copies made before BLOG-10 have none. */
  disclosure: z.boolean().default(false),
  /** No ads on this post (BLOG-23); copies made before have none. */
  noAds: z.boolean().default(false),
  publishedAt: z.string(),
  /** The day it was first published in the shop's timezone, YYYY-MM-DD (BLOG-03); blank in copies made before. */
  publishedOn: z.string().default(''),
  updatedAt: z.string(),
  /** Who wrote it, one of the index's `authors`, or blank for the default author (BLOG-AUTHORS-01). */
  authorId: z.string().default(''),
});
export type PostSummary = z.infer<typeof postSummarySchema>;
/** An author as readers get them (BLOG-AUTHORS-01). */
export const publicBlogAuthorSchema = z.object({ id: z.string(), name: z.string(), text: z.string(), imageUrl: z.string() });
export type PublicBlogAuthor = z.infer<typeof publicBlogAuthorSchema>;
/** A published page as readers get it (PAGES-01): its body is in `blogPosts/{slug}`, like a post's. */
export const pageSummarySchema = z.object({
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  summary: z.string(),
  coverUrl: z.string(),
  coverAlt: z.string(),
  noAds: z.boolean(),
  showInMenu: z.boolean(),
  updatedAt: z.string(),
});
export type PageSummary = z.infer<typeof pageSummarySchema>;

/** A hero button as readers get it: a category by its address name, never its ID. */
export const publicBlogHomeButtonSchema = z.object({
  label: z.string(),
  destination: z.enum(BLOG_HOME_DESTINATIONS),
  categorySlug: z.string().default(''),
  url: z.string().default(''),
});
export type PublicBlogHomeButton = z.infer<typeof publicBlogHomeButtonSchema>;
/** The Featured story as readers get it: the post by its address name, only while it's published (BLOG-27). */
export const publicBlogFeaturedSchema = z.object({ slug: z.string(), eyebrow: z.string(), heading: z.string(), text: z.string() });
export type PublicBlogFeatured = z.infer<typeof publicBlogFeaturedSchema>;
export const publicBlogHomeSchema = z.object({
  eyebrow: z.string(),
  heading: z.string(),
  text: z.string(),
  imageUrl: z.string(),
  icons: categoryIconsSchema.default([]),
  buttons: z.array(publicBlogHomeButtonSchema).max(BLOG_HOME_BUTTONS_MAX).default([]),
  /** BLOG-27; null when no post is picked. Copies made before have none. */
  featured: publicBlogFeaturedSchema.nullable().default(null),
  /** HOME-BG-01; copies made before have none, so the hero sits on the page's background. */
  background: z.enum(BLOG_HOME_BACKGROUNDS).default('plain'),
});
export type PublicBlogHome = z.infer<typeof publicBlogHomeSchema>;
export const NO_PUBLIC_BLOG_HOME: PublicBlogHome = { eyebrow: '', heading: DEFAULT_BLOG_HOME_HEADING, text: '', imageUrl: '', icons: [], buttons: [], featured: null, background: 'plain' };

/** `blog/current`: every published post, newest first, and the categories in the baker's order. */
export const blogIndexSchema = z.object({
  categories: z.array(publicBlogCategorySchema),
  posts: z.array(postSummarySchema),
  /** About the author (BLOG-14); copies made before have none, so the shop's Our story is used. */
  author: z.object({ text: z.string(), imageUrl: z.string() }).default({ text: '', imageUrl: '' }),
  /** Only the authors of published posts (BLOG-AUTHORS-01); copies made before have none. */
  authors: z.array(publicBlogAuthorSchema).default([]),
  /** The front page's hero (BLOG-20); copies made before have none, so it shows the default heading. */
  home: publicBlogHomeSchema.default(NO_PUBLIC_BLOG_HOME),
  /**
   * The AdSense settings (BLOG-23, D-251). Public anyway: the publisher ID is in ads.txt and every page with ads.
   * Copies made before have none, so no ads show.
   */
  ads: blogAdsSchema.default(NO_BLOG_ADS),
  /** Published pages (PAGES-01), in the order they were made. Copies made before have none. */
  pages: z.array(pageSummarySchema).default([]),
});
export type BlogIndex = z.infer<typeof blogIndexSchema>;

/**
 * `blogPosts/{slug}`: one published post's body (HTML, cleaned again when the blog is built). Its title, category and
 * dates come from `blog/current`, so renaming a category never leaves an old copy out of date.
 */
export const publicPostSchema = z.object({
  slug: z.string(),
  body: z.string(),
  updatedAt: z.string(),
  /** The recipe card, built from the linked good (RECIPE-LINK-01), or null; copies made before have none. */
  recipe: postRecipeSchema.nullable().default(null),
});
export type PublicPost = z.infer<typeof publicPostSchema>;

export const BLOG_INDEX_PATH = 'blog/current';
export const BLOG_POST_COPIES = 'blogPosts';

/** The path of one post's public copy. Throws on anything that isn't a post address name. */
export function blogPostPath(slug: string): string {
  if (!isBlogSlug(slug)) throw new Error('Not a post address name.');
  return `${BLOG_POST_COPIES}/${slug}`;
}

/** The Firestore REST address of a public blog copy. Throws on an invalid project ID or path. */
export function blogCopyUrl(projectId: string, path: string): string {
  if (!isFirebaseProjectId(projectId)) throw new Error('Not a Firebase project ID.');
  if (path !== BLOG_INDEX_PATH && blogPostPath(path.slice(BLOG_POST_COPIES.length + 1)) !== path) throw new Error('Not a blog copy.');
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${path}`;
}
