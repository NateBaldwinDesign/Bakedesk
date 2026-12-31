import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildShopTheme } from '../src/logic/theme';
import { storefrontDataSchema } from '../src/logic/storefrontContracts';
import { NO_PUBLIC_BLOG_HOME, type BlogIndex } from '../src/logic/blogContracts';
import { insertPostBody, renderBlogPages } from '../src/blog/render';
import { blogOrigins, headerScript, parseBlogIndex, parsePostBody, parsePostRecipe, parsePublishedMenu, preparePosts } from './build-blog';
import { NO_BLOG_ADS } from '../src/logic/blogAds';
import { adSlotHtml } from '../src/blog/adSlots';

describe('blogOrigins', () => {
  it('puts the blog on the landing domain and links back to the shop', () => {
    expect(blogOrigins({ shopOrigin: 'https://shop.example.com', landingHosts: ['example.com', 'www.example.com'] })).toEqual({
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
    });
  });

  it('refuses a site with no landing domain', () => {
    expect(() => blogOrigins({ shopOrigin: 'https://shop.example.com', landingHosts: [] })).toThrow(/landing host/);
  });
});

describe('headerScript', () => {
  it("finds the header's script in the site build, or nothing", () => {
    expect(headerScript({ 'src/blog/client.tsx': { file: 'assets/blog-abc.js' } })).toBe('/assets/blog-abc.js');
    expect(headerScript({})).toBeUndefined();
  });
});

describe('parsePublishedMenu', () => {
  it('skips anything that is not a usable published menu', () => {
    expect(parsePublishedMenu({ error: 'not found' })).toBeNull();
    const stringValue = (text: string) => ({ stringValue: text });
    expect(
      parsePublishedMenu({ fields: { data: stringValue('{"shop":{}}'), publishedAt: stringValue('2026-12-28T00:00:00Z') } }),
    ).toBeNull();
  });
});

const copy = (dataJson: string) => ({
  fields: { data: { stringValue: dataJson }, publishedAt: { stringValue: '2026-12-28T00:00:00Z' } },
});

describe('parseBlogIndex', () => {
  it('reads the public list, and treats a missing or broken one as no posts yet', () => {
    expect(parseBlogIndex({ error: 'not found' })).toEqual(NO_POSTS);
    expect(parseBlogIndex(copy('not json'))).toEqual(NO_POSTS);
    expect(parseBlogIndex(copy('{"categories":[],"posts":[]}'))).toEqual(NO_POSTS);
  });
});

describe('parsePostBody', () => {
  it("returns the post's writing only when the copy is for that post", () => {
    const post = copy('{"slug":"sourdough","body":"<p>Hi</p>","updatedAt":"2026-12-28T00:00:00Z"}');
    expect(parsePostBody(post, 'sourdough')).toBe('<p>Hi</p>');
    expect(parsePostBody(post, 'other')).toBeNull();
    expect(parsePostBody(copy('oops'), 'sourdough')).toBeNull();
  });
});

describe('parsePostRecipe (BLOG-24)', () => {
  it("returns the post's recipe card, or null for an older post without one", () => {
    const recipe = { name: 'Pie', description: '', yield: '', prepMinutes: null, cookMinutes: null, ingredients: [{ heading: '', items: ['Flour'] }], steps: [{ heading: '', items: ['Bake.'] }], notes: [], imageUrl: '' };
    const withRecipe = copy(JSON.stringify({ slug: 'pie', body: '<p>Hi</p>', updatedAt: '2026-12-28T00:00:00Z', recipe }));
    expect(parsePostRecipe(withRecipe, 'pie')).toEqual(recipe);
    expect(parsePostRecipe(withRecipe, 'other')).toBeNull();
    expect(parsePostRecipe(copy('{"slug":"pie","body":"<p>Hi</p>","updatedAt":"2026-12-28T00:00:00Z"}'), 'pie')).toBeNull();
  });
});

describe('insertPostBody', () => {
  it('fills the marked place once and refuses a page without one', () => {
    expect(insertPostBody('<div data-post-body="">BAKEDESK-POST-BODY-GOES-HERE</div>', '<p>$& ok</p>')).toBe(
      '<div data-post-body=""><p>$& ok</p></div>',
    );
    expect(() => insertPostBody('<div></div>', '<p>x</p>')).toThrow(/no place/);
  });
});

// Node, not jsdom: the blog is built where there is no browser, so this also proves nothing reaches for `window`.
const ACCENT = '#2A6FA4';

