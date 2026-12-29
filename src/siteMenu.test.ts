import { describe, expect, it } from 'vitest';
import { sitePages } from './siteMenu';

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
