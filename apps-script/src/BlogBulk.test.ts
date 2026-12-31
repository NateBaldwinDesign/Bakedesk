import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { blogBulkDataSchema, blogIndexSchema, blogListDataSchema, MAX_BULK_POSTS } from '../../src/logic/blogContracts';
import { memoryDocStore, signedInShop } from './testEnv';
import { handleRequest } from './Main';
import { publishDuePosts } from './Blog';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

// The test clock is 5:00 AM on Monday, November 30, in Denver (the shop's time zone).
async function blog() {
  const { env, call } = await signedInShop();
  const store = memoryDocStore();
  env.firestore = () => store;
  let deploys = 0;
  env.startSiteDeploy = () => {
    deploys += 1;
    return 'started';
  };
  const data = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return reply.data;
  };
  const list = () => blogListDataSchema.parse(data(call('blog.list')));
  const add = (title: string, changes: Record<string, unknown> = {}) => {
    const saved = blogListDataSchema.parse(data(call('blog.savePost', { post: { title, body: '<p>Words.</p>', ...changes } })));
    return [...saved.posts, ...(saved.pages ?? [])].find((post) => post.title === title)!;
  };
  const bulk = (postIds: string[], change: Record<string, unknown>) => blogBulkDataSchema.parse(data(call('blog.bulkUpdatePosts', { postIds, change })));
  const remove = (postIds: string[]) => blogBulkDataSchema.parse(data(call('blog.deletePosts', { postIds })));
  const post = (postId: string) => list().posts.find((p) => p.postId === postId);
  const photo = () => data(call('blog.uploadPhoto', { image: JPEG })) as { fileId: string; url: string };
  const index = () => blogIndexSchema.parse(JSON.parse(String(store.docs.get('blog/current')!.data.data)));
  const resetDeploys = () => {
    deploys = 0;
  };
  return { env, call, store, list, add, bulk, remove, post, photo, index, deploys: () => deploys, resetDeploys };
}

