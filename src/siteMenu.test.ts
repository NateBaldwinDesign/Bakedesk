import { describe, expect, it } from 'vitest';
import { footerLinks, sitePages } from './siteMenu';

describe('sitePages', () => {
  const story = { slug: 'our-story', title: 'Our story' };

  it('puts menu pages after Blog, inside the blog, and marks the one being read (PAGES-01)', () => {
    const links = sitePages({ shopOrigin: '', blog: '/blog/', farmstand: false, menuPages: [story], currentPage: 'our-story' });
    expect(links.map((link) => [link.label, link.href, link.current])).toEqual([
      ['Shop', '/', undefined],
      ['Blog', '/blog/', undefined],
      ['Our story', '/blog/our-story/', 'page'],
    ]);
  });

  it('leaves menu pages out when there is no blog', () => {
    expect(sitePages({ shopOrigin: '', blog: null, farmstand: false, menuPages: [story] }).map((link) => link.label)).toEqual(['Shop']);
  });
});

describe('footerLinks (FOOTER-01)', () => {
  it('gives the same links everywhere: Shop, Blog, Our story once published, then Privacy', () => {
    expect(footerLinks({ shopOrigin: 'https://shop.example.com', blog: '/blog/', storyUrl: '/blog/our-story/' })).toEqual([
      { label: 'Shop', href: 'https://shop.example.com/' },
      { label: 'Blog', href: '/blog/' },
      { label: 'Our story', href: '/blog/our-story/' },
      { label: 'Privacy', href: '/blog/privacy/' },
    ]);
  });

  it('keeps the shop link inside the app on the shop, and leaves out the blog pages without a blog', () => {
    expect(footerLinks({ shopOrigin: '', blog: null, storyUrl: '' })).toEqual([{ label: 'Shop', href: '/', internal: true }]);
  });
});
