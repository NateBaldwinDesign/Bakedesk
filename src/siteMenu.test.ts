import { describe, expect, it } from 'vitest';
import { footerLinks, landingMenuPages, shopMenuPages } from './siteMenu';

describe('shopMenuPages (NAV-03)', () => {
  it('ends the shop menu with Blog only, in a new tab, and nothing without a blog', () => {
    expect(shopMenuPages('/blog/')).toEqual([{ label: 'Blog', href: '/blog/', newTab: true }]);
    expect(shopMenuPages(null)).toEqual([]);
  });
});

describe('landingMenuPages (LANDING-01)', () => {
  it('links to the blog and the farmstand in the same tab, leaving out one that is missing', () => {
    expect(landingMenuPages('/blog/', 'https://shop.example.com/#farmstand')).toEqual([
      { label: 'Blog', href: '/blog/' },
      { label: 'Farmstand', href: 'https://shop.example.com/#farmstand', internal: false },
    ]);
    expect(landingMenuPages(null, '/#farmstand')).toEqual([{ label: 'Farmstand', href: '/#farmstand', internal: true }]);
    expect(landingMenuPages('/blog/', null)).toEqual([{ label: 'Blog', href: '/blog/' }]);
  });
});

describe('footerLinks (FOOTER-01, NAV-03)', () => {
  it('on the blog: Farmstand opens the shop in a new tab, the blog pages stay in this tab', () => {
    expect(footerLinks({ site: 'blog', shopOrigin: 'https://shop.example.com', blog: '/blog/', storyUrl: '/blog/our-story/' })).toEqual([
      { label: 'Farmstand', href: 'https://shop.example.com/farmstand', newTab: true },
      { label: 'Blog', href: '/blog/' },
      { label: 'Our story', href: '/blog/our-story/' },
      { label: 'Privacy', href: '/blog/privacy/' },
    ]);
  });

  it('on the shop: Farmstand stays inside the app, the blog pages open in a new tab', () => {
    expect(footerLinks({ site: 'shop', shopOrigin: '', blog: 'https://example.com/blog/', storyUrl: '' })).toEqual([
      { label: 'Farmstand', href: '/farmstand', internal: true },
      { label: 'Blog', href: 'https://example.com/blog/', newTab: true },
      { label: 'Privacy', href: 'https://example.com/blog/privacy/', newTab: true },
    ]);
    expect(footerLinks({ site: 'landing', shopOrigin: 'https://shop.example.com', blog: '/blog/', storyUrl: '/blog/our-story/' }).some((link) => link.newTab)).toBe(false);
    expect(footerLinks({ site: 'shop', shopOrigin: '', blog: null, storyUrl: '' })).toEqual([{ label: 'Farmstand', href: '/farmstand', internal: true }]);
  });
});