const data = storefrontDataSchema.parse({
  shop: {
    name: 'Crumb & Co',
    tagline: 'Bread from the <farm>',
    announcement: '',
    paused: false,
    currency: 'USD',
    logoUrl: '',
    coverUrl: '',
    aboutText: '',
    aboutImageUrl: '',
    policiesText: '',
    contactEmail: '',
    contactPhone: '',
    socialLinks: [],
    businessDetails: '',
  },
  theme: buildShopTheme(ACCENT),
  categories: [],
  goods: [],
  faq: [],
  ordering: {
    today: '2026-12-28',
    rules: { paused: false, leadTimeDays: 0, maxOrdersPerDay: null, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [],
    questions: [],
    pickupAddress: '',
    deliveryOn: false,
    termsText: '',
    termsRequired: false,
    requestsOn: true,
  },
});

const NO_POSTS: BlogIndex = { author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [], posts: [] };

const render = (extra: { script?: string } = {}) =>
  renderBlogPages({
    ...extra,
    data,
    index: NO_POSTS,
    bodies: new Map(),
    siteOrigin: 'https://example.com',
    shopUrl: 'https://shop.example.com/',
    year: 2026,
    styles: ['/assets/blog.css'],
  })[0]!.text;

describe('renderBlogPages: the front page', () => {
  it('builds the page with the shop header, hero and footer, without a browser', () => {
    const html = render();
    expect(html).toContain('<title>Blog · Crumb &amp; Co</title>');
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/" />');
    expect(html).toContain('<link rel="stylesheet" href="/assets/blog.css" />');
    expect(html).toMatch(/<h1[^>]*>From the farm<\/h1>/);
    // The farmstand is only in the footer, and opens the shop in a new tab (NAV-03).
    expect(html).toMatch(/<a [^>]*href="https:\/\/shop.example.com\/farmstand"[^>]*target="_blank"[^>]*>Farmstand/);
    expect(html).toMatch(/©[^<]*(<!-- -->)?2026/);
    expect(html).not.toMatch(/<script[^>]*src=/);
  });

  it("includes the shop header's Dark mode and High contrast switches and their script (D-228)", () => {
    const html = render({ script: '/assets/blog-abc.js' });
    expect(html).toContain('<script type="module" src="/assets/blog-abc.js"></script>');
    expect(html).toContain('aria-label="Dark mode"');
    expect(html).toContain('aria-label="High contrast"');
    expect(html).toContain('href="/blog/"');
    const json = html.match(/<script type="application\/json" id="blog-header-data">(.*?)<\/script>/)?.[1] ?? '';
    // The tagline's "<farm>" must not be able to close the script tag early.
    expect(json).not.toContain('<');
    expect(JSON.parse(json)).toMatchObject({ shop: { name: 'Crumb & Co' }, menu: { pages: [{ label: 'Home' }] } });
  });

  it('puts the blog menu in the header, Home marked as this page, with no shop links (NAV-03)', () => {
    const html = render();
    const pages = html.match(/<nav aria-label="Pages"[^>]*>(.*?)<\/nav>/)?.[1] ?? '';
    expect([...pages.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((match) => match[1])).toEqual(['Home']);
    expect(pages).not.toContain('shop.example.com');
    expect(pages).toMatch(/<a href="\/blog\/"[^>]*aria-current="page"/);
  });

  it('carries the shop colors for both light and dark mode', () => {
    const html = render();
    const { light, dark } = data.theme.roles;
    expect(html).toContain('[data-mantine-color-scheme="dark"]');
    expect(html.toLowerCase()).toContain(light.background.toLowerCase());
    expect(html.toLowerCase()).toContain(dark.background.toLowerCase());
    expect(html).toContain("getItem('bakedesk:color-scheme')");
  });
});
const post = (slug: string, categorySlug: string) => ({
  slug,
  title: `Post ${slug}`,
  excerpt: `About ${slug}`,
  summary: '',
  categorySlug,
  coverUrl: '',
  coverAlt: '',
  disclosure: false,
  publishedAt: '2026-12-20T15:00:00Z',
  publishedOn: '2026-12-20',
  updatedAt: '2026-12-20T15:00:00Z',
  noAds: false,
  authorId: '',
});

describe('renderBlogPages: posts, categories and the about page', () => {
  const index: BlogIndex = {
    author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS,
    categories: [
      { slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' },
      { slug: 'homesteading', name: 'Homesteading', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' },
    ],
    posts: [post('sourdough', 'recipes'), post('missing-body', 'homesteading')],
  };
  const files = renderBlogPages({
    data: { ...data, shop: { ...data.shop, aboutText: 'We bake.' } },
    index,
    bodies: new Map([['sourdough', '<p>Feed the starter.</p><aside data-ad-slot="1" hidden aria-hidden="true"></aside>']]),
    siteOrigin: 'https://example.com',
    shopUrl: 'https://shop.example.com/',
    year: 2026,
    styles: [],
  });
  const byPath = new Map(files.map((file) => [file.path, file.text]));

  it('tells search the shop is a bakery on the front page and the about page (LOCAL-01)', () => {
    for (const path of ['blog/index.html', 'blog/about/index.html']) expect(byPath.get(path)).toContain('"@type":"Bakery"');
    expect(byPath.get('blog/category/recipes/index.html')).not.toContain('"@type":"Bakery"');
  });

  it('makes a page for each post with writing, each used category and the about page', () => {
    expect([...byPath.keys()].sort()).toEqual([
      'blog/about/index.html',
      'blog/category/recipes/index.html',
      'blog/index.html',
      'blog/privacy/index.html',
      'blog/sourdough/index.html',
      'robots.txt',
      'rss.xml',
      'sitemap.xml',
    ]);
  });

  it('gives the post page share-preview tags, article data and the feed link', () => {
    const html = byPath.get('blog/sourdough/index.html') ?? '';
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain('<meta property="og:url" content="https://example.com/blog/sourdough/" />');
    expect(html).toContain('<meta property="article:published_time" content="2026-12-20T15:00:00Z" />');
    expect(html).toContain('href="/rss.xml"');
    const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]!));
    expect(data[0]).toMatchObject({ '@type': 'BlogPosting', headline: 'Post sourdough', articleSection: 'Recipes', datePublished: '2026-12-20T15:00:00Z' });
    expect(data[0].author.url).toBe('https://example.com/blog/about/');
    expect(data[1].itemListElement.map((item: { name: string }) => item.name)).toEqual(['Blog', 'Recipes', 'Post sourdough']);
  });

  it('lists every page in the sitemap, the landing page first, with change dates for posts', () => {
    const sitemap = byPath.get('sitemap.xml') ?? '';
    const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    expect(urls).toEqual([
      'https://example.com/',
      'https://example.com/blog/',
      'https://example.com/blog/sourdough/',
      'https://example.com/blog/category/recipes/',
      'https://example.com/blog/about/',
      'https://example.com/blog/privacy/',
    ]);
    expect(sitemap).toContain('<url><loc>https://example.com/blog/sourdough/</loc><lastmod>2026-12-20T15:00:00Z</lastmod></url>');
  });

  it('points robots.txt at the sitemap on the landing address', () => {
    expect(byPath.get('robots.txt')).toContain('Sitemap: https://example.com/sitemap.xml');
  });

  it('puts the writing in the post page, with its own address, and no ad spaces while ads are off (BLOG-23)', () => {
    const html = byPath.get('blog/sourdough/index.html') ?? '';
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/sourdough/" />');
    expect(html).toMatch(/<h1[^>]*>Post sourdough<\/h1>/);
    expect(html).toContain('<p>Feed the starter.</p>');
    expect(html).not.toContain('data-ad-');
    expect(html).not.toContain('adsbygoogle');
    expect(html).not.toContain('BAKEDESK-POST-BODY-GOES-HERE');
  });

  it("shows the blog's own About the author words and photo when the baker wrote them (BLOG-14)", () => {
    const pages = renderBlogPages({
      data: { ...data, shop: { ...data.shop, aboutText: 'Shop story.' } },
      index: { ...index, author: { text: 'Nate writes here.', imageUrl: 'https://example.com/blog/photos/nate.jpg' } },
      bodies: new Map(index.posts.map((item) => [item.slug, '<p>x</p>'])),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    });
    const html = pages.find((file) => file.path === 'blog/sourdough/index.html')!.text;
    expect(html).toMatch(/About the author[\s\S]*src="https:\/\/example.com\/blog\/photos\/nate.jpg"[\s\S]*Nate writes here\./);
    expect(html.slice(html.indexOf('About the author'))).not.toContain('Shop story.');
  });

  it("shows each post's own author by name, with their words and photo and never the shop's (BLOG-AUTHORS-01)", () => {
    const pages = renderBlogPages({
      data: { ...data, shop: { ...data.shop, aboutText: 'Shop story.' } },
      index: {
        ...index,
        author: { text: 'Nate writes here.', imageUrl: 'https://example.com/blog/photos/nate.jpg' },
        authors: [
          { id: 'a1', name: 'Anna <b>', text: 'Anna gardens.', imageUrl: 'https://example.com/blog/photos/anna.jpg' },
          { id: 'a2', name: 'Ben', text: '', imageUrl: '' },
        ],
        posts: [{ ...post('kale', ''), authorId: 'a1' }, { ...post('eggs', ''), authorId: 'a2' }, post('pie', '')],
      },
      bodies: new Map(['kale', 'eggs', 'pie'].map((slug) => [slug, '<p>x</p>'])),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    });
    const page = (slug: string) => pages.find((file) => file.path === `blog/${slug}/index.html`)!.text;
    const kale = page('kale');
    expect(kale).toMatch(/By <a[^>]*href="#post-author"[^>]*>Anna &lt;b&gt;<\/a>/);
    expect(kale).toMatch(/About the author[\s\S]*id="post-author"[^>]*>Anna &lt;b&gt;<[\s\S]*photos\/anna.jpg[\s\S]*Anna gardens\./);
    expect(kale).toContain('"author":{"@type":"Person"');
    expect(kale).not.toContain('nate.jpg');
    // No words: a name at the top, with no section to jump to.
    const eggs = page('eggs');
    expect(eggs).toMatch(/By (<!-- -->)?Ben/);
    expect(eggs).not.toContain('About the author');
    expect(eggs).not.toContain('nate.jpg');
    expect(page('pie')).toContain('Nate writes here.');
    expect(page('pie')).not.toContain('"@type":"Person"');
  });

  it('fills in breadcrumbs, byline, share links, the author box and Keep reading by itself (BLOG-08, BLOG-29)', () => {
    const many: BlogIndex = { ...index, posts: [{ ...post('sourdough', 'recipes'), disclosure: true }, post('rye', 'recipes'), post('hens', 'homesteading')] };
    const body = '<h2 id="feed">Feed</h2><p>a</p><h2 id="mix">Mix</h2><p>b</p><h2 id="bake">Bake</h2>';
    const pages = renderBlogPages({
      data: { ...data, shop: { ...data.shop, aboutText: 'We bake.' } },
      index: many,
      bodies: new Map(many.posts.map((item) => [item.slug, item.slug === 'sourdough' ? body : '<p>x</p>'])),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    });
    const html = pages.find((file) => file.path === 'blog/sourdough/index.html')!.text;
    expect(html).toMatch(/<nav aria-label="Breadcrumb">[\s\S]*href="\/blog\/"[\s\S]*href="\/blog\/category\/recipes\/"/);
    expect(html).toMatch(/By <a[^>]*href="\/blog\/about\/"[^>]*>Crumb &amp; Co<\/a>/);
    expect(html).toContain('<time dateTime="2026-12-20">December 20, 2026</time>');
    expect(html).toMatch(/In this post[\s\S]*href="#feed"[\s\S]*href="#mix"[\s\S]*href="#bake"/);
    expect(html).toContain('https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fexample.com%2Fblog%2Fsourdough%2F');
    // About the author: a full-width section after the post, with the shop's Our story until the baker writes their own.
    expect(html).toMatch(/data-post-body[\s\S]*<\/article>[\s\S]*About the author[\s\S]*Crumb &amp; Co[\s\S]*We bake\.[\s\S]*More about us[\s\S]*Keep reading/);
    // Keep reading: only the same category, then a link to the whole category, before the footer.
    const keep = html.slice(html.indexOf('Keep reading<'), html.indexOf('<footer'));
    expect(keep).toContain('href="/blog/rye/"');
    expect(keep).not.toContain('href="/blog/hens/"');
    expect(keep).not.toContain('href="/blog/sourdough/"');
    expect(keep).toMatch(/<a[^>]*href="\/blog\/category\/recipes\/"[^>]*>[\s\S]*More from Recipes/);
    // Every card there is the same category, so it doesn't repeat it.
    expect(keep).not.toMatch(/postCategory/);
    const hens = pages.find((file) => file.path === 'blog/hens/index.html')!.text;
    expect(hens).not.toContain('Keep reading');
    expect(hens).toMatch(/<a[^>]*href="\/blog\/category\/homesteading\/"[^>]*>[\s\S]*More from Homesteading/);
    // The header band holds the breadcrumbs, title, byline and share buttons, ahead of the writing.
    expect(html).toMatch(/data-page-heading[^>]*>[\s\S]*Breadcrumb[\s\S]*<h1[\s\S]*By <a[\s\S]*aria-label="Pin on Pinterest"[\s\S]*data-post-body/);
    // The share buttons are the small size.
    expect(html).toMatch(/<a[^>]*data-size="compact-sm"[^>]*aria-label="Pin on Pinterest"|<a[^>]*aria-label="Pin on Pinterest"[^>]*data-size="compact-sm"/);
    expect(html).toContain('This post may contain affiliate links.');
    // A short post has no table of contents.
    expect(pages.find((file) => file.path === 'blog/rye/index.html')!.text).not.toContain('In this post');
    expect(pages.find((file) => file.path === 'blog/rye/index.html')!.text).not.toContain('affiliate links');
  });

  it('never links to a post whose writing could not be read', () => {
    for (const html of byPath.values()) expect(html).not.toContain('/blog/missing-body/');
  });
});

describe('renderBlogPages: the site menu (NAV-01)', () => {
  const index: BlogIndex = {
    author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS,
    categories: [
      { slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' },
      { slug: 'homesteading', name: 'Homesteading', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' },
      { slug: 'empty', name: 'Empty', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' },
    ],
    posts: [post('sourdough', 'recipes'), post('chickens', 'homesteading')],
  };
  const openDrop = {
    dropId: 'd1', name: 'Holiday pies', message: '', state: 'open' as const, opensOn: '2026-12-20', closesOn: '2026-12-30',
    pickupDate: '2026-12-31', goods: [], photoUrl: '', featured: [], theme: null, hideFarmstand: false,
  };
  const farmstand = { items: [] };
  const build = (shop = data) =>
    new Map(
      renderBlogPages({
        data: shop,
        index,
        bodies: new Map(index.posts.map((item) => [item.slug, '<p>Words.</p>'])),
        siteOrigin: 'https://example.com',
        shopUrl: 'https://shop.example.com/',
        year: 2026,
        styles: [],
      }).map((file) => [file.path, file.text]),
    );
  const menuOf = (html: string) =>
    JSON.parse(html.match(/<script type="application\/json" id="blog-header-data">(.*?)<\/script>/)?.[1] ?? 'null').menu as {
      pages: { label: string; href: string; current?: string }[];
    };

  it('goes page to page: Home, then the categories with posts (NAV-03)', () => {
    expect(menuOf(build().get('blog/index.html') ?? '').pages).toEqual([
      { label: 'Home', href: '/blog/', current: 'page' },
      { label: 'Recipes', href: '/blog/category/recipes/' },
      { label: 'Homesteading', href: '/blog/category/homesteading/' },
    ]);
  });

  it("marks a category's own page, and a post's category, in the menu", () => {
    const pages = build();
    const category = menuOf(pages.get('blog/category/homesteading/index.html') ?? '');
    expect(category.pages.filter((link) => link.current)).toEqual([{ label: 'Homesteading', href: '/blog/category/homesteading/', current: 'page' }]);
    const postMenu = menuOf(pages.get('blog/sourdough/index.html') ?? '');
    expect(postMenu.pages.filter((link) => link.current)).toEqual([{ label: 'Recipes', href: '/blog/category/recipes/', current: 'true' }]);
  });

  it('keeps the shop out of the menu even while a drop is open', () => {
    const menu = menuOf(build(storefrontDataSchema.parse({ ...data, drops: [openDrop], farmstand })).get('blog/index.html') ?? '');
    expect(menu.pages.map((link) => link.label)).toEqual(['Home', 'Recipes', 'Homesteading']);
  });
});

describe('renderBlogPages: category cards, latest posts and category pages (BLOG-17)', () => {
  const pages = (index: BlogIndex) =>
    new Map(
      renderBlogPages({ data, index, bodies: new Map(index.posts.map((item) => [item.slug, '<p>Words.</p>'])), siteOrigin: 'https://example.com', shopUrl: 'https://shop.example.com/', year: 2026, styles: [] }).map(
        (file) => [file.path, file.text],
      ),
    );
  type Category = BlogIndex['categories'][number];
  const recipes: Category = { slug: 'recipes', name: 'Recipes', description: 'From our oven.', coverUrl: '/blog-photos/shelf.jpg', icons: [], headingStyle: 'darkAccent', invitation: '' };
  const garden: Category = { slug: 'garden', name: 'Garden', description: '', coverUrl: '', icons: ['wheat', 'egg', 'cookie'], headingStyle: 'page', invitation: '' };
  const empty: Category = { slug: 'empty', name: 'Empty', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' };
  const posts = Array.from({ length: 8 }, (_, n) => post(`p${n}`, n < 5 ? 'recipes' : n === 5 ? 'garden' : ''));

  it('shows a card for each category with posts, with its count, then only the six newest posts', () => {
    const html = pages({ author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [recipes, garden, { ...empty, icons: [...garden.icons] }], posts }).get('blog/index.html') ?? '';
    expect(html).toMatch(/<h2[^>]*>Categories<\/h2>/);
    expect(html).toContain('Browse by interest');
    expect(html).toMatch(/<h2[^>]*>Latest posts<\/h2>/);
    expect(html).toContain('See what’s new');
    // Two sections: the topics sit in a raised band, then the latest posts start a plain band of their own.
    const bands = (part: string) => part.match(/<div[^>]*class="[^"]*band[^"]*"[^>]*>/g) ?? [];
    expect(bands(html.slice(0, html.indexOf('Browse by interest'))).at(-1)).toContain('data-raised');
    const latestBand = bands(html.slice(html.indexOf('Browse by interest'), html.indexOf('Latest posts<'))).at(-1);
    expect(latestBand).toBeDefined();
    expect(latestBand).not.toContain('data-raised');
    expect(html).toContain('href="/blog/category/recipes/"');
    expect(html).toContain('5 posts');
    expect(html).toContain('href="/blog/category/garden/"');
    expect(html).toContain('1 post<');
    expect(html).not.toContain('/blog/category/empty/');
    expect(html).toContain('src="/blog-photos/shelf.jpg"');
    for (const n of [0, 5]) expect(html).toContain(`href="/blog/p${n}/"`);
    for (const n of [6, 7]) expect(html).not.toContain(`href="/blog/p${n}/"`);
    expect(html.match(/>Read more</g)).toHaveLength(6);
    // Latest posts mix categories, so each card names its own (BLOG-29).
    const latest = html.slice(html.indexOf('Latest posts<'));
    expect(latest).toMatch(/<a[^>]*href="\/blog\/p0\/"[^>]*>(?:(?!<\/a>)[\s\S])*Recipes/);
    expect(latest).toMatch(/<a[^>]*href="\/blog\/p5\/"[^>]*>(?:(?!<\/a>)[\s\S])*Garden/);
  });

  it('lets the shared card rule pull a category card picture flush to the top edge', async () => {
    const { JSDOM } = await import('jsdom');
    const css = await readFile(join(process.cwd(), 'src/theme/design.css'), 'utf8');
    const selector = css.match(/(\.mantine-Card-root[^{]*:first-child)\s*\{/)?.[1] ?? '';
    expect(selector).not.toBe('');
    const html = pages({ author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [recipes, garden], posts }).get('blog/index.html') ?? '';
    const document = new JSDOM(html).window.document;
    const pictures = [...document.querySelectorAll(selector)].map((section) => section.closest('a')?.getAttribute('href'));
    expect(pictures).toEqual(expect.arrayContaining(['/blog/category/recipes/', '/blog/category/garden/']));
  });

  it('shows just the latest posts when no category has posts, and the waiting message with no posts', () => {
    const latest = pages({ author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [empty], posts: [post('only', '')] }).get('blog/index.html') ?? '';
    expect(latest).not.toContain('Browse by interest');
    expect(latest).toMatch(/<h2[^>]*>Latest posts<\/h2>/);
    const none = pages(NO_POSTS).get('blog/index.html') ?? '';
    expect(none).toContain('Check back soon.');
    expect(none).not.toContain('Latest posts');
  });

  it('gives a category page its large heading, its own posts as cards and links to the other categories', () => {
    const byPath = pages({ author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [recipes, garden], posts });
    const html = byPath.get('blog/category/recipes/index.html') ?? '';
    expect(html).toMatch(/<header[^>]*data-category-heading[^>]*>/);
    expect(html).toMatch(/<header[^>]*data-mantine-color-scheme="dark"/);
    expect(html).toMatch(/<h1[^>]*>Recipes<\/h1>/);
    expect(html).toContain('From our oven.');
    for (const n of [0, 4]) expect(html).toContain(`href="/blog/p${n}/"`);
    expect(html).not.toContain('href="/blog/p5/"');
    expect(html).toContain('aria-label="Other categories"');
    const gardenPage = byPath.get('blog/category/garden/index.html') ?? '';
    expect(gardenPage).not.toMatch(/<header[^>]*data-dark-accent/);
    expect(gardenPage.match(/<svg/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});

describe('renderBlogPages: the front page hero (BLOG-20)', () => {
  const shopHero = storefrontDataSchema.parse({
    ...data,
    shop: { ...data.shop, tagline: 'Shop tagline here', heroText: 'Shop hero words', heroEyebrow: 'Shop eyebrow', coverUrl: '/shop-cover.jpg', logoUrl: '/shop-logo.png' },
  });
  const front = (index: BlogIndex) =>
    renderBlogPages({
      data: shopHero,
      index,
      bodies: new Map(index.posts.map((item) => [item.slug, '<p>Words.</p>'])),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    })[0]!.text;
  const hero = (html: string) => html.match(/<section[^>]*aria-labelledby="blog-hero-title"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const recipes = { slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page' as const, invitation: '' };

  it('shows only "From the farm" by default, and nothing from the shop’s own hero', () => {
    const html = front(NO_POSTS);
    const top = hero(html);
    expect(top).toMatch(/<h1[^>]*id="blog-hero-title"[^>]*>From the farm<\/h1>/);
    for (const shopWords of ['Shop tagline here', 'Shop hero words', 'Shop eyebrow', '/shop-cover.jpg', '/shop-logo.png']) expect(top).not.toContain(shopWords);
    expect(top).not.toContain('<img');
    expect(top).not.toContain('<svg');
    expect(top).not.toContain('<a ');
    // The header's settings script carries the whole shop for the switches; the page itself must not show the shop hero.
    const page = html.replace(/<script[\s\S]*?<\/script>/g, '');
    for (const shopWords of ['Shop tagline here', 'Shop hero words', 'Shop eyebrow']) expect(page).not.toContain(shopWords);
  });

  it('puts the hero on the accent tint only when the baker picks it (HOME-BG-01)', () => {
    const section = (html: string) => html.match(/<section[^>]*aria-labelledby="blog-hero-title"[^>]*>/)?.[0] ?? '';
    expect(section(front(NO_POSTS))).not.toContain('data-accent');
    expect(section(front({ ...NO_POSTS, home: { ...NO_PUBLIC_BLOG_HOME, background: 'accent' } }))).toContain('data-accent');
  });

  it('shows the blog’s own eyebrow, heading, words, photo, icons and buttons as links', () => {
    const html = front({
      ...NO_POSTS,
      categories: [recipes],
      posts: [post('pie', 'recipes')],
      home: {
        eyebrow: 'Welcome in',
        heading: 'Notes & <crumbs>',
        text: 'Bread, hens and a garden.',
        imageUrl: 'https://example.com/blog/photos/hero.jpg',
        icons: ['wheat', 'egg', 'carrot'],
        buttons: [
          { label: 'Recipes', destination: 'category', categorySlug: 'recipes', url: '' },
          { label: 'Visit the shop', destination: 'shop', categorySlug: '', url: '' },
        ],
        featured: null,
        background: 'plain',
      },
    });
    const top = hero(html);
    expect(top).toContain('Welcome in');
    expect(top).toMatch(/<h1[^>]*>Notes &amp; &lt;crumbs&gt;<\/h1>/);
    expect(top).toContain('Bread, hens and a garden.');
    expect(top).toContain('src="https://example.com/blog/photos/hero.jpg"');
    expect(top.match(/<svg/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    const links = [...top.matchAll(/<a [^>]*href="([^"]*)"[^>]*>[\s\S]*?<\/a>/g)];
    expect(links.map((match) => match[1])).toEqual(['/blog/category/recipes/', 'https://shop.example.com/']);
    expect(links[0]![0]).toContain('data-variant="filled"');
    expect(links[1]![0]).toContain('data-variant="outline"');
    // The shop is the other site: a new tab, said out loud (NAV-03).
    expect(links[0]![0]).not.toContain('target=');
    expect(links[1]![0]).toContain('target="_blank"');
    expect(links[1]![0]).toContain('(opens in a new tab)');
    expect(html).toContain('<meta property="og:image" content="https://example.com/blog/photos/hero.jpg"');
  });

  it('hides a button with no words, no posts to jump to, a missing category or an address that isn’t https', () => {
    const button = (label: string, destination: 'category' | 'latest' | 'shop' | 'web', extra: { categorySlug?: string; url?: string } = {}) => ({
      label,
      destination,
      categorySlug: extra.categorySlug ?? '',
      url: extra.url ?? '',
    });
    const withPosts = { ...NO_POSTS, categories: [recipes], posts: [post('pie', 'recipes')] };
    const links = (index: BlogIndex) => [...hero(front(index)).matchAll(/<a [^>]*href="([^"]*)"/g)].map((match) => match[1]);
    expect(links({ ...withPosts, home: { ...NO_PUBLIC_BLOG_HOME, buttons: [button('  ', 'shop'), button('New posts', 'latest')] } })).toEqual(['#blog-latest']);
    expect(links({ ...NO_POSTS, home: { ...NO_PUBLIC_BLOG_HOME, buttons: [button('New posts', 'latest'), button('Gone', 'category', { categorySlug: 'gone' })] } })).toEqual([]);
    expect(links({ ...withPosts, home: { ...NO_PUBLIC_BLOG_HOME, buttons: [button('Old', 'web', { url: 'http://example.com' }), button('Hens', 'web', { url: 'https://example.com/hens' })] } })).toEqual([
      'https://example.com/hens',
    ]);
  });
});

const blogPage = (slug: string, changes: Partial<BlogIndex['pages'][number]> = {}): BlogIndex['pages'][number] => ({
  slug,
  title: slug === 'our-story' ? 'Our story' : `Page ${slug}`,
  excerpt: '',
  summary: '',
  coverUrl: '',
  coverAlt: '',
  noAds: true,
  showInMenu: false,
  updatedAt: '2026-12-21T15:00:00Z',
  ...changes,
});

describe('renderBlogPages: Our story on the front page (BLOG-26, PAGES-01)', () => {
  const site = (shop: Partial<typeof data.shop>, index: BlogIndex = { ...NO_POSTS, posts: [post('pie', '')] }) =>
    new Map(
      renderBlogPages({
        data: { ...data, shop: { ...data.shop, ...shop } },
        index,
        bodies: new Map([...index.posts, ...index.pages].map((item) => [item.slug, '<p>Words.</p>'])),
        siteOrigin: 'https://example.com',
        shopUrl: 'https://shop.example.com/',
        year: 2026,
        styles: [],
      }).map((file) => [file.path, file.text]),
    );
  const story = (html: string) => html.match(/<section[^>]*aria-labelledby="blog-our-story"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const withStory: BlogIndex = { ...NO_POSTS, posts: [post('pie', '')], pages: [blogPage('our-story')] };

  it('shows the shop’s About words and photo after the latest posts, with the button to the published Our story page', () => {
    const pages = site({ aboutText: 'We bake & <farm>.', aboutImageUrl: 'https://example.com/about.jpg' }, withStory);
    const html = pages.get('blog/index.html') ?? '';
    const section = story(html);
    expect(section).toContain('Who we are');
    expect(section).toMatch(/<h2[^>]*>About<\/h2>/);
    expect(section).toContain('We bake &amp; &lt;farm&gt;.');
    expect(section).toContain('src="https://example.com/about.jpg"');
    expect(section).toMatch(/<a [^>]*href="\/blog\/our-story\/"[^>]*>[\s\S]*?Read our full story/);
    expect(html.indexOf('Latest posts<')).toBeLessThan(html.indexOf('aria-labelledby="blog-our-story"'));
    expect(pages.get('blog/about/index.html')).toMatch(/href="\/blog\/our-story\/"[^>]*>[\s\S]*?Read our full story/);
    expect(pages.get('blog/pie/index.html')).toMatch(/<a [^>]*href="\/blog\/our-story\/"[^>]*>More about us/);
  });

  it('shows no button until Our story is published, and no About section without About words', () => {
    const pages = site({ aboutText: 'We bake.', aboutLinkUrl: 'https://annathanfarms.com/about' });
    const section = story(pages.get('blog/index.html') ?? '');
    expect(section).toContain('We bake.');
    expect(section).not.toContain('Read our full story');
    expect(section).not.toContain('<a ');
    expect(pages.get('blog/pie/index.html')).toMatch(/<a [^>]*href="\/blog\/about\/"[^>]*>More about us/);
    expect(site({ aboutText: '  ' }, withStory).get('blog/index.html')).not.toContain('blog-our-story');
    expect(story(site({ aboutText: 'We bake.' }, NO_POSTS).get('blog/index.html') ?? '')).toContain('We bake.');
  });
});

describe('renderBlogPages: Pages (PAGES-01)', () => {
  const index: BlogIndex = {
    ...NO_POSTS,
    ads: { on: true, publisherId: 'ca-pub-1234567890123456', slotId: '9876543210' },
    posts: [post('pie', '')],
    pages: [
      blogPage('our-story', { showInMenu: true, coverUrl: 'https://example.com/barn.jpg', coverAlt: 'The barn' }),
      blogPage('wholesale', { noAds: false }),
      blogPage('lost'),
    ],
  };
  const long = [1, 2, 3].map((n) => `<p>Part ${n}.</p>${adSlotHtml(n)}`).join('');
  const byPath = new Map(
    renderBlogPages({
      data,
      index,
      bodies: new Map([['pie', '<p>Pie.</p>'], ['our-story', `<p>How we got here.</p>${long}`], ['wholesale', long]]),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    }).map((file) => [file.path, file.text]),
  );

  it('builds each Page with its writing at /blog/<slug>/, without a date, category or share buttons', () => {
    const html = byPath.get('blog/our-story/index.html') ?? '';
    expect(html).toMatch(/<h1[^>]*>Our story<\/h1>/);
    expect(html).toContain('<p>How we got here.</p>');
    expect(html).toContain('src="https://example.com/barn.jpg"');
    expect(html).toContain('alt="The barn"');
    expect(html).not.toContain('<time');
    expect(html).not.toContain('aria-label="Breadcrumb"');
    expect(html).not.toContain('Share this post');
    expect(byPath.has('blog/lost/index.html')).toBe(false);
  });

  it('shows ads on a Page only with No ads off', () => {
    expect(byPath.get('blog/our-story/index.html')).not.toContain('adsbygoogle');
    expect(byPath.get('blog/wholesale/index.html')).toContain('adsbygoogle');
  });

  it('adds menu Pages after the categories in every page’s menu, marking the one being read', () => {
    const links = (path: string) => {
      const json = byPath.get(path)?.match(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '{}';
      return (JSON.parse(json) as { menu: { pages: { label: string; href: string; current?: string }[] } }).menu.pages;
    };
    expect(links('blog/index.html').at(0)).toEqual({ label: 'Home', href: '/blog/', current: 'page' });
    expect(links('blog/index.html').at(-1)).toEqual({ label: 'Our story', href: '/blog/our-story/' });
    expect(links('blog/our-story/index.html').filter((link) => link.current)).toEqual([{ label: 'Our story', href: '/blog/our-story/', current: 'page' }]);
    expect(links('blog/index.html').map((link) => link.label)).not.toContain('Wholesale');
  });

  it('lists Pages in the sitemap but never in the feed or the latest posts', () => {
    expect(byPath.get('sitemap.xml')).toContain('<loc>https://example.com/blog/our-story/</loc>');
    expect(byPath.get('sitemap.xml')).toContain('<loc>https://example.com/blog/wholesale/</loc>');
    expect(byPath.get('rss.xml')).toContain('/blog/pie/');
    expect(byPath.get('rss.xml')).not.toContain('our-story');
    expect(byPath.get('blog/index.html')).not.toContain('href="/blog/wholesale/"');
  });
});

describe('renderBlogPages: category invitations (BLOG-28)', () => {
  const pages = (index: BlogIndex) =>
    new Map(
      renderBlogPages({ data, index, bodies: new Map(index.posts.map((item) => [item.slug, '<p>Words.</p>'])), siteOrigin: 'https://example.com', shopUrl: 'https://shop.example.com/', year: 2026, styles: [] }).map(
        (file) => [file.path, file.text],
      ),
    );
  const category = (slug: string, invitation: string) => ({ slug, name: slug.toUpperCase(), description: `About ${slug}.`, coverUrl: '', icons: [], headingStyle: 'page' as const, invitation });

  it('shows the invitation under the name on the card and the category page, and nothing when it’s blank', () => {
    const site = pages({ ...NO_POSTS, categories: [category('recipes', 'Bake along with <us>.'), category('garden', '')], posts: [post('pie', 'recipes'), post('kale', 'garden')] });
    // Past the header, whose menu also links each category (NAV-03).
    const card = (html: string, slug: string) => html.slice(html.indexOf('<main')).match(new RegExp(`<a[^>]*href="/blog/category/${slug}/"[^>]*>([\\s\\S]*?)</a>`))?.[1] ?? '';
    const home = site.get('blog/index.html') ?? '';
    const recipesCard = card(home, 'recipes');
    expect(recipesCard).toContain('Bake along with &lt;us&gt;.');
    expect(recipesCard.indexOf('RECIPES')).toBeLessThan(recipesCard.indexOf('Bake along'));
    expect(recipesCard).toContain('data-line-clamp');
    expect(card(home, 'garden')).not.toMatch(/Bake along/);
    const page = site.get('blog/category/recipes/index.html') ?? '';
    expect(page).toMatch(/<h1[^>]*>RECIPES<\/h1>[\s\S]*Bake along with &lt;us&gt;\.[\s\S]*About recipes\./);
    expect(site.get('blog/category/garden/index.html')).not.toContain('Bake along');
  });
});

describe('renderBlogPages: the Featured story (BLOG-27)', () => {
  const recipes = { slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page' as const, invitation: '' };
  const front = (index: BlogIndex) =>
    renderBlogPages({
      data,
      index,
      bodies: new Map(index.posts.map((item) => [item.slug, '<p>Words.</p>'])),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    })[0]!.text;
  const featured = (html: string) => html.match(/<section[^>]*aria-labelledby="blog-featured"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const posts = [{ ...post('pie', 'recipes'), coverUrl: '/pie.jpg', coverAlt: 'A pie' }, post('hens', ''), post('bread', 'recipes')];
  const home = { ...NO_PUBLIC_BLOG_HOME, featured: { slug: 'pie', eyebrow: 'Start here', heading: 'A good <place>', text: 'Where we began.' } };

  it('shows its own section after the top and before the categories, with the post large, and leaves it out of the latest posts', () => {
    const html = front({ ...NO_POSTS, categories: [recipes], posts, home });
    const section = featured(html);
    expect(section).toContain('Start here');
    expect(section).toMatch(/<h2[^>]*id="blog-featured"[^>]*>A good &lt;place&gt;<\/h2>/);
    expect(section).toContain('Where we began.');
    expect(section).toMatch(/<a [^>]*href="\/blog\/pie\/"/);
    expect(section).toContain('src="/pie.jpg"');
    expect(section).toContain('Recipes');
    expect(section).toContain('December 20, 2026');
    expect(section).toContain('Read more');
    expect(html.indexOf('aria-labelledby="blog-hero-title"')).toBeLessThan(html.indexOf('aria-labelledby="blog-featured"'));
    expect(html.indexOf('aria-labelledby="blog-featured"')).toBeLessThan(html.indexOf('Browse by interest'));
    expect(html.match(/href="\/blog\/pie\/"/g)).toHaveLength(1);
    // The bands take turns: the featured story raised, the categories plain, the latest posts raised.
    const bandBefore = (marker: string) => html.slice(0, html.indexOf(marker)).match(/<div[^>]*class="[^"]*band[^"]*"[^>]*>/g)?.at(-1) ?? '';
    expect(bandBefore('aria-labelledby="blog-featured"')).toContain('data-raised');
    expect(bandBefore('Browse by interest')).not.toContain('data-raised');
    expect(bandBefore('Latest posts<')).toContain('data-raised');
  });

  it('leaves the section out when no post is picked or the post isn’t in the published list, and skips a blank eyebrow and words', () => {
    expect(front({ ...NO_POSTS, posts }).includes('blog-featured')).toBe(false);
    expect(front({ ...NO_POSTS, posts, home: { ...home, featured: { ...home.featured, slug: 'gone' } } }).includes('blog-featured')).toBe(false);
    const section = featured(front({ ...NO_POSTS, posts, home: { ...home, featured: { slug: 'hens', eyebrow: '', heading: 'Begin', text: '' } } }));
    expect(section).not.toContain('Start here');
    expect(section).toMatch(/<h2[^>]*>Begin<\/h2>/);
    expect(section).not.toContain('<img');
  });
});

describe('preparePosts (BLOG-06)', () => {
  const cover = `https://drive.google.com/thumbnail?id=${'c'.repeat(33)}&sz=w1000`;
  const inside = `https://drive.google.com/thumbnail?id=${'d'.repeat(33)}&sz=w1000`;
  const author = `https://drive.google.com/thumbnail?id=${'e'.repeat(33)}&sz=w1000`;
  const shelf = `https://drive.google.com/thumbnail?id=${'f'.repeat(33)}&sz=w1000`;
  const hero = `https://drive.google.com/thumbnail?id=${'g'.repeat(33)}&sz=w1000`;
  const anna = `https://drive.google.com/thumbnail?id=${'j'.repeat(33)}&sz=w1000`;
  const barn = `https://drive.google.com/thumbnail?id=${'h'.repeat(33)}&sz=w1000`;
  const listed = (coverUrl: string): BlogIndex => ({
    author: { text: 'We bake.', imageUrl: author },
    authors: [{ id: 'a1', name: 'Anna', text: '', imageUrl: anna }, { id: 'a2', name: 'Ben', text: '', imageUrl: '' }],
    home: { ...NO_PUBLIC_BLOG_HOME, imageUrl: hero },
    pages: [{ slug: 'our-story', title: 'Our story', excerpt: '', summary: '', coverUrl: barn, coverAlt: '', noAds: true, showInMenu: true, updatedAt: '2026-12-01T10:00:00.000Z' }],
    categories: [
      { slug: 'recipes', name: 'Recipes', description: '', coverUrl: shelf, icons: [], headingStyle: 'page', invitation: '' },
      { slug: 'garden', name: 'Garden', description: '', coverUrl: '', icons: ['carrot'], headingStyle: 'page', invitation: '' },
    ],
    posts: [{ slug: 'pie', title: 'Pie', excerpt: '', summary: '', categorySlug: '', coverUrl, coverAlt: '', disclosure: false, publishedAt: '2026-12-01T10:00:00.000Z', publishedOn: '2026-12-01', updatedAt: '2026-12-01T10:00:00.000Z', noAds: false, authorId: 'a1' }],
    ads: NO_BLOG_ADS,
  });

  it('copies Drive photos into the site, with a full address for the cover and a path in the writing', async () => {
    const siteDir = await mkdtemp(join(tmpdir(), 'bakedesk-photos-'));
    try {
      const { index, bodies } = await preparePosts({
        index: listed(cover),
        bodies: new Map([['pie', `<p><img src="${inside}" alt="Crust"></p>`]]),
        siteDir,
        siteOrigin: 'https://example.com',
        download: async () => ({ bytes: new Uint8Array([255, 216]), type: 'image/jpeg' }),
      });
      expect(index.posts[0]!.coverUrl).toBe(`https://example.com/blog/photos/${'c'.repeat(33)}.jpg`);
      expect(bodies.get('pie')).toContain(`src="/blog/photos/${'d'.repeat(33)}.jpg"`);
      expect(index.author.imageUrl).toBe(`https://example.com/blog/photos/${'e'.repeat(33)}.jpg`);
      expect(index.authors.map((item) => item.imageUrl)).toEqual([`https://example.com/blog/photos/${'j'.repeat(33)}.jpg`, '']);
      expect(index.home.imageUrl).toBe(`https://example.com/blog/photos/${'g'.repeat(33)}.jpg`);
      expect(index.pages[0]!.coverUrl).toBe(`https://example.com/blog/photos/${'h'.repeat(33)}.jpg`);
      expect(index.categories.map((category) => category.coverUrl)).toEqual([`https://example.com/blog/photos/${'f'.repeat(33)}.jpg`, '']);
      expect([...(await readFile(join(siteDir, `blog/photos/${'c'.repeat(33)}.jpg`)))]).toEqual([255, 216]);
    } finally {
      await rm(siteDir, { recursive: true, force: true });
    }
  });

  it('keeps Drive addresses when photos can’t be downloaded, and still cleans the writing', async () => {
    const { index, bodies } = await preparePosts({
      index: listed(cover),
      bodies: new Map([['pie', `<h1>Crust</h1><img src="${inside}">`]]),
      siteDir: '/nowhere',
      siteOrigin: 'https://example.com',
      download: async () => null,
    });
    expect(index.posts[0]!.coverUrl).toBe(cover);
    expect(bodies.get('pie')).toContain(`src="${inside.replace('&', '&amp;')}"`);
    expect(bodies.get('pie')).toContain('<h2 id="crust">Crust</h2>');
  });
});

describe('renderBlogPages: recipe cards (BLOG-24)', () => {
  const recipe = {
    name: 'Cherry pie </script><script>alert(1)</script>',
    description: 'A lattice pie.',
    yield: '1 pie',
    prepMinutes: 30,
    cookMinutes: 50,
    ingredients: [{ heading: 'Crust', items: ['2 cups flour'] }],
    steps: [
      { heading: '', items: ['Mix.', 'Chill.'] },
      { heading: 'Bake', items: ['Bake 50 minutes.'] },
    ],
    notes: ['Keeps 3 days.'],
    imageUrl: 'https://example.com/pie-photo.jpg',
  };
  const index: BlogIndex = {
    author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: { on: true, publisherId: 'ca-pub-1234567890123456', slotId: '9876543210' },
    categories: [{ slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' }],
    posts: [post('pie', 'recipes'), post('story', 'recipes')],
  };
  const files = renderBlogPages({
    data,
    index,
    bodies: new Map([
      ['pie', '<h2 id="recipe-2">Recipe</h2><p>Grandma’s pie.</p><aside data-ad-slot="1" hidden aria-hidden="true"></aside>'],
      ['story', '<p>Just a story.</p>'],
    ]),
    recipes: new Map([['pie', recipe]]),
    siteOrigin: 'https://example.com',
    shopUrl: 'https://shop.example.com/',
    year: 2026,
    styles: [],
  });
  const page = (slug: string) => files.find((file) => file.path === `blog/${slug}/index.html`)?.text ?? '';
  const structured = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]!));

  it('links Jump to recipe to the card, which comes after the writing and its last ad, never an ad inside or after it (BLOG-23)', () => {
    const html = page('pie');
    expect(html).toMatch(/<a[^>]*href="#recipe"[^>]*>[\s\S]*?Jump to recipe/);
    expect(html.match(/ id="recipe"/g)).toHaveLength(1);
    expect(html).toContain('data-recipe-card');
    expect(html.match(/data-ad-space=/g)).toHaveLength(1);
    expect(html.indexOf('data-ad-space')).toBeLessThan(html.indexOf('data-recipe-card'));
    expect(html.indexOf('data-ad-space')).toBeGreaterThan(html.indexOf('Jump to recipe'));
    expect(html.indexOf('Jump to recipe')).toBeLessThan(html.indexOf('Grandma’s pie'));
  });

  it('shows the card’s times, ingredients, numbered steps and notes, with Print recipe hidden until the script shows it', () => {
    const html = page('pie');
    for (const words of ['Prep time', '30 min', 'Cook time', '50 min', 'Total time', '1 hr 20 min', 'Makes', '1 pie', '2 cups flour', 'Keeps 3 days.']) {
      expect(html).toContain(words);
    }
    expect(html).toMatch(/<ol[^>]*start="3"/);
    expect(html).toMatch(/<div hidden=""[^>]*data-print-recipe=""/);
    expect(html).toContain('Print recipe');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('describes the recipe for search engines, safely', () => {
    const html = page('pie');
    expect(html).not.toContain('</script><script>alert(1)');
    const recipeData = structured(html).find((item) => item['@type'] === 'Recipe');
    expect(recipeData).toMatchObject({
      name: recipe.name,
      url: 'https://example.com/blog/pie/#recipe',
      prepTime: 'PT30M',
      cookTime: 'PT50M',
      totalTime: 'PT1H20M',
      recipeYield: '1 pie',
      recipeCategory: 'Recipes',
      recipeIngredient: ['2 cups flour'],
    });
  });

  it('puts the good’s photo at the very top of the card, kept off the printed recipe (RECIPE-PHOTO-01)', () => {
    const card = page('pie').split('data-recipe-card=""')[1]!;
    expect(card).toMatch(/^[^<]*><img src="https:\/\/example\.com\/pie-photo\.jpg" alt=""[^>]*data-recipe-photo=""/);
  });

  it('leaves a post without a recipe as it was', () => {
    const html = page('story');
    expect(html).not.toContain('Jump to recipe');
    expect(html).not.toContain('data-recipe-card');
    expect(structured(html).some((item) => item['@type'] === 'Recipe')).toBe(false);
  });
});

describe('renderBlogPages: blog ads (BLOG-23)', () => {
  const ID = 'ca-pub-1234567890123456';
  const ON = { on: true, publisherId: ID, slotId: '9876543210' };
  const markers = [1, 2, 3].map((n) => `<p>Part ${n}.</p>${adSlotHtml(n)}`).join('');
  const build = (ads: BlogIndex['ads'], posts = [post('long', 'recipes'), { ...post('quiet', 'recipes'), noAds: true }]) => {
    const files = renderBlogPages({
      data: { ...data, shop: { ...data.shop, aboutText: 'We bake.' } },
      index: {
        author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads,
        categories: [{ slug: 'recipes', name: 'Recipes', description: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '' }],
        posts,
      },
      bodies: new Map([['long', markers], ['quiet', markers]]),
      siteOrigin: 'https://example.com',
      shopUrl: 'https://shop.example.com/',
      year: 2026,
      styles: [],
    });
    return new Map(files.map((file) => [file.path, file.text]));
  };
  const scriptTags = (html: string) => html.match(/pagead2\.googlesyndication\.com/g)?.length ?? 0;

  it('fills each reserved space on a post page and loads Google’s ad script once, only there', () => {
    const pages = build(ON);
    const html = pages.get('blog/long/index.html') ?? '';
    expect(html.match(/data-ad-space=/g)).toHaveLength(3);
    expect(html.match(/>Advertisement</g)).toHaveLength(3);
    expect(html).toContain(`data-ad-client="${ID}"`);
    expect(html).toContain('data-ad-slot="9876543210"');
    expect(scriptTags(html)).toBe(1);
    expect(html).toContain(`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ID}" crossorigin="anonymous"></script>`);
    for (const path of ['blog/index.html', 'blog/category/recipes/index.html', 'blog/about/index.html', 'blog/privacy/index.html']) {
      const other = pages.get(path) ?? '';
      expect(other).not.toContain('adsbygoogle');
      expect(other).not.toContain('data-ad-space');
    }
  });

  it('shows no ads on a post marked No ads', () => {
    const html = build(ON).get('blog/quiet/index.html') ?? '';
    expect(html).not.toContain('adsbygoogle');
    expect(html).not.toContain('data-ad-');
    expect(html).toContain('<p>Part 3.</p>');
  });

  it('loads nothing and reserves no space while ads are off or an ID is blank', () => {
    for (const ads of [{ ...ON, on: false }, { ...ON, slotId: '' }, NO_BLOG_ADS]) {
      for (const [path, html] of build(ads)) {
        if (!path.endsWith('.html')) continue;
        expect(html).not.toContain('adsbygoogle');
        expect(html).not.toContain('data-ad-');
      }
    }
  });

  it('publishes ads.txt and the account tag once a publisher ID is saved, even with ads off, so Google can check the site', () => {
    const pages = build({ ...ON, on: false, slotId: '' });
    expect(pages.get('ads.txt')).toBe('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
    expect(pages.get('blog/index.html')).toContain(`<meta name="google-adsense-account" content="${ID}" />`);
    const none = build(NO_BLOG_ADS);
    expect(none.has('ads.txt')).toBe(false);
    expect(none.get('blog/index.html')).not.toContain('google-adsense-account');
  });

  it('links the privacy page from every footer and explains Google’s ads once there’s a publisher ID', () => {
    const pages = build({ ...ON, on: false });
    expect(pages.get('blog/long/index.html')).toMatch(/<a[^>]*href="\/blog\/privacy\/"[^>]*>Privacy<\/a>/);
    // The same footer links as the shop, with the blog admin's sign-in (FOOTER-01).
    expect(pages.get('blog/long/index.html')).toMatch(/<a[^>]*href="\/admin"[^>]*>Baker sign-in<\/a>/);
    const privacy = pages.get('blog/privacy/index.html') ?? '';
    expect(privacy).toContain('Ads on the blog');
    expect(privacy).toContain('href="https://policies.google.com/technologies/partner-sites"');
    expect(privacy).toContain('href="https://myadcenter.google.com/"');
    expect(build(NO_BLOG_ADS).get('blog/privacy/index.html')).not.toContain('Ads on the blog');
  });
});
