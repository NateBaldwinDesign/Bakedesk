/**
 * The blog's public list, `blog/current` (BLOG-03): only what readers see. Shared by the shop script, which writes it,
 * and the blog admin's preview (PREVIEW-01), which builds the same thing from the saved posts.
 */
import { dateInTimezone } from './availability';
import { isAdSlotId, isPublisherId, NO_BLOG_ADS, type BlogAds } from './blogAds';
import {
  DEFAULT_BLOG_HOME_HEADING,
  DEFAULT_FEATURED_HEADING,
  type BlogAuthor,
  type BlogCategoryRecord,
  type BlogFeatured,
  type BlogHome,
  type BlogIndex,
  type PageSummary,
  type PostRecord,
  type PublicBlogFeatured,
} from './blogContracts';
import { photoUrlFor } from './drive';
import { postSummary } from './postText';

const isPage = (post: Pick<PostRecord, 'kind'>) => post.kind === 'page';

/** The shop-time day of a saved time, or blank when there isn't a usable one. */
function localDay(at: string, timezone: string): string {
  const time = new Date(at);
  return at && !Number.isNaN(time.getTime()) ? dateInTimezone(time, timezone) : '';
}


/** What a post page shows for ads: only valid IDs ever reach the public copy, so a hand edit in the Sheet can't break a page. */
export const publicAds = (ads: BlogAds): BlogAds => ({
  on: ads.on,
  publisherId: isPublisherId(ads.publisherId) ? ads.publisherId : '',
  slotId: isAdSlotId(ads.slotId) ? ads.slotId : '',
});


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
      background: home?.background ?? 'plain',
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
