/**
 * Search and sharing for the blog (BLOG-04, D-231): share-preview tags, structured data, the sitemap, the RSS feed
 * and `robots.txt`. Pure text building with no clock, so a build gives the same files for the same posts.
 */
import type { BlogIndex, PostSummary, PublicBlogAuthor } from '../logic/blogContracts';
import { isoDuration, recipeItems, totalMinutes, type PostRecipe } from '../logic/postRecipe';

export const SITEMAP_PATH = '/sitemap.xml';
export const FEED_PATH = '/rss.xml';
/** How many posts the RSS feed carries, newest first. */
export const FEED_POSTS = 20;
/** Google shows at most about 110 characters of an article headline. */
const HEADLINE_MAX = 110;

const XML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
export const escapeXml = (text: string) => text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char]!);

/** Only plain web addresses go into tags and feeds; anything else is left out. */
export const isWebAddress = (url: string) => /^https:\/\/[^\s"'<>]+$/.test(url);

const validTime = (at: string) => at !== '' && !Number.isNaN(new Date(at).getTime());

/** What a page tells share previews (Messages, Facebook, Pinterest) and search engines beyond its title. */
export interface PageShare {
  type: 'website' | 'article';
  siteName: string;
  imageUrl: string;
  imageAlt: string;
  publishedAt?: string;
  modifiedAt?: string;
}

/** The `og:` and Twitter tags for a page, as head lines. Leaves out a picture that isn't a web address. */
export function shareTags({ title, description, url, share }: { title: string; description: string; url: string; share: PageShare }): string[] {
  const meta = (property: string, content: string) => `<meta property="${property}" content="${escapeXml(content)}" />`;
  const image = isWebAddress(share.imageUrl);
  const tags = [
    meta('og:type', share.type),
    meta('og:site_name', share.siteName),
    meta('og:title', title),
    meta('og:description', description),
    meta('og:url', url),
  ];
  if (image) {
    tags.push(meta('og:image', share.imageUrl));
    if (share.imageAlt) tags.push(meta('og:image:alt', share.imageAlt));
  }
  if (share.publishedAt && validTime(share.publishedAt)) tags.push(meta('article:published_time', share.publishedAt));
  if (share.modifiedAt && validTime(share.modifiedAt)) tags.push(meta('article:modified_time', share.modifiedAt));
  tags.push(`<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`);
  return tags;
}

/** The shop as the blog's author and publisher, with its logo when it has one. */
function organization(name: string, url: string, logoUrl: string) {
  return {
    '@type': 'Organization',
    name,
    url,
    ...(isWebAddress(logoUrl) ? { logo: { '@type': 'ImageObject', url: logoUrl } } : {}),
  };
}

export interface ShopFacts {
  name: string;
  siteOrigin: string;
  logoUrl: string;
  /** The author page's address, when the shop has About words. */
  aboutUrl?: string;
  /** The contact details and social pages the shop already shows customers (LOCAL-01). */
  email?: string;
  phone?: string;
  socialUrls?: readonly string[];
}

/**
 * The shop as a local bakery, for Google's and AI search's business details (LOCAL-01, D-256). Only what customers
 * already see on the shop: name, web address, logo, contact email and phone, social pages. Never a street address.
 */
export function bakeryData(shop: ShopFacts) {
  const email = shop.email?.trim() ?? '';
  const phone = shop.phone?.trim() ?? '';
  const sameAs = (shop.socialUrls ?? []).filter(isWebAddress);
  return {
    '@context': 'https://schema.org',
    '@type': 'Bakery',
    '@id': `${shop.siteOrigin}/#bakery`,
    name: shop.name,
    url: `${shop.siteOrigin}/`,
    ...(isWebAddress(shop.logoUrl) ? { logo: shop.logoUrl, image: shop.logoUrl } : {}),
    ...(email !== '' ? { email } : {}),
    ...(phone !== '' ? { telephone: phone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

function breadcrumbs(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: item.url })),
  };
}

/** The front page: a Blog by the shop. */
export function blogData(shop: ShopFacts, description: string) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: `${shop.name} blog`,
      description,
      url: `${shop.siteOrigin}/blog/`,
      publisher: organization(shop.name, shop.siteOrigin, shop.logoUrl),
    },
  ];
}

/** A category page: where it sits, for the path Google shows under the result. */
export function categoryData(shop: ShopFacts, category: { name: string; url: string }) {
  return [breadcrumbs([{ name: 'Blog', url: `${shop.siteOrigin}/blog/` }, category])];
}

/** Where a post page's About the author section is, for the byline and Google (BLOG-AUTHORS-01). */
export const POST_AUTHOR_ID = 'post-author';

/** Who wrote a post: its own author, a person, or the shop (BLOG-AUTHORS-01). */
function writer(shop: ShopFacts, url: string, author: PublicBlogAuthor | undefined) {
  if (author) return { '@type': 'Person', name: author.name, ...(author.text ? { url: `${url}#${POST_AUTHOR_ID}` } : {}) };
  return organization(shop.name, shop.aboutUrl ?? shop.siteOrigin, '');
}

