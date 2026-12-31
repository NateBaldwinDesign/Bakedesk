import { describe, expect, it } from 'vitest';
import { NO_PUBLIC_BLOG_HOME, type BlogIndex, type PostSummary } from '../logic/blogContracts';
import { headingId, postAuthor, postHeadings, keepReading, shareLinks, shortBio, updatedDay } from './postParts';
import { NO_BLOG_ADS } from '../logic/blogAds';

const post = (slug: string, categorySlug: string) => ({ slug, categorySlug }) as PostSummary;

describe('post page parts (BLOG-08)', () => {
  it('makes short, unique heading link names, even from accents or symbols only', () => {
    const used = new Set<string>();
    expect(headingId('Crème Brûlée, step 1!', used)).toBe('creme-brulee-step-1');
    expect(headingId('Crème brûlée step 1', used)).toBe('creme-brulee-step-1-2');
    expect(headingId('🍞', used)).toBe('section');
  });

  it('reads the main headings as plain text', () => {
    const html = '<h2 id="mix">Mix <em>&amp;</em> rest</h2><h3 id="x">Not this</h3><h2 id="empty"> </h2><h2 id="bake">Bake</h2>';
    expect(postHeadings(html)).toEqual([
      { id: 'mix', text: 'Mix & rest' },
      { id: 'bake', text: 'Bake' },
    ]);
  });

  it('keeps reading in the same category only, newest first, up to three, never the post itself (BLOG-29)', () => {
    const slugs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const index = { author: { text: '', imageUrl: '' }, authors: [], home: NO_PUBLIC_BLOG_HOME, pages: [], ads: NO_BLOG_ADS, categories: [], posts: slugs.map((slug) => post(slug, slug === 'b' || slug === 'd' ? 'h' : 'r')) } as BlogIndex;
    expect(keepReading(index, index.posts[2]!).map((item) => item.slug)).toEqual(['a', 'e', 'f']);
    expect(keepReading(index, index.posts[1]!).map((item) => item.slug)).toEqual(['d']);
    expect(keepReading({ ...index, posts: [index.posts[0]!] }, index.posts[0]!)).toEqual([]);
    expect(keepReading({ ...index, posts: [post('x', ''), post('y', '')] }, post('x', ''))).toEqual([]);
  });

  it('builds share links with the address and title safely encoded', () => {
    const [pin, facebook, email] = shareLinks('https://x.test/blog/a/', 'Bread & butter', 'https://x.test/p.jpg');
    expect(pin!.href).toContain('url=https%3A%2F%2Fx.test%2Fblog%2Fa%2F');
    expect(pin!.href).toContain('description=Bread%20%26%20butter');
    expect(pin!.href).toContain('media=https%3A%2F%2Fx.test%2Fp.jpg');
    expect(facebook!.href).toBe('https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fx.test%2Fblog%2Fa%2F');
    expect(email!.href).toBe('mailto:?subject=Bread%20%26%20butter&body=https%3A%2F%2Fx.test%2Fblog%2Fa%2F');
    expect(shareLinks('https://x.test/', 'T', '')[0]!.href).not.toContain('media=');
  });

  it('shows an updated date only for a later day', () => {
    expect(updatedDay({ updatedAt: '2026-12-20T10:00:00Z' }, '2026-12-01')).toBe('2026-12-20');
    expect(updatedDay({ updatedAt: '2026-12-01T22:00:00Z' }, '2026-12-01')).toBe('');
    expect(updatedDay({ updatedAt: '' }, '2026-12-01')).toBe('');
  });

  it('shortens the About words to whole sentences', () => {
    expect(shortBio('We bake.')).toBe('We bake.');
    expect(shortBio(`We bake bread. ${'More words here. '.repeat(20)}`, 40)).toBe('We bake bread. More words here.');
    expect(shortBio('x'.repeat(50), 20)).toBe(`${'x'.repeat(19)}…`);
  });

  it("uses the blog's own author words and photo, else the shop's Our story (BLOG-14)", () => {
    const shop = { aboutText: 'We bake bread.', aboutImageUrl: 'https://x/shop.jpg' };
    expect(postAuthor({ text: 'Nate writes.', imageUrl: 'https://x/nate.jpg' }, shop)).toEqual({ text: 'Nate writes.', imageUrl: 'https://x/nate.jpg' });
    expect(postAuthor({ text: '  ', imageUrl: '' }, shop)).toEqual({ text: 'We bake bread.', imageUrl: 'https://x/shop.jpg' });
    expect(postAuthor({ text: 'Nate writes.', imageUrl: '' }, shop).imageUrl).toBe('https://x/shop.jpg');
    expect(postAuthor({ text: '', imageUrl: 'https://x/nate.jpg' }, { aboutText: '', aboutImageUrl: '' })).toEqual({ text: '', imageUrl: '' });
  });

  it("shows only the picked author's words and photo, never someone else's (BLOG-AUTHORS-01)", () => {
    const shop = { aboutText: 'We bake bread.', aboutImageUrl: 'https://x/shop.jpg' };
    const fallback = { text: 'Nate writes.', imageUrl: 'https://x/nate.jpg' };
    expect(postAuthor(fallback, shop, { id: 'a1', name: 'Anna', text: 'Anna gardens.', imageUrl: 'https://x/anna.jpg' })).toEqual({ text: 'Anna gardens.', imageUrl: 'https://x/anna.jpg' });
    expect(postAuthor(fallback, shop, { id: 'a1', name: 'Anna', text: '', imageUrl: '' })).toEqual({ text: '', imageUrl: '' });
  });
});
