import { describe, expect, it } from 'vitest';
import { blogCopyUrl, blogPostPath, blogSlugFrom, isBlogSlug } from './blogContracts';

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
