/**
 * Builds the blog's pages into HTML at deploy time (BLOG-01, D-227). `tools/build-blog.ts` bundles this file for
 * Node with Vite, so the stylesheets below come out as files the pages link to, and runs `renderBlogPages` (BLOG-03).
 */
import '@mantine/core/styles.layer.css';
import '../theme/fonts.css';
import '../theme/design.css';
import '../styles/print.css';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { OUR_STORY_SLUG, type BlogIndex } from '../logic/blogContracts';
import type { PostRecipe } from '../logic/postRecipe';
import type { StorefrontData } from '../logic/storefrontContracts';
import { ShopThemeProvider } from '../theme/ShopThemeProvider';
import { BLOG_HEADER_DATA_ID, BLOG_HEADER_ID, BlogHeader, type BlogMenu } from './BlogHeader';
import { farmstandHasPage, sitePages, storyHref, type MenuLink } from '../siteMenu';
import {
  BLOG_ABOUT_PATH,
  BLOG_PRIVACY_PATH,
  BlogAboutPage,
  BlogCategoryPage,
  BlogHome,
  BlogPostPage,
  BlogPrivacyPage,
  BlogStaticPage,
  categoryHref,
  POST_BODY_MARKER,
  usedCategories,
  type BlogSiteProps,
} from './pages';
import { adsTxt, isPublisherId } from '../logic/blogAds';
import { placeAds } from './adSlots';
import { postHref } from '../storefront/PostCard';
import { blogPageHtml } from './page';
import { postHeadings } from './postParts';
import {
  bakeryData,
  blogData,
  categoryData,
  FEED_PATH,
  newestChange,
  postData,
  recipeData,
  robotsTxt,
  rssXml,
  SITEMAP_PATH,
  sitemapXml,
  type PageShare,
  type ShopFacts,
  type SitemapEntry,
} from './seo';

export interface BlogBuild {
  data: StorefrontData;
  /** Where the blog lives, such as `https://annathanfarms.com` (D-227). */
  siteOrigin: string;
  shopUrl: string;
  year: number;
  styles: string[];
  /** The header's script from the site build (D-228), as a site path; none leaves the header still. */
  script?: string;
}

/**
 * The header in its own root, with the data its script needs to take it over in the browser (D-228). The root
 * takes no space (`display: contents`) so the header still sticks to the top of the page as on the shop.
 */
function renderHeader(data: StorefrontData, menu: BlogMenu): string {
  const header = renderToString(
    <ShopThemeProvider shopTheme={data.theme}>
      <BlogHeader shop={data.shop} menu={menu} />
    </ShopThemeProvider>,
  );
  const json = scriptJson({ shop: data.shop, menu, theme: data.theme });
  return `<div id="${BLOG_HEADER_ID}" style="display: contents">${header}</div>\n<script type="application/json" id="${BLOG_HEADER_DATA_ID}">${json}</script>`;
}

/** Where a blog page is, for its menu: the front page, a category's page, a post in a category, or a Page. */
export interface BlogPlace {
  front?: boolean;
  category?: string;
  inCategory?: string;
  page?: string;
}

/**
 * The blog's site menu (NAV-01): its categories with posts, then the site's Pages, ending with the blog's Pages that
 * show in the menu (PAGES-01); a Page you're reading is marked instead of Blog. Farmstand shows only when a drop was open
 * as the blog was built; the blog isn't rebuilt when a drop opens or ends, so a stale link at worst lands on the shop.
 */
export function blogMenu(data: StorefrontData, index: BlogIndex, shopUrl: string, place: BlogPlace): BlogMenu {
  const pages = sitePages({
    shopOrigin: shopUrl.replace(/\/$/, ''),
    blog: '/blog/',
    farmstand: farmstandHasPage(data),
    menuPages: index.pages.filter((page) => page.showInMenu),
    ...(place.page === undefined ? { current: { key: 'blog' as const, exact: place.front === true } } : { currentPage: place.page }),
  });
  const categories = usedCategories(index).map((category): MenuLink => {
    const link = { label: category.name, href: categoryHref(category.slug) };
    if (category.slug === place.category) return { ...link, current: 'page' };
    return category.slug === place.inCategory ? { ...link, current: 'true' } : link;
  });
  return { pages, categories };
}

