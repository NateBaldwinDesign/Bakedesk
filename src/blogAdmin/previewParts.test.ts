import { describe, expect, it } from 'vitest';
import { NO_BLOG_HOME, type BlogCategoryRecord, type BlogListData, type PostRecord } from '../logic/blogContracts';
import { newPostValues } from './postForm';
import { previewAuthor, previewIndex, previewPost, withPreviewPost } from './previewParts';

const record = (changes: Partial<PostRecord> = {}): PostRecord => ({
  postId: 'p1', slug: 'pie-crust', title: 'Flaky pie crust', excerpt: '', blogCategoryId: 'c1', status: 'published', body: '<p>Keep it cold.</p>',
  coverFileId: '', coverAlt: '', disclosure: false, publishedAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', coverUrl: '',
  publishAt: '', recipeGoodId: '', noAds: false, kind: 'post', showInMenu: false, authorId: '', ...changes,
});
const category: BlogCategoryRecord = {
  blogCategoryId: 'c1', name: 'Recipes', slug: 'recipes', description: '', sort: 1, updatedAt: '', coverFileId: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '',
};
const list = (posts: PostRecord[], pages: PostRecord[] | null = null): BlogListData => ({
  posts, pages, authors: [], categories: [category], author: { text: '', imageFileId: '', imageUrl: '' }, home: NO_BLOG_HOME, timezone: 'America/New_York', recipeLinks: true, ads: null,
});
const NOW = new Date('2026-12-20T03:00:00.000Z');

describe('post preview (PREVIEW-01)', () => {
  it('builds the blog’s public list without the post being previewed, and with published pages', () => {
    const story = record({ postId: 'g1', slug: 'our-story', title: 'Our story', kind: 'page', showInMenu: true });
    const index = previewIndex(list([record(), record({ postId: 'p2', slug: 'rye', title: 'Rye' }), record({ postId: 'p3', slug: 'draft', status: 'draft' })], [story]), 'America/New_York', 'p1');
    expect(index.posts.map((post) => post.slug)).toEqual(['rye']);
    expect(index.pages.map((page) => page.slug)).toEqual(['our-story']);
  });

  it('shows the editor’s unsaved values, dated today in the shop’s time zone when never published', () => {
    const values = { ...newPostValues(), title: ' Rye bread ', body: '<p>Dark and sour.</p>', blogCategoryId: 'c1', coverFileId: 'abcdefghijklmnopqrstuvwxyz12', noAds: true };
    const post = previewPost(values, undefined, list([]), 'America/New_York', NOW);
    expect(post).toMatchObject({ slug: 'rye-bread', title: 'Rye bread', summary: 'Dark and sour.', categorySlug: 'recipes', noAds: true, publishedOn: '2026-12-19' });
    expect(post.coverUrl).toMatch(/abcdefghijklmnopqrstuvwxyz12/);
  });

  it('keeps the first published day of a post already out, and has no cover without a photo', () => {
    const saved = record();
    const post = previewPost({ ...newPostValues(), title: 'Flaky pie crust', slug: 'pie-crust', coverUrl: 'https://old' }, saved, list([saved]), 'America/New_York', NOW);
    expect(post.publishedAt).toBe(saved.publishedAt);
    expect(post.coverUrl).toBe('');
  });

  it('adds the previewed post to the list once, newest first', () => {
    const index = previewIndex(list([record({ postId: 'p2', slug: 'rye' })]), 'UTC', undefined);
    const post = previewPost({ ...newPostValues(), title: 'Rye', slug: 'rye' }, undefined, list([]), 'UTC', NOW);
    expect(withPreviewPost(index, post).posts.map((item) => item.title)).toEqual(['Rye']);
  });

  it('shows the picked author, even on a post that isn’t out yet, and nobody when they’re gone (BLOG-AUTHORS-01)', () => {
    const anna = { authorId: 'a1', name: 'Anna', about: 'Gardens.', imageFileId: '', imageUrl: '', updatedAt: '' };
    const data = { ...list([]), authors: [anna] };
    const values = { ...newPostValues('post', 'a1'), title: 'Kale' };
    const post = previewPost(values, undefined, data, 'UTC', NOW);
    expect(post.authorId).toBe('a1');
    expect(withPreviewPost(previewIndex(data, 'UTC', undefined), post, previewAuthor(values, data)).authors).toEqual([{ id: 'a1', name: 'Anna', text: 'Gardens.', imageUrl: '' }]);
    expect(previewPost({ ...values, authorId: 'gone' }, undefined, data, 'UTC', NOW).authorId).toBe('');
  });
});
