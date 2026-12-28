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
import { BlogHome } from './BlogHome';
import { blogPageHtml } from './page';

export interface BlogBuild {
  data: StorefrontData;
  /** Where the blog lives, such as `https://annathanfarms.com` (D-227). */
  siteOrigin: string;
  shopUrl: string;
  year: number;
  styles: string[];
}

export function renderBlogHome({ data, siteOrigin, shopUrl, year, styles }: BlogBuild): string {
  const body = renderToString(
    <ShopThemeProvider shopTheme={data.theme}>
      <BlogHome data={data} shopUrl={shopUrl} year={year} />
    </ShopThemeProvider>,
  );
  return blogPageHtml({
    title: `Blog · ${data.shop.name}`,
    description: `Stories, recipes and homesteading notes from ${data.shop.name}.`,
    canonicalUrl: `${siteOrigin}/blog/`,
    styles,
    body,
    theme: data.theme,
  });
}
