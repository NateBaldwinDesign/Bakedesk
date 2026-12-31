import { describe, expect, it } from 'vitest';
import { emptyBody, firstPublishDay, newPostValues, postActions, postDraft, postFormValues, postState, savedMessage, scheduledWhen, scheduleProblem, slugDiffers, slugFollowsTitle, withSiteUpdate, lastAuthor, rememberAuthor } from './postForm';
import type { PostRecord } from '../logic/blogContracts';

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
    expect(withSiteUpdate('Post published', 'started')).toBe('Post published. The blog updates in about 3 minutes.');
    expect(withSiteUpdate('Post saved', 'off')).toBe('Post saved. It shows on the blog after the next site update.');
  });

  it('sends a tidy post, and no writing when only an empty line is left', () => {
    const values = { ...newPostValues(), title: '  Pie crust ', slug: ' Pie-Crust ', body: '<p></p>' };
    expect(postDraft(undefined, values)).toEqual({ title: 'Pie crust', slug: 'pie-crust', excerpt: '', blogCategoryId: '', status: 'draft', body: '', coverAlt: '', disclosure: false, coverFileId: '', publishAt: null });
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

describe('scheduled posts (BLOG-22)', () => {
  const zone = 'America/Denver';
  const now = new Date('2026-11-30T12:00:00Z');
  const post: PostRecord = {
    postId: 'p1', slug: 'pie', title: 'Pie', excerpt: '', blogCategoryId: '', status: 'draft', body: '<p>.</p>', coverFileId: '', coverAlt: '',
    disclosure: false, publishedAt: '', updatedAt: '', coverUrl: '', publishAt: '2026-12-01T16:30:00.000Z', recipeGoodId: '', noAds: false, kind: 'post', showInMenu: false, authorId: '',
  };

  it('reads a scheduled draft’s day and time in the shop’s time zone, and says when in words', () => {
    expect(postState(post)).toBe('scheduled');
    expect(postState({ ...post, publishAt: '' })).toBe('draft');
    expect(postFormValues(post, zone)).toMatchObject({ scheduled: true, publishDate: '2026-12-01', publishTime: '09:30' });
    expect(postFormValues({ ...post, publishAt: '' }, zone)).toMatchObject({ scheduled: false, publishDate: '', publishTime: '09:00' });
    expect(scheduledWhen(post.publishAt, zone)).toBe('Tue, Dec 1, 9:30 AM');
    expect(firstPublishDay(now, zone)).toBe('2026-12-01');
  });

  it('sends the schedule with a draft, null to cancel it, and nothing when publishing now', () => {
    const values = { ...newPostValues(), title: 'Pie', scheduled: true, publishDate: '2026-12-01', publishTime: '09:30' };
    expect(postDraft('p1', values).publishAt).toEqual({ date: '2026-12-01', time: '09:30' });
    expect(postDraft('p1', { ...values, scheduled: false }).publishAt).toBeNull();
    expect(postDraft('p1', { ...values, status: 'published' })).not.toHaveProperty('publishAt');
  });

  it('offers Publish now and Schedule while scheduling, and says what happened', () => {
    expect(postActions('draft', true)).toEqual({ secondary: { label: 'Publish now', status: 'published' }, primary: { label: 'Schedule', status: 'draft' } });
    expect(postActions('scheduled', false)).toEqual(postActions('draft'));
    expect(postActions('published', true)).toEqual(postActions('published'));
    expect(savedMessage('draft', 'scheduled')).toBe('Post scheduled');
    expect(savedMessage('scheduled', 'scheduled')).toBe('Schedule saved');
    expect(savedMessage('scheduled', 'draft')).toBe('Schedule cancelled. Saved as a draft');
    expect(savedMessage('scheduled', 'published')).toBe('Post published');
  });

  it('asks for a day and a time in the future', () => {
    expect(scheduleProblem({ publishDate: '', publishTime: '09:00' }, zone, now)).toEqual({ field: 'publishDate', message: 'Pick a day.' });
    expect(scheduleProblem({ publishDate: '2026-12-01', publishTime: '' }, zone, now)).toEqual({ field: 'publishTime', message: 'Pick a time.' });
    expect(scheduleProblem({ publishDate: '2026-11-30', publishTime: '05:00' }, zone, now)).toEqual({ field: 'publishTime', message: 'Pick a time in the future.' });
    expect(scheduleProblem({ publishDate: '2026-11-30', publishTime: '05:30' }, zone, now)).toBeNull();
  });
});

describe('recipe links (RECIPE-LINK-01)', () => {
  it('sends the linked good, blank for none, and nothing to a shop script that can’t link one', () => {
    const values = { ...newPostValues(), title: 'Pie', recipeGoodId: 'g1' };
    expect(newPostValues().recipeGoodId).toBe('');
    expect(postDraft('p1', values, true, true).recipeGoodId).toBe('g1');
    expect(postDraft('p1', { ...values, recipeGoodId: '' }, true, true).recipeGoodId).toBe('');
    expect(postDraft('p1', values, true, false)).not.toHaveProperty('recipeGoodId');
  });
});

describe('authors (BLOG-AUTHORS-01)', () => {
  it('sends the picked author, blank for one who’s gone, and nothing for a Page or an older shop script', () => {
    const authors = [{ authorId: 'a1' }];
    const values = { ...newPostValues('post', 'a1'), title: 'Pie' };
    expect(postDraft('p1', values, true, true, true, 'post', authors).authorId).toBe('a1');
    expect(postDraft('p1', { ...values, authorId: 'gone' }, true, true, true, 'post', authors).authorId).toBe('');
    expect(postDraft('p1', values)).not.toHaveProperty('authorId');
    expect(postDraft('p1', values, true, true, true, 'page', authors)).not.toHaveProperty('authorId');
  });

  it('starts with the author last picked on this device for this shop, unless they’re gone', () => {
    rememberAuthor('shopA', 'a1');
    expect(lastAuthor('shopA', [{ authorId: 'a1' }])).toBe('a1');
    expect(lastAuthor('shopA', [{ authorId: 'a2' }])).toBe('');
    expect(lastAuthor('shopA', null)).toBe('');
    expect(lastAuthor('shopB', [{ authorId: 'a1' }])).toBe('');
  });
});
