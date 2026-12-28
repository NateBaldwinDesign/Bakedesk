import { describe, expect, it } from 'vitest';
import { buildShopTheme } from '../src/logic/theme';
import { storefrontDataSchema } from '../src/logic/storefrontContracts';
import { renderBlogHome } from '../src/blog/render';
import { blogOrigins, headerScript, parsePublishedMenu } from './build-blog';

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

const render = (extra: { script?: string } = {}) =>
  renderBlogHome({
    ...extra,
    data,
    siteOrigin: 'https://example.com',
    shopUrl: 'https://shop.example.com/',
    year: 2026,
    styles: ['/assets/blog.css'],
  });

describe('renderBlogHome', () => {
  it('builds the page with the shop header, hero and footer, without a browser', () => {
    const html = render();
    expect(html).toContain('<title>Blog · Crumb &amp; Co</title>');
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/" />');
    expect(html).toContain('<link rel="stylesheet" href="/assets/blog.css" />');
    expect(html).toMatch(/<h1[^>]*>Bread from the &lt;farm&gt;<\/h1>/);
    expect(html).toContain('href="https://shop.example.com/"');
    expect(html).toContain('© <!-- -->2026<!-- --> <!-- -->Crumb &amp; Co');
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
    expect(JSON.parse(json)).toMatchObject({ shop: { name: 'Crumb & Co' }, shopUrl: 'https://shop.example.com/' });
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