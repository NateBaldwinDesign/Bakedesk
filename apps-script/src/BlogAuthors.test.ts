import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { blogIndexSchema, blogListDataSchema } from '../../src/logic/blogContracts';
import { memoryDocStore, signedInShop } from './testEnv';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function blog() {
  const { env, call } = await signedInShop();
  const store = memoryDocStore();
  env.firestore = () => store;
  let deploys = 0;
  env.startSiteDeploy = () => {
    deploys += 1;
    return 'started';
  };
  const list = (reply: ApiResponse = call('blog.list')) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return blogListDataSchema.parse(reply.data);
  };
  const author = (values: Record<string, unknown>) => call('blog.saveAuthorProfile', { author: { about: 'Writes.', imageFileId: '', ...values } });
  const add = (name: string, more: Record<string, unknown> = {}) => list(author({ name, ...more })).authors!.find((item) => item.name === name)!;
  const save = (post: Record<string, unknown>) => call('blog.savePost', { post: { body: '<p>Words.</p>', ...post } });
  const post = (title: string) => list().posts.find((item) => item.title === title)!;
  const index = () => blogIndexSchema.parse(JSON.parse(String(store.docs.get('blog/current')!.data.data)));
  const photo = () => {
    const reply = call('blog.uploadPhoto', { image: JPEG });
    if (!reply.ok) throw new Error(reply.error.message);
    return (reply.data as { fileId: string }).fileId;
  };
  const trashed = (id: string) => env.files.get(id)?.trashed === true;
  return { env, call, list, author, add, save, post, index, photo, trashed, deploys: () => deploys };
}

describe('blog authors (BLOG-AUTHORS-01)', () => {
  it('adds and changes authors, and adds its tab to a shop that set up before', async () => {
    const { env, list, author, add } = await blog();
    env.sheet.delete('BlogAuthors');
    expect(list().authors).toEqual([]);
    const anna = add('Anna', { about: ' Gardens. ' });
    expect(anna).toMatchObject({ name: 'Anna', about: 'Gardens.', imageUrl: '' });
    expect(list(author({ authorId: anna.authorId, name: ' Anna B ', about: 'Bakes.' })).authors).toEqual([expect.objectContaining({ authorId: anna.authorId, name: 'Anna B', about: 'Bakes.' })]);
  });

  it('refuses a blank, too long or repeated name, words that are too long and an author who’s gone', async () => {
    const { author, add } = await blog();
    add('Anna');
    for (const values of [{ name: ' ' }, { name: 'x'.repeat(81) }, { name: 'anna' }, { name: 'Ben', about: ' ' }, { name: 'Ben', about: 'x'.repeat(1501) }]) {
      expect(errorOf(author(values))).toMatchObject({ code: 'BAD_REQUEST' });
    }
    expect(errorOf(author({ authorId: 'auth_gone', name: 'Ben' }))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses a photo outside the Blog folder, and stores a name as words, never a formula', async () => {
    const { env, author } = await blog();
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'secret.jpg', JPEG);
    expect(errorOf(author({ name: 'Ben', imageFileId: elsewhere }))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(author({ name: '=HYPERLINK("x")' }).ok).toBe(true);
    expect(JSON.stringify(env.sheet.get('BlogAuthors'))).toContain(`'=HYPERLINK`);
  });

  it('keeps a post’s author when it’s left out, clears it when blank, and refuses one who isn’t there', async () => {
    const { add, save, post } = await blog();
    const anna = add('Anna');
    expect(save({ title: 'Kale', authorId: anna.authorId }).ok).toBe(true);
    const { postId } = post('Kale');
    save({ postId, title: 'Kale' });
    expect(post('Kale').authorId).toBe(anna.authorId);
    expect(errorOf(save({ postId, title: 'Kale', authorId: 'auth_gone' }))).toMatchObject({ code: 'BAD_REQUEST' });
    save({ postId, title: 'Kale', authorId: '' });
    expect(post('Kale').authorId).toBe('');
  });

  it('publishes only the authors readers can see', async () => {
    const { add, save, index } = await blog();
    const anna = add('Anna', { about: 'Gardens.' });
    const ben = add('Ben');
    save({ title: 'Kale', authorId: anna.authorId, status: 'published' });
    save({ title: 'Eggs', authorId: ben.authorId });
    expect(index().authors).toEqual([{ id: anna.authorId, name: 'Anna', text: 'Gardens.', imageUrl: '' }]);
    expect(index().posts[0]).toMatchObject({ slug: 'kale', authorId: anna.authorId });
  });

  it('updates the site only when a published post is theirs', async () => {
    const { add, author, call, save, deploys, index } = await blog();
    const anna = add('Anna');
    const ben = add('Ben');
    save({ title: 'Kale', authorId: anna.authorId, status: 'published' });
    const before = deploys();
    author({ authorId: ben.authorId, name: 'Benny' });
    call('blog.deleteAuthor', { authorId: ben.authorId });
    expect(deploys()).toBe(before);
    author({ authorId: anna.authorId, name: 'Anna B' });
    expect(deploys()).toBe(before + 1);
    expect(index().authors[0]!.name).toBe('Anna B');
  });

  it('gives a deleted author’s posts back to the default author, without marking them updated', async () => {
    const { env, add, call, list, save, post, index } = await blog();
    const anna = add('Anna');
    const ben = add('Ben');
    save({ title: 'Kale', authorId: anna.authorId, status: 'published' });
    save({ title: 'Eggs', authorId: ben.authorId });
    const { updatedAt } = post('Kale');
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    expect(list(call('blog.deleteAuthor', { authorId: anna.authorId })).authors!.map((item) => item.name)).toEqual(['Ben']);
    expect(post('Kale')).toMatchObject({ authorId: '', updatedAt });
    expect(post('Eggs').authorId).toBe(ben.authorId);
    expect(index()).toMatchObject({ authors: [], posts: [{ slug: 'kale', authorId: '' }] });
    expect(errorOf(call('blog.deleteAuthor', { authorId: anna.authorId }))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('trashes a replaced or deleted author’s photo, unless the blog still uses it', async () => {
    const { add, author, call, photo, trashed } = await blog();
    const [first, second, shared] = [photo(), photo(), photo()];
    const anna = add('Anna', { imageFileId: first });
    author({ authorId: anna.authorId, name: 'Anna', imageFileId: second });
    expect([trashed(first), trashed(second)]).toEqual([true, false]);
    call('blog.deleteAuthor', { authorId: anna.authorId });
    expect(trashed(second)).toBe(true);

    call('blog.saveAuthor', { text: 'We bake.', imageFileId: shared });
    const ben = add('Ben', { imageFileId: shared });
    call('blog.deleteAuthor', { authorId: ben.authorId });
    expect(trashed(shared)).toBe(false);
    // The other way round: clearing the default author's photo keeps one an author still uses.
    add('Cleo', { imageFileId: shared });
    call('blog.saveAuthor', { text: 'We bake.', imageFileId: '' });
    expect(trashed(shared)).toBe(false);
  });
});