/** A post: the article itself and where it sits. A post with a recipe card adds `recipeData` (BLOG-24). */
export function postData(shop: ShopFacts, post: PostSummary, url: string, category?: { name: string; url: string }, author?: PublicBlogAuthor) {
  const headline = post.title.length <= HEADLINE_MAX ? post.title : `${post.title.slice(0, HEADLINE_MAX - 1).trimEnd()}…`;
  const article = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline,
    ...(post.excerpt ? { description: post.excerpt } : {}),
    ...(isWebAddress(post.coverUrl) ? { image: [post.coverUrl] } : {}),
    ...(validTime(post.publishedAt) ? { datePublished: post.publishedAt } : {}),
    ...(validTime(post.updatedAt) ? { dateModified: post.updatedAt } : {}),
    ...(category ? { articleSection: category.name } : {}),
    author: writer(shop, url, author),
    publisher: organization(shop.name, shop.siteOrigin, shop.logoUrl),
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  };
  const trail = [{ name: 'Blog', url: `${shop.siteOrigin}/blog/` }, ...(category ? [category] : []), { name: post.title, url }];
  return [article, breadcrumbs(trail)];
}

const recipeImages = (recipe: PostRecipe, post: PostSummary) =>
  [...new Set([recipe.imageUrl, post.coverUrl])].filter((url) => isWebAddress(url));

/**
 * A post's recipe card as a schema.org Recipe (BLOG-24, D-250), so search engines can show it as a recipe. The
 * pictures are the good's photo, then the post's cover; the steps are HowToSteps, in HowToSections when the baker gave
 * them headings.
 */
export function recipeData(shop: ShopFacts, post: PostSummary, recipe: PostRecipe, url: string, category?: { name: string }, author?: PublicBlogAuthor) {
  const total = totalMinutes(recipe);
  const step = (text: string) => ({ '@type': 'HowToStep', text });
  const sections = recipe.steps.some((group) => group.heading !== '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: recipe.name,
    url: `${url}#recipe`,
    ...(recipeImages(recipe, post).length > 0 ? { image: recipeImages(recipe, post) } : {}),
    ...(recipe.description || post.excerpt ? { description: recipe.description || post.excerpt } : {}),
    author: writer(shop, url, author),
    ...(validTime(post.publishedAt) ? { datePublished: post.publishedAt } : {}),
    ...(recipe.prepMinutes !== null ? { prepTime: isoDuration(recipe.prepMinutes) } : {}),
    ...(recipe.cookMinutes !== null ? { cookTime: isoDuration(recipe.cookMinutes) } : {}),
    ...(total !== null ? { totalTime: isoDuration(total) } : {}),
    ...(recipe.yield ? { recipeYield: recipe.yield } : {}),
    ...(category ? { recipeCategory: category.name } : {}),
    recipeIngredient: recipeItems(recipe.ingredients),
    recipeInstructions: sections
      ? recipe.steps.map((group) => ({ '@type': 'HowToSection', name: group.heading || recipe.name, itemListElement: group.items.map(step) }))
      : recipeItems(recipe.steps).map(step),
  };
}

/** Structured data as head lines; `<` is escaped so a title can't end the script early. */
export const structuredDataTags = (items: object[]) =>
  items.map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`);

/** One address in the sitemap, with the last time it changed when known. */
export interface SitemapEntry {
  url: string;
  lastModified?: string;
}

export function sitemapXml(entries: SitemapEntry[]): string {
  const urls = entries.map(({ url, lastModified }) => {
    const lastmod = lastModified && validTime(lastModified) ? `<lastmod>${escapeXml(lastModified)}</lastmod>` : '';
    return `  <url><loc>${escapeXml(url)}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** The newest change among some posts, for a list page's `lastmod`. */
export const newestChange = (posts: readonly PostSummary[]) =>
  posts.map((post) => post.updatedAt).filter(validTime).sort().at(-1);

/** RSS 2.0 for readers and services that follow the blog: the newest posts, with their summaries. */
export function rssXml({ shop, description, index }: { shop: ShopFacts; description: string; index: BlogIndex }): string {
  const names = new Map(index.categories.map((category) => [category.slug, category.name]));
  const posts = index.posts.slice(0, FEED_POSTS);
  const items = posts.map((post) => {
    const link = `${shop.siteOrigin}/blog/${post.slug}/`;
    const category = names.get(post.categorySlug);
    return [
      '    <item>',
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      ...(validTime(post.publishedAt) ? [`      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>`] : []),
      ...(post.excerpt ? [`      <description>${escapeXml(post.excerpt)}</description>`] : []),
      ...(category ? [`      <category>${escapeXml(category)}</category>`] : []),
      '    </item>',
    ].join('\n');
  });
  const newest = newestChange(posts);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(`${shop.name} blog`)}</title>
    <link>${escapeXml(`${shop.siteOrigin}/blog/`)}</link>
    <description>${escapeXml(description)}</description>
    <language>en-us</language>
    <atom:link href="${escapeXml(`${shop.siteOrigin}${FEED_PATH}`)}" rel="self" type="application/rss+xml" />
${newest ? `    <lastBuildDate>${new Date(newest).toUTCString()}</lastBuildDate>\n` : ''}${items.join('\n')}${items.length ? '\n' : ''}  </channel>
</rss>
`;
}

/**
 * `robots.txt`, served on both the shop and the landing address (one Cloudflare Pages project). Everything is open
 * to search engines except the admin, and it points them to the sitemap on the landing address.
 */
export const robotsTxt = (siteOrigin: string) => `User-agent: *
Allow: /
Disallow: /admin

Sitemap: ${siteOrigin}${SITEMAP_PATH}
`;
