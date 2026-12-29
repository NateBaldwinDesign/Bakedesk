import { describe, expect, it } from 'vitest';
import {
  blogCopyUrl,
  blogHomeSavePayload,
  blogIndexSchema,
  blogListDataSchema,
  blogPostPath,
  blogSlugFrom,
  isBlogSlug,
  isHttpsUrl,
  NO_BLOG_HOME,
} from './blogContracts';

describe('blog addresses (BLOG-02)', () => {
  it('makes a web address from a title', () => {
    expect(blogSlugFrom('Crème Brûlée, Our Way!')).toBe('creme-brulee-our-way');
    expect(blogSlugFrom('!!!')).toBe('');
    expect(blogSlugFrom('a '.repeat(100)).length).toBeLessThanOrEqual(80);
  });

  it('accepts only lowercase words joined by single dashes', () => {
    for (const ok of ['bread', 'pie-crust-2']) expect(isBlogSlug(ok)).toBe(true);
    for (const bad of ['', 'Bread', 'pie--crust', '-pie', 'pie/../x', 'a'.repeat(81)]) expect(isBlogSlug(bad)).toBe(false);
  });

  it('builds only the blog copy addresses', () => {
    expect(blogPostPath('pie-crust')).toBe('blogPosts/pie-crust');
    expect(() => blogPostPath('../devices/main')).toThrow();
    expect(blogCopyUrl('bakedesk-374e2', 'blog/current')).toBe(
      'https://firestore.googleapis.com/v1/projects/bakedesk-374e2/databases/(default)/documents/blog/current',
    );
    expect(blogCopyUrl('bakedesk-374e2', 'blogPosts/pie-crust')).toMatch(/documents\/blogPosts\/pie-crust$/);
    for (const path of ['storefront/current', 'devices/main', 'blogPosts/Bad Slug']) expect(() => blogCopyUrl('bakedesk-374e2', path)).toThrow();
    expect(() => blogCopyUrl('Not a project', 'blog/current')).toThrow();
  });
});

describe('the blog front page hero (BLOG-20)', () => {
  const home = { eyebrow: ' Welcome ', heading: ' Notes from the farm ', text: '', imageFileId: '', icons: [], buttons: [] };
  const issues = (payload: unknown) => blogHomeSavePayload.safeParse(payload).error?.issues.map((issue) => issue.message) ?? [];

  it('reads older lists and copies without a hero as the default: "From the farm", no photo, icons or buttons', () => {
    expect(blogListDataSchema.parse({ posts: [], categories: [] }).home).toEqual(NO_BLOG_HOME);
    expect(NO_BLOG_HOME).toMatchObject({ eyebrow: '', heading: 'From the farm', text: '', imageUrl: '', icons: [], buttons: [] });
    expect(blogIndexSchema.parse({ categories: [], posts: [] }).home).toEqual({ eyebrow: '', heading: 'From the farm', text: '', imageUrl: '', icons: [], buttons: [], featured: null, background: 'plain' });
  });

  it('reads older lists without a Featured story as none, with the default words (BLOG-27)', () => {
    expect(NO_BLOG_HOME.featured).toEqual({ postId: '', eyebrow: 'Start here', heading: 'A good place to begin', text: '' });
    expect(blogHomeSavePayload.parse({ eyebrow: '', heading: 'Hi', text: '', imageFileId: '', icons: [], buttons: [] }).featured).toBeUndefined();
  });

  it('trims the words, and needs a heading', () => {
    expect(blogHomeSavePayload.parse(home)).toMatchObject({ eyebrow: 'Welcome', heading: 'Notes from the farm' });
    expect(issues({ ...home, heading: '  ' })).toEqual(['Add a heading.']);
    expect(issues({ ...home, text: 'x'.repeat(601) })).toEqual(['Keep the words under 600 characters.']);
  });

  it('takes up to two buttons, each going somewhere it can', () => {
    const button = (changes: object) => ({ label: 'Go', destination: 'latest', ...changes });
    expect(blogHomeSavePayload.parse({ ...home, buttons: [button({}), button({ destination: 'web', url: 'https://example.com/a?b=1' })] }).buttons).toHaveLength(2);
    expect(issues({ ...home, buttons: [button({}), button({}), button({})] })).toEqual(['Add up to 2 buttons.']);
    expect(issues({ ...home, buttons: [button({ destination: 'category' })] })).toEqual(['Pick the category the button goes to.']);
    expect(issues({ ...home, buttons: [button({ destination: 'web' })] })).toEqual(['Add the web address the button goes to.']);
    // A button with no words isn't shown, so it needs nowhere to go, but a web address is still checked.
    expect(issues({ ...home, buttons: [button({ label: '', destination: 'web' })] })).toEqual([]);
    expect(issues({ ...home, buttons: [button({ label: '', destination: 'web', url: 'http://example.com' })] })).toEqual(['Use a full web address that starts with https://']);
  });

  it('accepts only https web addresses', () => {
    for (const ok of ['https://example.com', 'https://shop.example.co.uk/path?x=1#top', 'https://example.com:8443/']) expect(isHttpsUrl(ok)).toBe(true);
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://', 'https://localhost', 'https://exa mple.com', 'https://example.com/"onmouseover', '//example.com', `https://example.com/${'a'.repeat(500)}`]) {
      expect(isHttpsUrl(bad)).toBe(false);
    }
  });
});