/** JSON that is safe inside a script tag: no `<` can close it early. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** One finished file: where it goes under `dist/` and its text (a page's HTML, the sitemap, the feed, robots.txt or ads.txt). */
export interface BlogFile {
  path: string;
  text: string;
}

/** Puts the post's cleaned body where the marker is, once, inside the post's own element (D-230). */
export function insertPostBody(html: string, body: string): string {
  const slot = `data-post-body="">${POST_BODY_MARKER}<`;
  const at = html.indexOf(slot);
  if (at < 0) throw new Error('The post page has no place for its writing.');
  return `${html.slice(0, at)}data-post-body="">${body}<${html.slice(at + slot.length)}`;
}

/**
 * Every blog page: the front page, one per post and Page that has its writing, one per category with posts, and the
 * author page when the shop has About words. `bodies` holds each post's cleaned HTML by address name; `recipes` holds the
 * recipe card of each post that has one (BLOG-24).
 */
export function renderBlogPages(
  build: BlogBuild & { index: BlogIndex; bodies: ReadonlyMap<string, string>; recipes?: ReadonlyMap<string, PostRecipe> },
): BlogFile[] {
  const { data, siteOrigin, shopUrl, year, styles, script, bodies } = build;
  // A post or Page whose writing couldn't be read is left out everywhere, so no link points to a missing page.
  const index: BlogIndex = {
    ...build.index,
    posts: build.index.posts.filter((post) => bodies.has(post.slug)),
    pages: build.index.pages.filter((page) => bodies.has(page.slug)),
  };
  const site: BlogSiteProps = { data, shopUrl, year, hasAbout: data.shop.aboutText.trim() !== '', storyUrl: storyHref('/blog/', index.pages) };
  const name = data.shop.name;
  const shop: ShopFacts = {
    name,
    siteOrigin,
    logoUrl: data.shop.logoUrl,
    ...(site.hasAbout ? { aboutUrl: `${siteOrigin}${BLOG_ABOUT_PATH}` } : {}),
    email: data.shop.contactEmail,
    phone: data.shop.contactPhone,
    socialUrls: data.shop.socialLinks.map((link) => link.url),
  };
  const bakery = bakeryData(shop);
  const shopShare: PageShare = { type: 'website', siteName: name, imageUrl: data.shop.coverUrl, imageAlt: '' };
  const blogDescription = `Stories, recipes and homesteading notes from ${name}.`;
  const sitemap: SitemapEntry[] = [{ url: `${siteOrigin}/` }];
  const page = (
    path: string,
    title: string,
    description: string,
    content: ReactNode,
    extra: { share?: PageShare; structuredData?: object[]; body?: string; lastModified?: string; place?: BlogPlace; loadAds?: boolean } = {},
  ): BlogFile => {
    const header = renderHeader(data, blogMenu(data, index, shopUrl, extra.place ?? {}));
    let rendered = renderToString(<ShopThemeProvider shopTheme={data.theme}>{content}</ShopThemeProvider>);
    if (extra.body !== undefined) rendered = insertPostBody(rendered, extra.body);
    const canonicalUrl = `${siteOrigin}${path}`;
    sitemap.push({ url: canonicalUrl, ...(extra.lastModified ? { lastModified: extra.lastModified } : {}) });
    const text = blogPageHtml({
      title,
      description,
      canonicalUrl,
      styles,
      body: `${header}\n${rendered}`,
      scripts: script ? [script] : [],
      theme: data.theme,
      share: extra.share ?? shopShare,
      structuredData: extra.structuredData ?? [],
      feedTitle: `${name} blog`,
      adsense: { publisherId: index.ads.publisherId, loadAds: extra.loadAds === true },
    });
    return { path: `${path.slice(1)}index.html`, text };
  };
  const categoryFor = (slug: string) => {
    const category = index.categories.find((item) => item.slug === slug);
    return category ? { name: category.name, url: `${siteOrigin}${categoryHref(category.slug)}` } : undefined;
  };
  const files = [
    page('/blog/', `Blog · ${name}`, blogDescription, <BlogHome site={site} index={index} />, {
      structuredData: [...blogData(shop, blogDescription), bakery],
      lastModified: newestChange(index.posts),
      place: { front: true },
      ...(index.home.imageUrl ? { share: { ...shopShare, imageUrl: index.home.imageUrl } } : {}),
    }),
  ];
  for (const post of index.posts) {
    const url = `${siteOrigin}${postHref(post.slug)}`;
    const recipe = build.recipes?.get(post.slug) ?? null;
    const category = categoryFor(post.categorySlug);
    // Ads only ever go on post pages, in the spaces the build reserved, and never on a post with No ads (BLOG-23).
    const ads = placeAds(bodies.get(post.slug) ?? '', post.noAds ? null : index.ads);
    files.push(
      page(postHref(post.slug), `${post.title} · ${name}`, post.excerpt || post.summary || `${post.title}, from the ${name} blog.`, <BlogPostPage site={site} index={index} post={post} url={url} headings={postHeadings(bodies.get(post.slug) ?? '')} recipe={recipe} />, {
        body: ads.html,
        loadAds: ads.count > 0,
        share: {
          type: 'article',
          siteName: name,
          imageUrl: post.coverUrl || data.shop.coverUrl,
          imageAlt: post.coverUrl ? post.coverAlt : '',
          publishedAt: post.publishedAt,
          modifiedAt: post.updatedAt,
        },
        structuredData: [...postData(shop, post, url, category), ...(recipe ? [recipeData(shop, post, recipe, url, category)] : [])],
        lastModified: post.updatedAt,
        place: { inCategory: post.categorySlug },
      }),
    );
  }
  // Pages (PAGES-01) are in the sitemap but never in the feed, the latest posts or a category. Ads only with No ads off.
  for (const blogPage of index.pages) {
    const ads = placeAds(bodies.get(blogPage.slug) ?? '', blogPage.noAds ? null : index.ads);
    files.push(
      page(postHref(blogPage.slug), `${blogPage.title} · ${name}`, blogPage.excerpt || blogPage.summary || `${blogPage.title}, from ${name}.`, <BlogStaticPage site={site} page={blogPage} />, {
        body: ads.html,
        loadAds: ads.count > 0,
        share: { ...shopShare, imageUrl: blogPage.coverUrl || data.shop.coverUrl, imageAlt: blogPage.coverUrl ? blogPage.coverAlt : '' },
        ...(blogPage.slug === OUR_STORY_SLUG ? { structuredData: [bakery] } : {}),
        lastModified: blogPage.updatedAt,
        place: { page: blogPage.slug },
      }),
    );
  }
  for (const category of usedCategories(index)) {
    files.push(
      page(categoryHref(category.slug), `${category.name} · ${name}`, category.description || `${category.name} posts from ${name}.`, <BlogCategoryPage site={site} index={index} slug={category.slug} />, {
        structuredData: categoryData(shop, { name: category.name, url: `${siteOrigin}${categoryHref(category.slug)}` }),
        lastModified: newestChange(index.posts.filter((post) => post.categorySlug === category.slug)),
        place: { category: category.slug },
      }),
    );
  }
  if (site.hasAbout) files.push(page(BLOG_ABOUT_PATH, `About · ${name}`, `About ${name}.`, <BlogAboutPage site={site} />, { structuredData: [bakery] }));
  const hasPublisher = isPublisherId(index.ads.publisherId);
  files.push(page(BLOG_PRIVACY_PATH, `Privacy · ${name}`, `What ${name} collects when you visit, and what happens to it.`, <BlogPrivacyPage site={site} ads={hasPublisher} />));
  // Google checks ads.txt while it reviews the site, so it's there once the publisher ID is saved, even with ads off.
  const ads = adsTxt(index.ads.publisherId);
  if (ads) files.push({ path: 'ads.txt', text: ads });
  files.push(
    { path: SITEMAP_PATH.slice(1), text: sitemapXml(sitemap) },
    { path: FEED_PATH.slice(1), text: rssXml({ shop, description: blogDescription, index }) },
    { path: 'robots.txt', text: robotsTxt(siteOrigin) },
  );
  return files;
}
