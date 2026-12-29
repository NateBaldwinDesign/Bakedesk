/**
 * The HTML around a pre-rendered blog page (BLOG-01, D-227). Pure text building, so it is tested without a browser.
 * A small inline script sets the reader's saved light or dark choice before the page paints, as `index.html` does.
 */
import type { ShopTheme } from '../logic/contracts';
import { isPublisherId } from '../logic/blogAds';
import { FEED_PATH, shareTags, structuredDataTags, type PageShare } from './seo';

export interface BlogPageParts {
  /** The page's own words for the browser tab and search results. */
  title: string;
  description: string;
  /** The page's one true address, so search engines don't count shop-domain copies (D-227). */
  canonicalUrl: string;
  /** Stylesheets from the build, as site paths. */
  styles: string[];
  /** Module scripts from the site build, as site paths (the header's switches, D-228). */
  scripts: string[];
  /** The rendered page, already escaped by React. */
  body: string;
  theme: ShopTheme;
  /** Share-preview details (BLOG-04, D-231); none leaves the preview tags out. */
  share?: PageShare;
  /** Schema.org items for search engines, written as JSON-LD. */
  structuredData?: object[];
  /** The blog's feed title, for the RSS link readers and feed apps find. */
  feedTitle?: string;
  /**
   * Google AdSense (BLOG-23, D-251): the publisher ID names the site's AdSense account on every page, which loads
   * nothing; `loadAds` adds Google's ad script, only on a post page that has ads.
   */
  adsense?: { publisherId: string; loadAds: boolean };
}

export const ADSENSE_SCRIPT = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

/** The AdSense tags for the head; none without a valid publisher ID. */
function adsenseTags(adsense: BlogPageParts['adsense']): string[] {
  if (!adsense || !isPublisherId(adsense.publisherId)) return [];
  return [
    `<meta name="google-adsense-account" content="${adsense.publisherId}" />`,
    ...(adsense.loadAds ? [`<script async src="${ADSENSE_SCRIPT}?client=${adsense.publisherId}" crossorigin="anonymous"></script>`] : []),
  ];
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

const COLOR_SCHEME_SCRIPT = `(function () {
  var choice = 'auto';
  try { choice = localStorage.getItem('bakedesk:color-scheme') || 'auto'; } catch (e) {}
  if (choice !== 'light' && choice !== 'dark') {
    choice = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-mantine-color-scheme', choice);
})();`;

export function blogPageHtml(parts: BlogPageParts): string {
  const { title, description, canonicalUrl, styles, scripts, body, theme, share, structuredData = [], feedTitle, adsense } = parts;
  const { light, dark } = theme.roles;
  const links = styles.map((href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`).join('\n');
  const extras = [
    ...(feedTitle ? [`<link rel="alternate" type="application/rss+xml" title="${escapeHtml(feedTitle)}" href="${FEED_PATH}" />`] : []),
    ...(share ? shareTags({ title, description, url: canonicalUrl, share }) : []),
    ...structuredDataTags(structuredData),
    ...adsenseTags(adsense),
  ].map((line) => `    ${line}\n`);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="${escapeHtml(light.background)}" />
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="${escapeHtml(dark.background)}" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/png" href="/icons/favicon.png" />
${extras.join('')}${links}
    <script>${COLOR_SCHEME_SCRIPT}</script>
${scripts.map((src) => `    <script type="module" src="${escapeHtml(src)}"></script>`).join('\n')}
  </head>
  <body>
${body}
  </body>
</html>
`;
}
