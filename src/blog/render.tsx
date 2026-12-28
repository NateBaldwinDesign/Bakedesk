/**
 * Builds the blog's pages into HTML at deploy time (BLOG-01, D-227). `tools/build-blog.ts` bundles this file for
 * Node with Vite, so the stylesheets below come out as files the pages link to, and runs `renderBlogHome`.
 */
import '@mantine/core/styles.layer.css';
import '../theme/fonts.css';
import '../theme/design.css';
import { renderToString } from 'react-dom/server';
import type { StorefrontData } from '../logic/storefrontContracts';
import { ShopThemeProvider } from '../theme/ShopThemeProvider';
import { BLOG_HEADER_DATA_ID, BLOG_HEADER_ID, BlogHeader } from './BlogHeader';
import { BlogHome } from './BlogHome';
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

export function renderBlogHome({ data, siteOrigin, shopUrl, year, styles, script }: BlogBuild): string {
  const page = renderToString(
    <ShopThemeProvider shopTheme={data.theme}>
      <BlogHome data={data} shopUrl={shopUrl} year={year} />
    </ShopThemeProvider>,
  );
  return blogPageHtml({
    title: `Blog · ${data.shop.name}`,
    description: `Stories, recipes and homesteading notes from ${data.shop.name}.`,
    canonicalUrl: `${siteOrigin}/blog/`,
    styles,
    body: `${renderHeader(data, shopUrl)}\n${page}`,
    scripts: script ? [script] : [],
    theme: data.theme,
  });
}