describe('blog.bulkUpdatePosts (BLOG-BULK-01)', () => {
  it('publishes several posts with one site update, and says which were left out and why', async () => {
    const { env, store, add, bulk, post, index, deploys, resetDeploys } = await blog();
    const pie = add('Pie crust').postId;
    const jam = add('Jam', { publishAt: { date: '2026-12-02', time: '09:00' } }).postId;
    const empty = add('Ideas', { body: '' }).postId;
    const live = add('Bread', { status: 'published' }).postId;
    resetDeploys();
    const result = bulk([pie, jam, empty, live, 'gone', pie], { to: 'published' });
    expect(result.changed).toEqual([pie, jam]);
    expect(result.skipped).toEqual([
      { postId: empty, title: 'Ideas', reason: 'Add some writing before you publish it.' },
      { postId: live, title: 'Bread', reason: 'It’s already published.' },
      { postId: 'gone', title: '', reason: 'It’s no longer in the Sheet.' },
    ]);
    expect(result.siteUpdate).toBe('started');
    expect(deploys()).toBe(1);
    expect(post(pie)).toMatchObject({ status: 'published', publishedAt: env.clock.now.toISOString(), body: '<p>Words.</p>' });
    expect(post(jam)).toMatchObject({ status: 'published', publishAt: '' });
    expect(index().posts.map((p) => p.slug).sort()).toEqual(['bread', 'jam', 'pie-crust']);
    expect(store.docs.has('blogPosts/pie-crust')).toBe(true);
  });

  it('sets posts as drafts: takes published ones offline, cancels schedules and keeps the first published day', async () => {
    const { store, add, bulk, post, index, deploys, resetDeploys } = await blog();
    const live = add('Bread', { status: 'published' });
    const jam = add('Jam', { publishAt: { date: '2026-12-02', time: '09:00' } }).postId;
    const plain = add('Notes').postId;
    resetDeploys();
    const result = bulk([live.postId, jam, plain], { to: 'draft' });
    expect(result.changed).toEqual([live.postId, jam]);
    expect(result.skipped).toEqual([{ postId: plain, title: 'Notes', reason: 'It’s already a draft.' }]);
    expect(post(live.postId)).toMatchObject({ status: 'draft', publishedAt: live.publishedAt });
    expect(post(jam)).toMatchObject({ status: 'draft', publishAt: '' });
    expect(index().posts).toEqual([]);
    expect(store.docs.has('blogPosts/bread')).toBe(false);
    expect(deploys()).toBe(1);
  });

  it('schedules posts for one time without touching the blog, and the timer notices', async () => {
    const { env, add, bulk, post, deploys, resetDeploys } = await blog();
    const pie = add('Pie crust').postId;
    const jam = add('Jam').postId;
    const live = add('Bread', { status: 'published' }).postId;
    publishDuePosts(env);
    resetDeploys();
    const result = bulk([pie, jam, live], { to: 'scheduled', publishAt: { date: '2026-12-01', time: '09:30' } });
    expect(result.changed).toEqual([pie, jam]);
    expect(result.skipped).toEqual([{ postId: live, title: 'Bread', reason: 'It’s already published. Set it as a draft first.' }]);
    expect(result.siteUpdate).toBeUndefined();
    expect(deploys()).toBe(0);
    expect(post(pie)).toMatchObject({ status: 'draft', publishAt: '2026-12-01T16:30:00.000Z' });
    env.clock.now = new Date('2026-12-01T16:40:00Z');
    expect(publishDuePosts(env).published).toBe(2);
  });

  it('refuses a past time, pages, too many posts, no posts and anyone signed out', async () => {
    const { env, call, add, bulk, post } = await blog();
    const pie = add('Pie crust').postId;
    const page = add('Classes', { kind: 'page' }).postId;
    expect(errorOf(call('blog.bulkUpdatePosts', { postIds: [pie], change: { to: 'scheduled', publishAt: { date: '2026-11-30', time: '04:30' } } }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('future') });
    expect(bulk([page], { to: 'published' })).toMatchObject({ changed: [], skipped: [{ postId: page, reason: expect.stringContaining('Pages') }] });
    const many = Array.from({ length: MAX_BULK_POSTS + 1 }, (_, n) => `p${n}`);
    expect(errorOf(call('blog.bulkUpdatePosts', { postIds: many, change: { to: 'draft' } }))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(call('blog.bulkUpdatePosts', { postIds: [], change: { to: 'draft' } }))).toMatchObject({ code: 'BAD_REQUEST' });
    const reply = handleRequest(JSON.stringify({ action: 'blog.bulkUpdatePosts', payload: { postIds: [pie], change: { to: 'published' } } }), env);
    expect(errorOf(reply)).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(post(pie)!.status).toBe('draft');
  });
});

describe('blog.deletePosts (BLOG-BULK-01)', () => {
  it('deletes only the chosen posts and pages, takes them off the blog, and updates it once', async () => {
    const { store, add, remove, list, index, deploys, resetDeploys } = await blog();
    const pie = add('Pie crust', { status: 'published' }).postId;
    const keep = add('Bread', { status: 'published' }).postId;
    const jam = add('Jam').postId;
    const page = add('Classes', { kind: 'page', status: 'published' }).postId;
    resetDeploys();
    const result = remove([pie, jam, page, 'gone']);
    expect(result.changed).toEqual([pie, jam, page]);
    expect(result.skipped).toEqual([{ postId: 'gone', title: '', reason: 'It’s no longer in the Sheet.' }]);
    expect(list().posts.map((p) => p.postId)).toEqual([keep]);
    expect(list().pages!.map((p) => p.slug)).toEqual(['our-story']);
    expect(index().posts.map((p) => p.slug)).toEqual(['bread']);
    expect(store.docs.has('blogPosts/pie-crust')).toBe(false);
    expect(store.docs.has('blogPosts/bread')).toBe(true);
    expect(deploys()).toBe(1);
  });

  it('doesn’t update the blog for drafts, and keeps Our story', async () => {
    const { add, remove, list, deploys, resetDeploys } = await blog();
    const jam = add('Jam').postId;
    const story = list().pages![0]!;
    resetDeploys();
    const result = remove([jam, story.postId]);
    expect(result).toMatchObject({ changed: [jam], skipped: [{ postId: story.postId, title: 'Our story' }] });
    expect(result.siteUpdate).toBeUndefined();
    expect(deploys()).toBe(0);
    expect(list().pages!.map((p) => p.postId)).toEqual([story.postId]);
  });

  it('trashes the cover and the photos in the writing, but not ones still used or kept outside the Blog folder', async () => {
    const { env, add, remove, photo } = await blog();
    const [cover, inside, shared] = [photo(), photo(), photo()];
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'family.jpg', JPEG);
    const img = (url: string) => `<img src="${url.replace('&', '&amp;')}">`;
    const outside = `https://drive.google.com/thumbnail?id=${elsewhere}&sz=w1000`;
    const pie = add('Pie crust', { coverFileId: cover.fileId, body: img(inside.url) + img(shared.url) + img(outside) }).postId;
    add('Bread', { body: img(shared.url) });
    remove([pie]);
    expect(env.files.get(cover.fileId)!.trashed).toBe(true);
    expect(env.files.get(inside.fileId)!.trashed).toBe(true);
    expect(env.files.get(shared.fileId)!.trashed).toBe(false);
    expect(env.files.get(elsewhere)!.trashed).toBe(false);
  });

  it('still deletes the post when its photo can’t be trashed', async () => {
    const { env, add, remove, photo, list } = await blog();
    const pie = add('Pie crust', { coverFileId: photo().fileId }).postId;
    env.drive.trash = () => {
      throw new Error('Not allowed');
    };
    expect(remove([pie]).changed).toEqual([pie]);
    expect(list().posts).toEqual([]);
  });

  it('stops featuring a deleted post on the Home page', async () => {
    const { env, add, remove } = await blog();
    const pie = add('Pie crust', { status: 'published' }).postId;
    const settings = () => env.tabs.readRows('Settings').find((row) => row.key === 'blog_featured_post_id');
    const at = env.tabs.readRows('Settings').findIndex((row) => row.key === 'blog_featured_post_id');
    if (at >= 0) env.tabs.updateCells('Settings', at, { value: pie });
    else env.tabs.appendRows('Settings', [{ key: 'blog_featured_post_id', value: pie }]);
    remove([pie]);
    expect(settings()?.value).toBe('');
  });

  it('refuses anyone signed out', async () => {
    const { env, add, list } = await blog();
    const pie = add('Pie crust').postId;
    const reply = handleRequest(JSON.stringify({ action: 'blog.deletePosts', payload: { postIds: [pie] } }), env);
    expect(errorOf(reply)).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(list().posts).toHaveLength(1);
  });
});
