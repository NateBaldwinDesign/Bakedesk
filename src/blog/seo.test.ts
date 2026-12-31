import { describe, expect, it } from 'vitest';
import { NO_PUBLIC_BLOG_HOME, type PostSummary } from '../logic/blogContracts';
import { bakeryData, postData, recipeData, robotsTxt, rssXml, shareTags, sitemapXml, structuredDataTags, type ShopFacts } from './seo';
import { NO_BLOG_ADS } from '../logic/blogAds';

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
  noAds: false,
  authorId: '',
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

describe('recipeData (BLOG-24)', () => {
  const recipe = {
    name: 'Cherry pie',
    description: '',
    yield: '1 pie',
    prepMinutes: 30,
    cookMinutes: 90,
    ingredients: [
      { heading: 'Crust', items: ['2 cups flour'] },
      { heading: 'Filling', items: ['4 cups cherries'] },
    ],
    steps: [{ heading: '', items: ['Mix.', 'Bake.'] }],
    notes: ['Keeps 3 days.'],
    imageUrl: '',
  };
  const url = 'https://example.com/blog/pie/';

  it('describes the recipe card for search engines', () => {
    const data = recipeData(shop, post('pie', { coverUrl: 'https://example.com/pie.jpg' }), recipe, url, { name: 'Recipes' });
    expect(data).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Cherry pie',
      url: `${url}#recipe`,
      image: ['https://example.com/pie.jpg'],
      description: 'About pie',
      author: { '@type': 'Organization', name: 'Annathan & Co', url: 'https://example.com' },
      datePublished: '2026-12-20T15:00:00Z',
      prepTime: 'PT30M',
      cookTime: 'PT1H30M',
      totalTime: 'PT2H',
      recipeYield: '1 pie',
      recipeCategory: 'Recipes',
      recipeIngredient: ['2 cups flour', '4 cups cherries'],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Mix.' },
        { '@type': 'HowToStep', text: 'Bake.' },
      ],
    });
  });

  it('groups headed steps into sections and leaves out times and pictures it doesn’t have', () => {
    const data = recipeData(shop, post('pie', { coverUrl: 'javascript:x' }), {
      ...recipe,
      prepMinutes: null,
      cookMinutes: null,
      steps: [
        { heading: '', items: ['Chill.'] },
        { heading: 'Bake', items: ['Bake.'] },
      ],
    }, url);
    expect(data).not.toHaveProperty('image');
    expect(data).not.toHaveProperty('totalTime');
    expect(data).not.toHaveProperty('recipeCategory');
    expect(data.recipeInstructions).toEqual([
      { '@type': 'HowToSection', name: 'Cherry pie', itemListElement: [{ '@type': 'HowToStep', text: 'Chill.' }] },
      { '@type': 'HowToSection', name: 'Bake', itemListElement: [{ '@type': 'HowToStep', text: 'Bake.' }] },
    ]);
  });

  it('gives the good’s photo first, then the cover, each once (RECIPE-PHOTO-01)', () => {
    const photo = 'https://example.com/loaf.jpg';
    expect(recipeData(shop, post('pie', { coverUrl: 'https://example.com/pie.jpg' }), { ...recipe, imageUrl: photo }, url).image).toEqual([photo, 'https://example.com/pie.jpg']);
    expect(recipeData(shop, post('pie', { coverUrl: photo }), { ...recipe, imageUrl: photo }, url).image).toEqual([photo]);
  });

  it('cannot be closed early by a recipe’s words', () => {
    const [tag] = structuredDataTags([recipeData(shop, post('pie'), { ...recipe, name: '</script><script>alert(1)</script>' }, url)]);
    expect(tag).not.toContain('</script><script>');
  });
});

describe('bakeryData (LOCAL-01)', () => {
  it('describes the shop as a bakery with only the details customers already see', () => {
    expect(
      bakeryData({ ...shop, email: ' hi@example.com ', phone: '555-0100', socialUrls: ['https://instagram.com/annathan', 'javascript:alert(1)'] }),
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Bakery',
      '@id': 'https://example.com/#bakery',
      name: 'Annathan & Co',
      url: 'https://example.com/',
      logo: 'https://example.com/logo.png',
      image: 'https://example.com/logo.png',
      email: 'hi@example.com',
      telephone: '555-0100',
      sameAs: ['https://instagram.com/annathan'],
    });
  });

  it('leaves out blank contact details and a missing logo', () => {
    expect(bakeryData({ ...shop, logoUrl: '', email: '', phone: ' ' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Bakery',
      '@id': 'https://example.com/#bakery',
      name: 'Annathan & Co',
      url: 'https://example.com/',
    });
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
      index: { author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [{ slug: 'recipes', name: 'Recipes & more', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' }], posts: [post('a'), post('b')] },
    });
    expect(xml).toContain('<title>Annathan &amp; Co blog</title>');
    expect(xml).toContain('<guid isPermaLink="true">https://example.com/blog/a/</guid>');
    expect(xml).toContain('<pubDate>Sun, 20 Dec 2026 15:00:00 GMT</pubDate>');
    expect(xml).toContain('<category>Recipes &amp; more</category>');
    expect(xml.indexOf('/blog/a/')).toBeLessThan(xml.indexOf('/blog/b/'));
  });

  it('is still a valid, empty feed with no posts', () => {
    const xml = rssXml({ shop, description: 'Notes', index: { author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [], posts: [] } });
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
