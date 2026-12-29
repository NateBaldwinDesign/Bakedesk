import { describe, expect, it } from 'vitest';
import { NO_PUBLIC_BLOG_HOME, type PostSummary } from '../logic/blogContracts';
import { postData, robotsTxt, rssXml, shareTags, sitemapXml, structuredDataTags, type ShopFacts } from './seo';

const shop: ShopFacts = { name: 'Annathan & Co', siteOrigin: 'https://example.com', logoUrl: 'https://example.com/logo.png' };
const post = (slug: string, extra: Partial<PostSummary> = {}): PostSummary => ({
  slug,
  title: `Post ${slug}`,
  excerpt: `About ${slug}`,
  summary: '',
  categorySlug: 'recipes',
  coverUrl: '',
  coverAlt: '',
  disclosure: false,
  publishedAt: '2026-12-20T15:00:00Z',
  publishedOn: '2026-12-20',
  updatedAt: '2026-12-21T15:00:00Z',
  ...extra,
});

describe('shareTags', () => {
  it('uses a large picture when there is one, and escapes the words', () => {
    const tags = shareTags({
      title: 'Bread "for" you & me',
      description: 'Crusty',
      url: 'https://example.com/blog/bread/',
      share: { type: 'article', siteName: 'Shop', imageUrl: 'https://example.com/bread.jpg', imageAlt: 'A loaf' },
    }).join('\n');
    expect(tags).toContain('<meta property="og:title" content="Bread &quot;for&quot; you &amp; me" />');
    expect(tags).toContain('<meta property="og:image" content="https://example.com/bread.jpg" />');
    expect(tags).toContain('<meta property="og:image:alt" content="A loaf" />');
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it('leaves out a picture that is not a web address', () => {
    const tags = shareTags({
      title: 'T',
      description: 'D',
      url: 'https://example.com/',
      share: { type: 'website', siteName: 'Shop', imageUrl: 'javascript:alert(1)', imageAlt: '' },
    }).join('\n');
    expect(tags).not.toContain('og:image');
    expect(tags).toContain('content="summary"');
  });
});

describe('structuredDataTags', () => {
  it('cannot be closed early by a title', () => {
    const [tag] = structuredDataTags([{ headline: '</script><script>alert(1)</script>' }]);
    expect(tag).not.toContain('</script><script>');
    expect(JSON.parse(tag!.replace(/^<script[^>]*>|<\/script>$/g, ''))).toEqual({ headline: '</script><script>alert(1)</script>' });
  });
});

describe('postData', () => {
  it('leaves out dates and pictures it cannot trust, and shortens a long headline', () => {
    const [article] = postData(shop, post('long', { title: 'x'.repeat(200), updatedAt: 'soon', coverUrl: 'http://plain.example.com/a.jpg' }), 'https://example.com/blog/long/');
    expect(article).not.toHaveProperty('dateModified');
    expect(article).not.toHaveProperty('image');
    expect((article as { headline: string }).headline).toHaveLength(110);
  });
});

describe('sitemapXml', () => {
  it('escapes addresses and skips change dates that are not dates', () => {
    const xml = sitemapXml([{ url: 'https://example.com/?a=1&b=2' }, { url: 'https://example.com/x/', lastModified: 'never' }]);
    expect(xml).toContain('<loc>https://example.com/?a=1&amp;b=2</loc>');
    expect(xml).not.toContain('lastmod');
  });
});

describe('rssXml', () => {
  it('lists posts newest first with their category, escaped', () => {
    const xml = rssXml({
      shop,
      description: 'Notes',
      index: { author: { text: '', imageUrl: '' }, home: NO_PUBLIC_BLOG_HOME, categories: [{ slug: 'recipes', name: 'Recipes & more', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' }], posts: [post('a'), post('b')] },
    });
    expect(xml).toContain('<title>Annathan &amp; Co blog</title>');
    expect(xml).toContain('<guid isPermaLink="true">https://example.com/blog/a/</guid>');
    expect(xml).toContain('<pubDate>Sun, 20 Dec 2026 15:00:00 GMT</pubDate>');
    expect(xml).toContain('<category>Recipes &amp; more</category>');
    expect(xml.indexOf('/blog/a/')).toBeLessThan(xml.indexOf('/blog/b/'));
  });

  it('is still a valid, empty feed with no posts', () => {
    const xml = rssXml({ shop, description: 'Notes', index: { author: { text: '', imageUrl: '' }, home: NO_PUBLIC_BLOG_HOME, categories: [], posts: [] } });
    expect(xml).not.toContain('<item>');
    expect(xml).not.toContain('lastBuildDate');
    expect(xml).toContain('</channel>');
  });
});

describe('robotsTxt', () => {
  it('keeps search engines out of the admin only', () => {
    expect(robotsTxt('https://example.com')).toBe('User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: https://example.com/sitemap.xml\n');
  });
});
