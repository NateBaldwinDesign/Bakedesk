import { describe, expect, it } from 'vitest';
import { emptyBody, newPostValues, postDraft, saveLabel, savedMessage } from './postForm';

describe('post form (BLOG-05)', () => {
  it('names the save by what it does', () => {
    expect(saveLabel(undefined, 'draft')).toBe('Save draft');
    expect(saveLabel('draft', 'published')).toBe('Publish');
    expect(saveLabel('published', 'published')).toBe('Save changes');
    expect(saveLabel('published', 'draft')).toBe('Unpublish');
    expect(savedMessage('draft', 'published')).toBe('Post published');
    expect(savedMessage('published', 'draft')).toBe('Post unpublished');
  });

  it('sends a tidy post, and no writing when only an empty line is left', () => {
    const values = { ...newPostValues(), title: '  Pie crust ', slug: ' Pie-Crust ', body: '<p></p>' };
    expect(postDraft(undefined, values)).toEqual({ title: 'Pie crust', slug: 'pie-crust', excerpt: '', blogCategoryId: '', status: 'draft', body: '', coverAlt: '' });
    expect(postDraft('p1', { ...values, body: '<p>Cold butter.</p>' })).toMatchObject({ postId: 'p1', body: '<p>Cold butter.</p>' });
    expect(emptyBody('<p> </p><p></p>')).toBe(true);
  });
});
