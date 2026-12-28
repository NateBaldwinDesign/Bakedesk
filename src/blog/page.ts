/**
 * The HTML around a pre-rendered blog page (BLOG-01, D-227). Pure text building, so it is tested without a browser.
 * A small inline script sets the reader's saved light or dark choice before the page paints, as `index.html` does.
 */
import type { ShopTheme } from '../logic/contracts';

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

export function blogPageHtml({ title, description, canonicalUrl, styles, scripts, body, theme }: BlogPageParts): string {
  const { light, dark } = theme.roles;
  const links = styles.map((href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`).join('\n');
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
${links}
    <script>${COLOR_SCHEME_SCRIPT}</script>
${scripts.map((src) => `    <script type="module" src="${escapeHtml(src)}"></script>`).join('\n')}
  </head>
  <body>
${body}
  </body>
</html>
`;
}
