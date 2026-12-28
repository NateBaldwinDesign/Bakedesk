import { describe, expect, it } from 'vitest';
import { emptyBody, newPostValues, postActions, postDraft, savedMessage, slugDiffers, slugFollowsTitle, withSiteUpdate } from './postForm';

describe('post form (BLOG-05)', () => {
  it('offers Save draft and Publish for a draft, Switch to draft and Update once published (BLOG-07)', () => {
    expect(postActions(undefined)).toEqual({ secondary: { label: 'Save draft', status: 'draft' }, primary: { label: 'Publish', status: 'published' } });
    expect(postActions('draft')).toEqual(postActions(undefined));
    expect(postActions('published')).toEqual({ secondary: { label: 'Switch to draft', status: 'draft' }, primary: { label: 'Update', status: 'published' } });
    expect(savedMessage('draft', 'published')).toBe('Post published');
    expect(savedMessage('published', 'draft')).toBe('Post unpublished');
  });

  it('adds when the public blog changes, only after a change readers see (BLOG-06)', () => {
    expect(withSiteUpdate('Draft saved', undefined)).toBe('Draft saved');
    expect(withSiteUpdate('Post published', 'started')).toBe('Post published. The blog updates in about 10 minutes.');
    expect(withSiteUpdate('Post saved', 'off')).toBe('Post saved. It shows on the blog after the next site update.');
  });

  it('sends a tidy post, and no writing when only an empty line is left', () => {
    const values = { ...newPostValues(), title: '  Pie crust ', slug: ' Pie-Crust ', body: '<p></p>' };
    expect(postDraft(undefined, values)).toEqual({ title: 'Pie crust', slug: 'pie-crust', excerpt: '', blogCategoryId: '', status: 'draft', body: '', coverAlt: '', disclosure: false, coverFileId: '' });
    expect(postDraft('p1', { ...values, body: '<p>Cold butter.</p>' })).toMatchObject({ postId: 'p1', body: '<p>Cold butter.</p>' });
    expect(emptyBody('<p> </p><p></p>')).toBe(true);
  });

  it('lets the web address follow the title until it is changed by hand, and never once published', () => {
    expect(slugFollowsTitle({ title: 'Pie crust', slug: '' }, false)).toBe(true);
    expect(slugFollowsTitle({ title: 'Pie crust', slug: 'pie-crust' }, false)).toBe(true);
    expect(slugFollowsTitle({ title: 'Pie crust', slug: 'crust' }, false)).toBe(false);
    expect(slugFollowsTitle({ title: 'Pie crust', slug: 'pie-crust' }, true)).toBe(false);
    expect(slugDiffers({ title: 'Pie crust', slug: 'crust' })).toBe(true);
    expect(slugDiffers({ title: 'Pie crust', slug: 'Pie-Crust' })).toBe(false);
    expect(slugDiffers({ title: 'Pie crust', slug: '' })).toBe(false);
  });
});
