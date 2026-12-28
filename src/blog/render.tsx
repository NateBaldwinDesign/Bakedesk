/**
 * Builds the blog's pages into HTML at deploy time (BLOG-01, D-227). `tools/build-blog.ts` bundles this file for
 * Node with Vite, so the stylesheets below come out as files the pages link to, and runs `renderBlogPages` (BLOG-03).
 */
import '@mantine/core/styles.layer.css';
import '../theme/fonts.css';
import '../theme/design.css';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import type { BlogIndex } from '../logic/blogContracts';
import type { StorefrontData } from '../logic/storefrontContracts';
import { ShopThemeProvider } from '../theme/ShopThemeProvider';
import { BLOG_HEADER_DATA_ID, BLOG_HEADER_ID, BlogHeader } from './BlogHeader';
import { BLOG_ABOUT_PATH, BlogAboutPage, BlogCategoryPage, BlogHome, BlogPostPage, categoryHref, POST_BODY_MARKER, usedCategories, type BlogSiteProps } from './pages';
import { postHref } from '../storefront/PostCard';
import { blogPageHtml } from './page';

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
function renderHeader(data: StorefrontData, shopUrl: string): string {
  const header = renderToString(
    <ShopThemeProvider shopTheme={data.theme}>
      <BlogHeader shop={data.shop} shopUrl={shopUrl} />
    </ShopThemeProvider>,
  );
  const json = scriptJson({ shop: data.shop, shopUrl, theme: data.theme });
  return `<div id="${BLOG_HEADER_ID}" style="display: contents">${header}</div>\n<script type="application/json" id="${BLOG_HEADER_DATA_ID}">${json}</script>`;
}

/** JSON that is safe inside a script tag: no `<` can close it early. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** One finished page: where it goes under `dist/` and its HTML. */
export interface BlogFile {
  path: string;
  html: string;
}

/** Puts the post's cleaned body where the marker is, once, inside the post's own element (D-230). */
export function insertPostBody(html: string, body: string): string {
  const slot = `data-post-body="">${POST_BODY_MARKER}<`;
  const at = html.indexOf(slot);
  if (at < 0) throw new Error('The post page has no place for its writing.');
  return `${html.slice(0, at)}data-post-body="">${body}<${html.slice(at + slot.length)}`;
}

/**
 * Every blog page: the front page, one per post that has its writing, one per category with posts, and the author
 * page when the shop has About words. `bodies` holds each post's cleaned HTML by address name.
 */
export function renderBlogPages(build: BlogBuild & { index: BlogIndex; bodies: ReadonlyMap<string, string> }): BlogFile[] {
  const { data, siteOrigin, shopUrl, year, styles, script, bodies } = build;
  // A post whose writing couldn't be read is left out everywhere, so no link points to a missing page.
  const index: BlogIndex = { ...build.index, posts: build.index.posts.filter((post) => bodies.has(post.slug)) };
  const site: BlogSiteProps = { data, shopUrl, year, hasAbout: data.shop.aboutText.trim() !== '' };
  const name = data.shop.name;
  const header = renderHeader(data, shopUrl);
  const page = (path: string, title: string, description: string, content: ReactNode, body?: string): BlogFile => {
    let rendered = renderToString(<ShopThemeProvider shopTheme={data.theme}>{content}</ShopThemeProvider>);
    if (body !== undefined) rendered = insertPostBody(rendered, body);
    const html = blogPageHtml({
      title,
      description,
      canonicalUrl: `${siteOrigin}${path}`,
      styles,
      body: `${header}\n${rendered}`,
      scripts: script ? [script] : [],
      theme: data.theme,
    });
    return { path: `${path.slice(1)}index.html`, html };
  };
  const files = [page('/blog/', `Blog · ${name}`, `Stories, recipes and homesteading notes from ${name}.`, <BlogHome site={site} index={index} />)];
  for (const post of index.posts) {
    files.push(
      page(postHref(post.slug), `${post.title} · ${name}`, post.excerpt || `${post.title}, from the ${name} blog.`, <BlogPostPage site={site} index={index} post={post} />, bodies.get(post.slug)),
    );
  }
  for (const category of usedCategories(index)) {
    files.push(
      page(categoryHref(category.slug), `${category.name} · ${name}`, category.description || `${category.name} posts from ${name}.`, <BlogCategoryPage site={site} index={index} slug={category.slug} />),
    );
  }
  if (site.hasAbout) files.push(page(BLOG_ABOUT_PATH, `About · ${name}`, `About ${name}.`, <BlogAboutPage site={site} />));
  return files;
}
