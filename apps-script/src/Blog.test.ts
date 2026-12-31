import { describe, expect, it } from 'vitest';
import { settingsDataSchema, type ApiResponse } from '../../src/logic/contracts';
import { blogIndexSchema, blogListDataSchema, blogUpdateSiteDataSchema, publicPostSchema } from '../../src/logic/blogContracts';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { memoryDocStore, signedInShop } from './testEnv';
import { handleRequest } from './Main';
import { publishDuePosts } from './Blog';

const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function blog() {
  const { env, call } = await signedInShop();
  const store = memoryDocStore();
  env.firestore = () => store;
  const list = (reply: ApiResponse = call('blog.list')) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return blogListDataSchema.parse(reply.data);
  };
  const save = (post: Record<string, unknown>) => list(call('blog.savePost', { post }));
  const index = () => {
    const doc = store.docs.get('blog/current');
    return doc ? blogIndexSchema.parse(JSON.parse(String(doc.data.data))) : null;
  };
  const copy = (slug: string) => {
    const doc = store.docs.get(`blogPosts/${slug}`);
    return doc ? publicPostSchema.parse(JSON.parse(String(doc.data.data))) : null;
  };
  return { env, call, store, list, save, index, copy };
}

describe('blog.* (BLOG-02)', () => {
  it('adds its own tabs, with the starter categories, to a shop that set up before the blog arrived', async () => {
    const { env, list } = await blog();
    env.sheet.delete('Posts');
    env.sheet.delete('BlogCategories');
    const data = list();
    expect(data.posts).toEqual([]);
    expect(data.categories.map((c) => c.name)).toEqual(['Homesteading', 'Recipes']);
    expect(env.sheet.has('Posts')).toBe(true);
    expect(list().categories).toHaveLength(2);
  });

  it('starts with the Homesteading and Recipes categories and no posts', async () => {
    const { list } = await blog();
    const data = list();
    expect(data.posts).toEqual([]);
    expect(data.categories.map((c) => [c.name, c.slug])).toEqual([
      ['Homesteading', 'homesteading'],
      ['Recipes', 'recipes'],
    ]);
  });

  it('saves a draft with an address made from its title, and keeps it private', async () => {
    const { save, index, copy } = await blog();
    const { posts } = save({ title: 'Sourdough Starter, Day 1!', body: '<p>Flour and water.</p>' });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ slug: 'sourdough-starter-day-1', status: 'draft', publishedAt: '' });
    expect(index()).toEqual({ author: { text: '', imageUrl: '' }, authors: [], home: expect.objectContaining({ heading: 'From the farm' }), categories: expect.any(Array), posts: [], pages: [], ads: { on: false, publisherId: '', slotId: '' } });
    expect(copy('sourdough-starter-day-1')).toBeNull();
  });

  it('publishes a post to the public copies and keeps its first published date', async () => {
    const { env, save, index, copy, list } = await blog();
    const recipes = list().categories.find((c) => c.slug === 'recipes')!;
    const [draft] = save({ title: 'Pie crust', body: '<p>Cold butter.</p>', blogCategoryId: recipes.blogCategoryId }).posts;
    save({ postId: draft!.postId, title: 'Pie crust', body: '<p>Cold butter.</p>', blogCategoryId: recipes.blogCategoryId, status: 'published', excerpt: 'Flaky.' });
    const first = list().posts[0]!.publishedAt;
    expect(first).not.toBe('');
    expect(index()!.posts).toEqual([expect.objectContaining({ slug: 'pie-crust', title: 'Pie crust', excerpt: 'Flaky.', categorySlug: 'recipes', publishedAt: first })]);
    expect(copy('pie-crust')).toMatchObject({ slug: 'pie-crust', body: '<p>Cold butter.</p>' });

    env.clock.now = new Date('2026-11-30T13:00:00Z');
    save({ postId: draft!.postId, title: 'Pie crust', body: '<p>Very cold butter.</p>', status: 'published' });
    expect(list().posts[0]!.publishedAt).toBe(first);
    expect(copy('pie-crust')!.body).toBe('<p>Very cold butter.</p>');
  });

  it('removes the old public copy when a post is unpublished or its address changes', async () => {
    const { save, index, copy } = await blog();
    const [post] = save({ title: 'Eggs', body: '<p>Fresh.</p>', status: 'published' }).posts;
    save({ postId: post!.postId, title: 'Eggs', slug: 'farm-eggs', body: '<p>Fresh.</p>', status: 'published' });
    expect(copy('eggs')).toBeNull();
    expect(copy('farm-eggs')).not.toBeNull();
    save({ postId: post!.postId, title: 'Eggs', slug: 'farm-eggs', body: '<p>Fresh.</p>', status: 'draft' });
    expect(copy('farm-eggs')).toBeNull();
    expect(index()!.posts).toEqual([]);
  });

  it('gives a new post a free address, but refuses an address another post already uses', async () => {
    const { call, save } = await blog();
    save({ title: 'Bread', body: '' });
    const { posts } = save({ title: 'Bread', body: '' });
    expect(posts.map((p) => p.slug).sort()).toEqual(['bread', 'bread-2']);
    const taken = call('blog.savePost', { post: { title: 'Rolls', slug: 'bread' } });
    expect(errorOf(taken)).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('already uses') });
  });

  it('checks posts before writing anything', async () => {
    const { env, call } = await blog();
    for (const post of [
      { title: '' },
      { title: 'x'.repeat(151) },
      { title: 'Ok', slug: 'Not ok!' },
      { title: 'Ok', body: 'x'.repeat(45_001) },
      { title: 'Ok', blogCategoryId: 'bcat_missing' },
      { title: 'Ok', status: 'published', body: '   ' },
      { postId: 'post_missing', title: 'Ok' },
    ]) {
      expect(errorOf(call('blog.savePost', { post }))?.code).toMatch(/BAD_REQUEST|NOT_FOUND/);
    }
    expect(env.tabs.readRows('Posts')).toEqual([]);
  });

  it('saves the affiliate disclosure choice, and reads a mistyped cell as no disclosure (BLOG-10)', async () => {
    const { env, save, list, index } = await blog();
    const [saved] = save({ title: 'Jam', body: '<p>Sweet.</p>', disclosure: true, status: 'published' }).posts;
    expect(saved!.disclosure).toBe(true);
    expect(env.tabs.readRows('Posts')[0]!.disclosure).toBe('TRUE');
    expect(index()!.posts[0]!.disclosure).toBe(true);
    env.tabs.updateCells('Posts', 0, { disclosure: 'maybe' });
    expect(list().posts).toEqual([expect.objectContaining({ title: 'Jam', disclosure: false })]);
  });

  it('keeps titles from becoming Sheet formulas', async () => {
    const { env, save } = await blog();
    save({ title: '=IMPORTXML("x")', slug: 'safe' });
    expect(env.tabs.readRows('Posts')[0]!.title).toBe('\'=IMPORTXML("x")');
  });

  it('adds and renames categories, and updates the public list', async () => {
    const { call, list, save, index } = await blog();
    const added = list(call('blog.saveCategory', { category: { name: 'Garden Notes', description: 'What grows.' } }));
    const garden = added.categories.find((c) => c.name === 'Garden Notes')!;
    expect(garden).toMatchObject({ slug: 'garden-notes', sort: 3 });
    save({ title: 'Tomatoes', body: '<p>Red.</p>', blogCategoryId: garden.blogCategoryId, status: 'published' });

    list(call('blog.saveCategory', { category: { blogCategoryId: garden.blogCategoryId, name: 'Garden', slug: 'garden' } }));
    expect(index()!.categories.map((c) => c.slug)).toEqual(['homesteading', 'recipes', 'garden']);
    expect(index()!.posts[0]!.categorySlug).toBe('garden');

    const clash = call('blog.saveCategory', { category: { name: 'Recipes' } });
    expect(errorOf(clash)).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('needs the baker to be signed in', async () => {
    const { env } = await blog();
    const { handleRequest } = await import('./Main');
    for (const action of ['blog.list', 'blog.savePost', 'blog.saveCategory', 'blog.saveAuthor', 'blog.saveAuthorProfile', 'blog.deleteAuthor']) {
      expect(errorOf(handleRequest(JSON.stringify({ action, payload: {} }), env))?.code).toBe('UNAUTHORIZED');
    }
  });

  it('still saves when Firestore is not connected', async () => {
    const { env, save } = await blog();
    env.firestore = () => null;
    expect(save({ title: 'Offline', body: '<p>Hi.</p>', status: 'published' }).posts).toHaveLength(1);
  });
});

describe('category pictures and headings (BLOG-17)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
  const fileOf = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return (reply.data as { fileId: string }).fileId;
  };

  it('saves a cover photo, icons and heading style, puts them in the public copy and trashes a replaced cover', async () => {
    const { env, call, list, index } = await blog();
    const recipes = list().categories.find((c) => c.slug === 'recipes')!;
    expect(recipes).toMatchObject({ coverFileId: '', coverUrl: '', icons: [], headingStyle: 'page' });

    const first = fileOf(call('blog.uploadPhoto', { image: JPEG }));
    const category = { blogCategoryId: recipes.blogCategoryId, name: 'Recipes' };
    const saved = list(call('blog.saveCategory', { category: { ...category, coverFileId: first, icons: ['wheat', 'egg', 'cookie'], headingStyle: 'darkAccent' } }));
    const after = saved.categories.find((c) => c.slug === 'recipes')!;
    expect(after).toMatchObject({ coverFileId: first, coverUrl: expect.stringContaining(first), icons: ['wheat', 'egg', 'cookie'], headingStyle: 'darkAccent' });
    expect(index()!.categories.find((c) => c.slug === 'recipes')).toEqual({
      slug: 'recipes',
      name: 'Recipes',
      description: '',
      coverUrl: after.coverUrl,
      icons: ['wheat', 'egg', 'cookie'],
      headingStyle: 'darkAccent',
      invitation: '',
    });

    // An older admin sends only the name and description: the picture and heading stay as they were.
    const kept = list(call('blog.saveCategory', { category: { ...category, description: 'What we bake.' } })).categories.find((c) => c.slug === 'recipes')!;
    expect(kept).toMatchObject({ description: 'What we bake.', coverFileId: first, icons: ['wheat', 'egg', 'cookie'], headingStyle: 'darkAccent' });

    const second = fileOf(call('blog.uploadPhoto', { image: JPEG }));
    list(call('blog.saveCategory', { category: { ...category, coverFileId: second, icons: [] } }));
    expect(env.files.get(first)?.trashed).toBe(true);
    expect(index()!.categories.find((c) => c.slug === 'recipes')).toMatchObject({ icons: [], coverUrl: expect.stringContaining(second) });

    list(call('blog.saveCategory', { category: { ...category, coverFileId: '' } }));
    expect(env.files.get(second)?.trashed).toBe(true);
    expect(index()!.categories.find((c) => c.slug === 'recipes')!.coverUrl).toBe('');
  });

  it('saves an invitation, keeps it when a save leaves it out, and publishes it (BLOG-28)', async () => {
    const { env, call, list, index } = await blog();
    const recipes = list().categories.find((c) => c.slug === 'recipes')!;
    expect(recipes.invitation).toBe('');
    const category = { blogCategoryId: recipes.blogCategoryId, name: 'Recipes' };
    list(call('blog.saveCategory', { category: { ...category, invitation: ' Pull up a chair and bake along. ' } }));
    expect(list(call('blog.saveCategory', { category })).categories.find((c) => c.slug === 'recipes')!.invitation).toBe('Pull up a chair and bake along.');
    expect(index()!.categories.find((c) => c.slug === 'recipes')!.invitation).toBe('Pull up a chair and bake along.');
    expect(errorOf(call('blog.saveCategory', { category: { ...category, invitation: 'x'.repeat(141) } }))).toMatchObject({ code: 'BAD_REQUEST' });
    list(call('blog.saveCategory', { category: { ...category, invitation: '=1+1' } }));
    expect(String(env.tabs.readRows('BlogCategories').find((row) => row.slug === 'recipes')?.invitation)).toBe("'=1+1");
  });

  it('refuses unknown icons, more than three icons, an unknown heading style and a cover outside the Blog folder', async () => {
    const { env, call } = await blog();
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'secret.jpg', JPEG);
    for (const extra of [{ icons: ['dragon'] }, { icons: ['wheat', 'egg', 'cookie', 'bread'] }, { headingStyle: 'neon' }, { coverFileId: elsewhere }]) {
      expect(errorOf(call('blog.saveCategory', { category: { name: 'Garden', ...extra } }))).toMatchObject({ code: 'BAD_REQUEST' });
    }
    expect(env.tabs.readRows('BlogCategories').map((row) => row.name)).not.toContain('Garden');
  });

  it('adds the new columns to an older categories tab and reads its rows with no picture and the page background', async () => {
    const { env, list } = await blog();
    const old = env.sheet.get('BlogCategories')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => !['cover_file_id', 'icons', 'heading_style', 'invitation'].includes(name));
    env.sheet.set('BlogCategories', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    const categories = list().categories;
    expect(categories.map((c) => [c.name, c.coverFileId, c.icons, c.headingStyle, c.invitation])).toEqual([
      ['Homesteading', '', [], 'page', ''],
      ['Recipes', '', [], 'page', ''],
    ]);
    expect(env.sheet.get('BlogCategories')!.headers).toEqual(expect.arrayContaining(['cover_file_id', 'icons', 'heading_style', 'invitation']));
  });

  it('reads a mistyped icon or heading cell as no icon and the page background', async () => {
    const { env, list } = await blog();
    const tab = env.sheet.get('BlogCategories')!;
    const col = (name: string) => tab.headers.indexOf(name);
    tab.rows[0]![col('icons')] = 'wheat, dragon, egg';
    tab.rows[0]![col('heading_style')] = 'purple';
    expect(list().categories[0]).toMatchObject({ icons: ['wheat', 'egg'], headingStyle: 'page' });
  });

  it('gives each public post the first lines of its writing, and uses them on the storefront when there is no excerpt', async () => {
    const { env, call, save, index } = await blog();
    const words = 'Cold butter and a light hand make a flaky crust that shatters when you cut it. '.repeat(4);
    save({ title: 'Pie crust', body: `<h2>Start cold</h2><p>${words}</p>`, status: 'published' });
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    save({ title: 'Eggs', body: '<p>Fresh &amp; brown.</p>', excerpt: 'Our hens.', status: 'published' });
    const [eggs, pie] = index()!.posts;
    expect(eggs).toMatchObject({ excerpt: 'Our hens.', summary: 'Fresh & brown.' });
    expect(pie!.excerpt).toBe('');
    expect(pie!.summary).toMatch(/^Start cold Cold butter and a light hand .*…$/);
    expect(pie!.summary.length).toBeLessThanOrEqual(201);

    const reply = call('storefront.get');
    if (!reply.ok) throw new Error(reply.error.message);
    const latest = (reply.data as { blogLatest: { slug: string; excerpt: string }[] }).blogLatest;
    expect(latest.map((p) => [p.slug, p.excerpt])).toEqual([['eggs', 'Our hens.'], ['pie-crust', pie!.summary]]);
  });
});

describe('about the author (BLOG-14)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
  const fileOf = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return (reply.data as { fileId: string }).fileId;
  };

  it('starts blank, then saves the words and photo, updates the public copy and trashes a replaced photo', async () => {
    const { env, call, list, index, save } = await blog();
    expect(list(call('blog.list')).author).toEqual({ text: '', imageFileId: '', imageUrl: '' });
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });

    const first = fileOf(call('blog.uploadPhoto', { image: JPEG }));
    const saved = list(call('blog.saveAuthor', { text: '  We bake.  ', imageFileId: first }));
    expect(saved.author).toMatchObject({ text: 'We bake.', imageFileId: first, imageUrl: expect.stringContaining(first) });
    expect(index()!.author).toEqual({ text: 'We bake.', imageUrl: saved.author.imageUrl });

    const second = fileOf(call('blog.uploadPhoto', { image: JPEG }));
    list(call('blog.saveAuthor', { text: 'We bake.', imageFileId: second }));
    expect(env.files.get(first)?.trashed).toBe(true);

    const cleared = list(call('blog.saveAuthor', { text: '', imageFileId: '' }));
    expect(cleared.author).toEqual({ text: '', imageFileId: '', imageUrl: '' });
    expect(env.files.get(second)?.trashed).toBe(true);
  });

  it('refuses a photo outside the Blog folder and words that are too long', async () => {
    const { env, call } = await blog();
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'secret.jpg', JPEG);
    expect(errorOf(call('blog.saveAuthor', { text: 'Hi', imageFileId: elsewhere }))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(call('blog.saveAuthor', { text: 'x'.repeat(1501), imageFileId: '' }))).toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe('the blog front page hero (BLOG-20)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
  const fileOf = (reply: ApiResponse) => {
    if (!reply.ok) throw new Error(reply.error.message);
    return (reply.data as { fileId: string }).fileId;
  };
  const home = { eyebrow: '', heading: 'From the farm', text: '', imageFileId: '', icons: [], buttons: [] };

  it('starts with the default heading and nothing else, never the shop hero', async () => {
    const { call, list } = await blog();
    expect(call('settings.save', { values: { tagline: 'Shop tagline', hero_text: 'Shop words', hero_eyebrow: 'Shop eyebrow' } }).ok).toBe(true);
    expect(list().home).toMatchObject({ eyebrow: '', heading: 'From the farm', text: '', imageFileId: '', imageUrl: '', icons: [], buttons: [] });
  });

  it('saves the words, photo, icons and buttons, publishes them with category address names, and rebuilds the site', async () => {
    const { env, call, list, save, index } = await blog();
    const [recipes] = list().categories;
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    const photo = fileOf(call('blog.uploadPhoto', { image: JPEG }));
    const saved = list(
      call('blog.saveHome', {
        eyebrow: ' Welcome ',
        heading: 'Notes from the farm',
        text: 'Bread, hens and a garden.',
        imageFileId: photo,
        icons: ['wheat', 'egg', 'carrot'],
        buttons: [
          { label: 'Recipes', destination: 'category', blogCategoryId: recipes!.blogCategoryId, url: 'https://ignored.example.com' },
          { label: 'Our hens', destination: 'web', url: 'https://example.com/hens' },
        ],
      }),
    );
    expect(saved.siteUpdate).toBeDefined();
    expect(saved.home).toMatchObject({
      eyebrow: 'Welcome',
      heading: 'Notes from the farm',
      imageFileId: photo,
      icons: ['wheat', 'egg', 'carrot'],
      buttons: [
        { label: 'Recipes', destination: 'category', blogCategoryId: recipes!.blogCategoryId, url: '' },
        { label: 'Our hens', destination: 'web', blogCategoryId: '', url: 'https://example.com/hens' },
      ],
    });
    expect(index()!.home).toEqual({
      eyebrow: 'Welcome',
      heading: 'Notes from the farm',
      text: 'Bread, hens and a garden.',
      imageUrl: saved.home.imageUrl,
      icons: ['wheat', 'egg', 'carrot'],
      buttons: [
        { label: 'Recipes', destination: 'category', categorySlug: recipes!.slug, url: '' },
        { label: 'Our hens', destination: 'web', categorySlug: '', url: 'https://example.com/hens' },
      ],
      featured: null,
      background: 'plain',
    });

    const cleared = list(call('blog.saveHome', home));
    expect(cleared.home).toMatchObject({ imageUrl: '', icons: [], buttons: [] });
    expect(env.files.get(photo)?.trashed).toBe(true);
  });

  it('saves the accent background, keeps it when an older app leaves it out, and reads a hand-edited cell as plain (HOME-BG-01)', async () => {
    const { env, call, list, save, index } = await blog();
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    expect(list().home.background).toBe('plain');
    expect(list(call('blog.saveHome', { ...home, background: 'accent' })).home.background).toBe('accent');
    expect(index()!.home.background).toBe('accent');
    expect(list(call('blog.saveHome', home)).home.background).toBe('accent');
    expect(errorOf(call('blog.saveHome', { ...home, background: 'red' }))).toMatchObject({ code: 'BAD_REQUEST' });
    const at = env.tabs.readRows('Settings').findIndex((r) => r.key === 'blog_home_background');
    env.tabs.updateCells('Settings', at, { value: 'purple' });
    expect(list().home.background).toBe('plain');
  });

  it('keeps a formula-looking eyebrow as plain text', async () => {
    const { env, call, list } = await blog();
    list(call('blog.saveHome', { ...home, eyebrow: '=HYPERLINK("x")' }));
    const row = env.tabs.readRows('Settings').find((r) => r.key === 'blog_home_eyebrow');
    // Sheets keeps the apostrophe out of the value it gives back; it only stops the formula.
    expect(String(row?.value)).toBe(`'=HYPERLINK("x")`);
  });

  it('refuses a bad payload, a missing category, a non-https address and a photo outside the Blog folder', async () => {
    const { env, call } = await blog();
    expect(errorOf(call('blog.saveHome', { ...home, heading: '' }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('Add a heading.') });
    expect(errorOf(call('blog.saveHome', 'nope'))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(call('blog.saveHome', { ...home, buttons: [{ label: 'Go', destination: 'category', blogCategoryId: 'bcat-gone' }] }))).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'That category is no longer there. Pick another one.',
    });
    for (const url of ['http://example.com', 'javascript:alert(1)']) {
      expect(errorOf(call('blog.saveHome', { ...home, buttons: [{ label: 'Go', destination: 'web', url }] }))).toMatchObject({ code: 'BAD_REQUEST' });
    }
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'secret.jpg', JPEG);
    expect(errorOf(call('blog.saveHome', { ...home, imageFileId: elsewhere }))).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('needs the baker to be signed in', async () => {
    const { env } = await blog();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'blog.saveHome', payload: home }), env))).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('reads a hand-edited buttons cell that isn’t a list, or an http address in it, as no button', async () => {
    const { env, call, list } = await blog();
    list(call('blog.saveHome', home));
    const rows = env.tabs.readRows('Settings');
    const at = rows.findIndex((r) => r.key === 'blog_home_buttons_json');
    env.tabs.updateCells('Settings', at, { value: 'not json' });
    expect(list().home.buttons).toEqual([]);
    env.tabs.updateCells('Settings', at, { value: JSON.stringify([{ label: 'Bad', destination: 'web', url: 'http://example.com' }]) });
    expect(list().home.buttons).toEqual([]);
  });
});

describe('blog.saveHome featured story (BLOG-27)', () => {
  const base = { eyebrow: '', heading: 'From the farm', text: '', imageFileId: '', icons: [], buttons: [] };

  it('starts with no post and the default words', async () => {
    const { list, index } = await blog();
    expect(list().home.featured).toEqual({ postId: '', eyebrow: 'Start here', heading: 'A good place to begin', text: '' });
    expect(index()).toBeNull();
  });

  it('saves the pick, and shows it to readers only while the post is published', async () => {
    const { call, save, list, index } = await blog();
    const [draft] = save({ title: 'Pie crust', body: '<p>Cold butter.</p>' }).posts;
    const featured = { postId: draft!.postId, eyebrow: '', heading: 'Begin here', text: 'Our favourite.' };
    expect(list(call('blog.saveHome', { ...base, featured })).home.featured).toEqual(featured);
    expect(index()!.home.featured).toBeNull();
    save({ postId: draft!.postId, title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'published' });
    expect(index()!.home.featured).toEqual({ slug: 'pie-crust', eyebrow: '', heading: 'Begin here', text: 'Our favourite.' });
  });

  it('keeps the saved pick when a save leaves it out, and reads a blank heading as the default', async () => {
    const { call, save, list } = await blog();
    const [post] = save({ title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'published' }).posts;
    list(call('blog.saveHome', { ...base, featured: { postId: post!.postId, eyebrow: 'Hi', heading: '', text: '' } }));
    expect(list(call('blog.saveHome', base)).home.featured).toEqual({ postId: post!.postId, eyebrow: 'Hi', heading: 'A good place to begin', text: '' });
  });

  it('refuses a post that is not there', async () => {
    const { call } = await blog();
    expect(errorOf(call('blog.saveHome', { ...base, featured: { postId: 'post-gone', eyebrow: '', heading: '', text: '' } }))).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'That post is no longer there. Pick another one.',
    });
  });
});

describe('newest posts and post days (BLOG-03)', () => {
  const publish = (save: (post: Record<string, unknown>) => unknown, title: string) =>
    save({ title, body: '<p>Words.</p>', status: 'published', excerpt: `${title} excerpt` });

  it("dates each post by the shop's own day, not the UTC day", async () => {
    const { env, save, index } = await blog();
    // 03:00 UTC on Dec 29 is still Dec 28 in Denver.
    env.clock.now = new Date('2026-12-29T03:00:00Z');
    publish(save, 'Late night loaf');
    expect(index()!.posts[0]).toMatchObject({ slug: 'late-night-loaf', publishedOn: '2026-12-28' });
  });

  it('shows the three newest published posts in the storefront data, and refreshes it on save', async () => {
    const { env, call, save } = await blog();
    const storefront = () => {
      const reply = call('storefront.get');
      if (!reply.ok) throw new Error(reply.error.message);
      return (reply.data as { blogLatest?: { slug: string }[] }).blogLatest ?? [];
    };
    expect(storefront()).toEqual([]);
    for (const [day, title] of [['01', 'One'], ['02', 'Two'], ['03', 'Three'], ['04', 'Four']] as const) {
      env.clock.now = new Date(`2026-12-${day}T18:00:00Z`);
      publish(save, title);
    }
    save({ title: 'Secret draft', body: '<p>Shh.</p>' });
    expect(storefront().map((post) => post.slug)).toEqual(['four', 'three', 'two']);
  });
});

describe('the storefront\'s newest posts name their category (BLOG-29)', () => {
  it('adds the category name, and leaves it out for a post without one', async () => {
    const { list, call, save } = await blog();
    const recipes = list().categories.find((c) => c.slug === 'recipes')!;
    save({ title: 'Pie', body: '<p>.</p>', status: 'published', blogCategoryId: recipes.blogCategoryId });
    save({ title: 'Loose', body: '<p>.</p>', status: 'published' });
    const reply = call('storefront.get');
    if (!reply.ok) throw new Error(reply.error.message);
    const latest = (reply.data as { blogLatest: { slug: string; categoryName?: string }[] }).blogLatest;
    expect(latest.find((post) => post.slug === 'pie')?.categoryName).toBe('Recipes');
    expect(latest.find((post) => post.slug === 'loose')).not.toHaveProperty('categoryName');
  });
});

describe('blog photos (BLOG-05)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';

  it('sets, replaces and removes a cover in the Blog folder, and updates the public copy', async () => {
    const { env, call, save, list, index } = await blog();
    const [post] = save({ title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'published' }).posts;
    const postId = post!.postId;

    const first = list(call('blog.uploadCover', { postId, image: JPEG })).posts[0]!;
    expect(first.coverUrl).toContain(first.coverFileId);
    const file = env.files.get(first.coverFileId)!;
    expect(file).toMatchObject({ linkShared: true, name: expect.stringMatching(/^pie-crust-cover-\d+\.jpg$/) });
    expect(env.files.get(file.parentId ?? '')?.name).toBe('Blog');
    expect(index()!.posts[0]!.coverUrl).toBe(first.coverUrl);

    const second = list(call('blog.uploadCover', { postId, image: JPEG })).posts[0]!;
    expect(env.files.get(first.coverFileId)?.trashed).toBe(true);

    const removed = list(call('blog.removeCover', { postId })).posts[0]!;
    expect(removed).toMatchObject({ coverFileId: '', coverUrl: '' });
    expect(env.files.get(second.coverFileId)?.trashed).toBe(true);
    expect(index()!.posts[0]!.coverUrl).toBe('');
  });

  it('takes a cover with the save, even for a new post, and trashes the one it replaces (BLOG-07)', async () => {
    const { env, call, save } = await blog();
    const photo = (reply: ApiResponse) => {
      if (!reply.ok) throw new Error(reply.error.message);
      return (reply.data as { fileId: string }).fileId;
    };
    const first = photo(call('blog.uploadPhoto', { image: JPEG }));
    const [post] = save({ title: 'Pie crust', coverFileId: first }).posts;
    expect(post).toMatchObject({ coverFileId: first, coverUrl: expect.stringContaining(first) });

    const kept = save({ postId: post!.postId, title: 'Pie crust tips' }).posts[0]!;
    expect(kept.coverFileId).toBe(first);

    const second = photo(call('blog.uploadPhoto', { image: JPEG }));
    expect(save({ postId: post!.postId, title: 'Pie crust', coverFileId: second }).posts[0]!.coverFileId).toBe(second);
    expect(env.files.get(first)?.trashed).toBe(true);

    expect(save({ postId: post!.postId, title: 'Pie crust', coverFileId: '' }).posts[0]!.coverFileId).toBe('');
    expect(env.files.get(second)?.trashed).toBe(true);
  });

  it('refuses a cover that isn’t a photo in the Blog folder', async () => {
    const { env, call } = await blog();
    const elsewhere = env.drive.saveImage(env.drive.createFolder('Private', null), 'secret.jpg', JPEG);
    expect(errorOf(call('blog.savePost', { post: { title: 'Pie', coverFileId: elsewhere } }))).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('saves a photo for inside a post and gives back its address', async () => {
    const { env, call } = await blog();
    const reply = call('blog.uploadPhoto', { image: JPEG });
    if (!reply.ok) throw new Error(reply.error.message);
    const { fileId, url } = reply.data as { fileId: string; url: string };
    expect(url).toContain(fileId);
    expect(env.files.get(fileId)).toMatchObject({ linkShared: true, trashed: false });
  });

  it('refuses a missing post, a non-JPEG and anyone signed out', async () => {
    const { env, call } = await blog();
    expect(errorOf(call('blog.uploadCover', { postId: 'nope', image: JPEG }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(errorOf(call('blog.uploadPhoto', { image: 'iVBORw0KGgo' }))).toMatchObject({ code: 'BAD_REQUEST' });
    const reply = handleRequest(JSON.stringify({ action: 'blog.uploadPhoto', payload: { image: JPEG } }), env);
    expect(errorOf(reply)).toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

describe('updating the blog site (BLOG-06)', () => {
  const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';

  async function deploying(result: () => 'started' | 'off') {
    const shop = await blog();
    const errors: string[] = [];
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return result();
    };
    shop.env.logError = (line) => errors.push(line);
    return { ...shop, errors, deploys: () => deploys };
  }

  it('rebuilds the site when a published post changes, but not for drafts', async () => {
    const { save, call, list, deploys } = await deploying(() => 'started');
    const draft = save({ title: 'Pie crust', body: '<p>Cold butter.</p>' });
    expect(draft.siteUpdate).toBeUndefined();
    expect(deploys()).toBe(0);

    const postId = draft.posts[0]!.postId;
    expect(save({ postId, title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'published' }).siteUpdate).toBe('started');
    expect(list(call('blog.uploadCover', { postId, image: JPEG })).siteUpdate).toBe('started');
    expect(save({ postId, title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'draft' }).siteUpdate).toBe('started');
    expect(deploys()).toBe(3);
  });

  it('rebuilds after an author change only when posts are published (BLOG-14)', async () => {
    const { save, call, list } = await deploying(() => 'started');
    expect(list(call('blog.saveAuthor', { text: 'Hi', imageFileId: '' })).siteUpdate).toBeUndefined();
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    expect(list(call('blog.saveAuthor', { text: 'Hello', imageFileId: '' })).siteUpdate).toBe('started');
  });

  it('rebuilds after a category change only when posts are published', async () => {
    const { save, call, list, deploys } = await deploying(() => 'started');
    const category = (name: string) => list(call('blog.saveCategory', { category: { name } }));
    expect(category('Bread').siteUpdate).toBeUndefined();
    save({ title: 'Pie crust', body: '<p>Cold butter.</p>', status: 'published' });
    expect(category('Pies').siteUpdate).toBe('started');
    expect(deploys()).toBe(2);
  });

  it('says off without a GitHub key, and failed (still saved) when GitHub says no', async () => {
    const off = await deploying(() => 'off');
    expect(off.save({ title: 'Pie', body: '<p>.</p>', status: 'published' }).siteUpdate).toBe('off');

    const failed = await deploying(() => {
      throw new Error('GitHub answered 401');
    });
    const saved = failed.save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    expect(saved.siteUpdate).toBe('failed');
    expect(saved.posts).toHaveLength(1);
    expect(failed.errors).toEqual([expect.stringContaining('GitHub answered 401')]);
  });

  it('lets the signed-in baker start an update by hand, and nobody else', async () => {
    const { env, call } = await deploying(() => 'started');
    const reply = call('blog.updateSite');
    expect(reply.ok && blogUpdateSiteDataSchema.parse(reply.data)).toEqual({ siteUpdate: 'started' });
    const anonymous = handleRequest(JSON.stringify({ action: 'blog.updateSite', payload: {} }), env);
    expect(errorOf(anonymous)).toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

describe('shop changes the blog shows (BLOG-16)', () => {
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  async function shop(result: () => 'started' | 'off' = () => 'started') {
    const shop = await blog();
    const errors: string[] = [];
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return result();
    };
    shop.env.logError = (line) => errors.push(line);
    const settings = (reply: ApiResponse) => {
      if (!reply.ok) throw new Error(reply.error.message);
      return settingsDataSchema.parse(reply.data);
    };
    const saveSettings = (values: Record<string, string>) => settings(shop.call('settings.save', { values }));
    const publish = () => shop.save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    return { ...shop, errors, deploys: () => deploys, settings, saveSettings, publish };
  }

  it('rebuilds the blog when the shop name, story or colors change while posts are published', async () => {
    const { publish, saveSettings, deploys } = await shop();
    publish();
    const before = deploys();
    expect(saveSettings({ business_name: 'Annathan Farms' }).siteUpdate).toBe('started');
    expect(saveSettings({ about_text: 'We bake on the farm.' }).siteUpdate).toBe('started');
    expect(saveSettings({ accent_color: '#638E59' }).siteUpdate).toBe('started');
    expect(deploys() - before).toBe(3);
  });

  it('rebuilds the blog when the logo changes while posts are published', async () => {
    const { publish, call, settings } = await shop();
    publish();
    expect(settings(call('settings.uploadLogo', { image: PNG })).siteUpdate).toBe('started');
    expect(settings(call('settings.removeLogo')).siteUpdate).toBe('started');
  });

  it('doesn’t rebuild with no published posts, for settings the blog doesn’t show, or when nothing changed', async () => {
    const { save, publish, saveSettings, deploys } = await shop();
    save({ title: 'Draft', body: '<p>.</p>' });
    expect(saveSettings({ business_name: 'Annathan Farms' }).siteUpdate).toBeUndefined();
    expect(deploys()).toBe(0);

    publish();
    const before = deploys();
    expect(saveSettings({ policies_text: 'No refunds on pies.' }).siteUpdate).toBeUndefined();
    // The retired Full story link (PAGES-01).
    expect(saveSettings({ about_link_url: 'https://annathanfarms.com/about' }).siteUpdate).toBeUndefined();
    expect(saveSettings({ business_name: 'Annathan Farms' }).siteUpdate).toBeUndefined();
    expect(deploys()).toBe(before);
  });

  it('still saves when the blog update is off or fails', async () => {
    const off = await shop(() => 'off');
    off.publish();
    expect(off.saveSettings({ business_name: 'Annathan Farms' })).toMatchObject({ siteUpdate: 'off', settings: { business_name: 'Annathan Farms' } });

    const failed = await shop(() => {
      throw new Error('GitHub answered 401');
    });
    failed.publish();
    failed.errors.length = 0;
    const saved = failed.saveSettings({ business_name: 'Annathan Farms' });
    expect(saved).toMatchObject({ siteUpdate: 'failed', settings: { business_name: 'Annathan Farms' } });
    expect(failed.errors).toEqual([expect.stringContaining('GitHub answered 401')]);
  });
});

describe('scheduled posts (BLOG-22)', () => {
  // The test clock is 5:00 AM on Monday, November 30, in Denver (the shop's time zone).
  async function scheduling(result: () => 'started' | 'off' = () => 'started') {
    const shop = await blog();
    const errors: string[] = [];
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return result();
    };
    shop.env.logError = (line) => errors.push(line);
    const draft = (title: string, body = '<p>Words.</p>') => shop.save({ title, body }).posts.find((p) => p.title === title)!;
    const schedule = (postId: string, title: string, date: string, time: string, body = '<p>Words.</p>') =>
      shop.call('blog.savePost', { post: { postId, title, body, status: 'draft', publishAt: { date, time } } });
    const post = (postId: string) => shop.list().posts.find((p) => p.postId === postId)!;
    const logs = () => shop.env.tabs.readRows('Log').map((row) => row.message ?? '');
    return { ...shop, errors, deploys: () => deploys, draft, schedule, post, logs };
  }

  it('sends the shop’s time zone with the list', async () => {
    const { list } = await scheduling();
    expect(list().timezone).toBe('America/Denver');
  });

  it('saves a schedule in the shop’s time zone and keeps the post private until then', async () => {
    const { draft, schedule, post, index, copy, deploys } = await scheduling();
    const { postId } = draft('Pie crust');
    const reply = schedule(postId, 'Pie crust', '2026-12-01', '09:30');
    expect(reply.ok && blogListDataSchema.parse(reply.data).siteUpdate).toBeUndefined();
    expect(post(postId)).toMatchObject({ status: 'draft', publishAt: '2026-12-01T16:30:00.000Z', publishedAt: '' });
    expect(index()!.posts).toEqual([]);
    expect(copy('pie-crust')).toBeNull();
    expect(deploys()).toBe(0);
  });

  it('refuses a time that has passed, and a post with no writing', async () => {
    const { draft, schedule } = await scheduling();
    const { postId } = draft('Pie crust');
    expect(errorOf(schedule(postId, 'Pie crust', '2026-11-30', '04:30'))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('future') });
    expect(errorOf(schedule(postId, 'Pie crust', '2026-11-30', '05:00'))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(schedule(postId, 'Pie crust', '2026-12-01', '09:00', '  '))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('writing') });
    expect(errorOf(schedule(postId, 'Pie crust', '2026-12-01', '25:00'))).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('keeps the schedule when an older admin saves without it, and cancels it with null', async () => {
    const { draft, schedule, save, post } = await scheduling();
    const { postId } = draft('Pie crust');
    schedule(postId, 'Pie crust', '2026-12-01', '09:30');
    save({ postId, title: 'Pie crust, take two', body: '<p>Words.</p>' });
    expect(post(postId)).toMatchObject({ title: 'Pie crust, take two', publishAt: '2026-12-01T16:30:00.000Z' });
    expect(() => save({ postId, title: 'Pie crust', body: '' })).toThrow('writing');
    save({ postId, title: 'Pie crust', body: '<p>Words.</p>', publishAt: null });
    expect(post(postId)).toMatchObject({ status: 'draft', publishAt: '' });
  });

  it('clears the schedule when the baker publishes now', async () => {
    const { env, draft, schedule, save, post } = await scheduling();
    const { postId } = draft('Pie crust');
    schedule(postId, 'Pie crust', '2026-12-01', '09:30');
    save({ postId, title: 'Pie crust', body: '<p>Words.</p>', status: 'published' });
    expect(post(postId)).toMatchObject({ status: 'published', publishAt: '', publishedAt: env.clock.now.toISOString() });
  });

  it('the timer publishes only posts whose time has come, with one site update for all of them', async () => {
    const { env, draft, schedule, post, index, copy, deploys, logs } = await scheduling();
    const first = draft('Pie crust').postId;
    const second = draft('Bread').postId;
    const later = draft('Jam').postId;
    const plain = draft('Notes').postId;
    schedule(first, 'Pie crust', '2026-12-01', '09:00');
    schedule(second, 'Bread', '2026-12-01', '09:30', '<p>Words.</p>');
    schedule(later, 'Jam', '2026-12-02', '09:00');

    expect(publishDuePosts(env)).toEqual({ published: 0 });
    expect(deploys()).toBe(0);

    env.clock.now = new Date('2026-12-01T16:40:00Z');
    expect(publishDuePosts(env)).toEqual({ published: 2, siteUpdate: 'started' });
    expect(deploys()).toBe(1);
    expect(post(first)).toMatchObject({ status: 'published', publishAt: '', publishedAt: '2026-12-01T16:00:00.000Z' });
    expect(post(second)).toMatchObject({ status: 'published', publishAt: '', publishedAt: '2026-12-01T16:30:00.000Z' });
    expect(post(later)).toMatchObject({ status: 'draft', publishAt: '2026-12-02T16:00:00.000Z' });
    expect(post(plain)).toMatchObject({ status: 'draft', publishAt: '' });
    expect(index()!.posts.map((p) => p.slug)).toEqual(['bread', 'pie-crust']);
    expect(copy('pie-crust')).toMatchObject({ body: '<p>Words.</p>' });
    expect(copy('jam')).toBeNull();
    expect(logs()).toEqual(expect.arrayContaining([expect.stringContaining('Pie crust'), expect.stringContaining('Bread')]));

    expect(publishDuePosts(env)).toEqual({ published: 0 });
    expect(deploys()).toBe(1);
  });

  it('skips reading posts while nothing is due, but notices a new schedule straight away', async () => {
    const { env, draft, schedule, post } = await scheduling();
    const jam = draft('Jam').postId;
    schedule(jam, 'Jam', '2026-12-02', '09:00');
    publishDuePosts(env);
    // Changed in the Sheet by hand: the timer goes by what it found until its note runs out.
    env.tabs.updateCells('Posts', 0, { publish_at: '2026-11-30T11:00:00.000Z' });
    expect(publishDuePosts(env)).toEqual({ published: 0 });
    const pie = draft('Pie').postId;
    schedule(pie, 'Pie', '2026-11-30', '06:00');
    env.clock.now = new Date('2026-11-30T13:05:00Z');
    expect(publishDuePosts(env).published).toBe(2);
    expect(post(jam).status).toBe('published');
  });

  it('still publishes when the site can’t update, and says why in the Log and Problems', async () => {
    const off = await scheduling(() => 'off');
    const a = off.draft('Pie').postId;
    off.schedule(a, 'Pie', '2026-12-01', '09:00');
    off.env.clock.now = new Date('2026-12-02T00:00:00Z');
    expect(publishDuePosts(off.env)).toEqual({ published: 1, siteUpdate: 'off' });
    expect(off.post(a).status).toBe('published');
    expect(off.logs()).toEqual(expect.arrayContaining([expect.stringContaining('Update the blog')]));

    const failed = await scheduling(() => {
      throw new Error('GitHub answered 401');
    });
    const b = failed.draft('Pie').postId;
    failed.schedule(b, 'Pie', '2026-12-01', '09:00');
    failed.env.clock.now = new Date('2026-12-02T00:00:00Z');
    expect(publishDuePosts(failed.env)).toEqual({ published: 1, siteUpdate: 'failed' });
    expect(failed.post(b).status).toBe('published');
    expect(failed.errors).toEqual([expect.stringContaining('GitHub answered 401')]);
  });

  it('still publishes on time after a script update, before the Authors tab exists (BLOG-AUTHORS-01)', async () => {
    const { env, draft, schedule, post } = await scheduling();
    const pie = draft('Pie').postId;
    schedule(pie, 'Pie', '2026-12-01', '09:00');
    env.sheet.delete('BlogAuthors');
    env.clock.now = new Date('2026-12-02T00:00:00Z');
    expect(publishDuePosts(env)).toMatchObject({ published: 1 });
    expect(post(pie).status).toBe('published');
  });

  it('does nothing for a shop without the blog’s tabs', async () => {
    const { env, deploys } = await scheduling();
    env.sheet.delete('Posts');
    expect(publishDuePosts(env)).toEqual({ published: 0 });
    expect(env.sheet.has('Posts')).toBe(false);
    expect(deploys()).toBe(0);
  });

  it('adds the publish time column to a shop that set up before scheduling arrived', async () => {
    const { env, list } = await scheduling();
    const old = env.sheet.get('Posts')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => name !== 'publish_at');
    env.sheet.set('Posts', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    expect(list().posts).toEqual([]);
    expect(env.sheet.get('Posts')!.headers).toContain('publish_at');
  });
});

describe('recipe cards from goods (RECIPE-LINK-01)', () => {
  async function recipeShop() {
    const shop = await blog();
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return 'started';
    };
    const good = (name: string, extra: Record<string, unknown> = {}) => {
      const reply = shop.call('goods.save', { good: { name, priceType: 'variable', ...extra } });
      if (!reply.ok) throw new Error(reply.error.message);
      return (reply.data as { goodId: string }).goodId;
    };
    const sourdough = good('Sourdough');
    good('Plain roll');
    shop.call('goods.saveIngredients', {
      goodId: sourdough,
      yieldQty: 2,
      yieldUnit: 'loaves',
      prepMinutes: 30,
      bakeMinutes: 45,
      ingredients: [
        { ingredient: 'Flour', qty: 1000, unit: 'g', note: 'bread flour' },
        { ingredient: '=Water', qty: 700, unit: 'g' },
      ],
    });
    shop.env.tabs.updateCells('Goods', shop.env.tabs.readRows('Goods').findIndex((row) => row.good_id === sourdough), {
      description: 'Our country loaf.',
      internal_notes: 'Secret supplier',
      recipe_method: 'Mix.\n## Bake\nBake 45 minutes.',
      recipe_notes: "'-Keeps 3 days",
    });
    return { ...shop, sourdough, good, deploys: () => deploys };
  }

  const CARD = {
    name: 'Sourdough',
    description: 'Our country loaf.',
    yield: '2 loaves',
    prepMinutes: 30,
    cookMinutes: 45,
    ingredients: [{ heading: '', items: ['1,000 g Flour, bread flour', '700 g =Water'] }],
    steps: [
      { heading: '', items: ['Mix.'] },
      { heading: 'Bake', items: ['Bake 45 minutes.'] },
    ],
    notes: ['-Keeps 3 days'],
    imageUrl: '',
  };

  it('tells the admin it can link a good’s recipe', async () => {
    const { list } = await blog();
    expect(list().recipeLinks).toBe(true);
  });

  it('links a good, builds the public card from it, keeps the link when left out and removes it when blank', async () => {
    const { env, save, list, copy, sourdough } = await recipeShop();
    const [post] = save({ title: 'Our loaf', body: '<p>Bread.</p>', status: 'published', recipeGoodId: sourdough }).posts;
    expect(post!.recipeGoodId).toBe(sourdough);
    expect(env.tabs.readRows('Posts')[0]!.recipe_good_id).toBe(sourdough);
    expect(copy('our-loaf')!.recipe).toEqual(CARD);
    // Only what the card shows goes public: never the good's private notes, costs or Doc.
    expect(JSON.stringify(copy('our-loaf'))).not.toMatch(/Secret supplier|recipeDocId|internal/);

    save({ postId: post!.postId, title: 'Our loaf', body: '<p>Bread!</p>', status: 'published' });
    expect(list().posts[0]!.recipeGoodId).toBe(sourdough);
    expect(copy('our-loaf')!.recipe).toEqual(CARD);

    save({ postId: post!.postId, title: 'Our loaf', body: '<p>Bread!</p>', status: 'published', recipeGoodId: '' });
    expect(list().posts[0]!.recipeGoodId).toBe('');
    expect(copy('our-loaf')!.recipe).toBeNull();
  });

  it('gives no card while the linked good has no steps yet', async () => {
    const { save, copy, good } = await recipeShop();
    const roll = good('Dinner roll');
    save({ title: 'Rolls', body: '<p>x</p>', status: 'published', recipeGoodId: roll });
    expect(copy('rolls')!.recipe).toBeNull();
  });

  it('refuses a good that isn’t there or isn’t a good, and saves nothing', async () => {
    const { call, list, good } = await recipeShop();
    const box = good('Bread box', { kind: 'box' });
    for (const recipeGoodId of ['nope', box]) {
      expect(errorOf(call('blog.savePost', { post: { title: 'Pie', body: '<p>x</p>', recipeGoodId } }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('Pick another recipe') });
    }
    expect(list().posts).toEqual([]);
  });

  it('ignores the old typed recipe card', async () => {
    const { env, save, copy } = await recipeShop();
    save({ title: 'Pie', body: '<p>x</p>', status: 'published' });
    env.tabs.updateCells('Posts', 0, { recipe_json: JSON.stringify(CARD) });
    save({ postId: env.tabs.readRows('Posts')[0]!.post_id, title: 'Pie', body: '<p>y</p>', status: 'published' });
    expect(copy('pie')!.recipe).toBeNull();
  });

  it('rewrites the card and rebuilds the blog when the linked good’s recipe changes', async () => {
    const { call, save, copy, deploys, sourdough } = await recipeShop();
    save({ title: 'Our loaf', body: '<p>Bread.</p>', status: 'published', recipeGoodId: sourdough });
    const before = deploys();

    const reply = call('goods.saveRecipeText', { goodId: sourdough, method: 'Mix.\nShape.\nBake.', notes: '' });
    expect(reply.ok && reply.data).toMatchObject({ siteUpdate: 'started' });
    expect(copy('our-loaf')!.recipe).toMatchObject({ steps: [{ heading: '', items: ['Mix.', 'Shape.', 'Bake.'] }], notes: [] });
    expect(deploys()).toBe(before + 1);

    call('goods.saveIngredients', { goodId: sourdough, yieldQty: 1, yieldUnit: 'loaf', prepMinutes: 20, ingredients: [{ ingredient: 'Flour', qty: 500, unit: 'g' }] });
    expect(copy('our-loaf')!.recipe).toMatchObject({ yield: '1 loaf', prepMinutes: 20, cookMinutes: 45, ingredients: [{ heading: '', items: ['500 g Flour'] }] });
    expect(deploys()).toBe(before + 2);
  });

  it('shows the good’s main photo on the card and refreshes it when the photo changes (RECIPE-PHOTO-01)', async () => {
    const { call, save, copy, deploys, sourdough } = await recipeShop();
    save({ title: 'Our loaf', body: '<p>Bread.</p>', status: 'published', recipeGoodId: sourdough });
    expect(copy('our-loaf')!.recipe!.imageUrl).toBe('');
    const before = deploys();

    const reply = call('goods.addImage', { goodId: sourdough, image: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==' });
    expect(reply.ok && reply.data).toMatchObject({ siteUpdate: 'started' });
    expect(copy('our-loaf')!.recipe!.imageUrl).toMatch(/^https:\/\//);
    expect(deploys()).toBe(before + 1);
  });

  it('leaves the blog alone when a save doesn’t change a published card', async () => {
    const { call, save, deploys, sourdough, good } = await recipeShop();
    const roll = good('Dinner roll');
    save({ title: 'Our loaf', body: '<p>Bread.</p>', recipeGoodId: sourdough });
    save({ title: 'Rolls', body: '<p>Rolls.</p>', status: 'published' });
    const before = deploys();
    // A draft's card isn't public, a good no post links isn't either, and the same recipe saved again changes nothing.
    call('goods.saveRecipeText', { goodId: sourdough, method: 'Stir.', notes: '' });
    call('goods.saveRecipeText', { goodId: roll, method: 'Shape.', notes: '' });
    expect(deploys()).toBe(before);
  });

  it('lists the goods with a recipe for the picker, with the card each would show', async () => {
    const { call, sourdough, good, env } = await recipeShop();
    const roll = good('Dinner roll');
    const docId = env.drive.createDoc('x', 'Recipe', '<p>Shape</p>');
    env.tabs.updateCells('Goods', env.tabs.readRows('Goods').findIndex((row) => row.good_id === roll), { recipe_doc_id: docId });
    const reply = call('blog.recipeGoods');
    expect(reply.ok && reply.data).toEqual({
      goods: [
        { goodId: roll, name: 'Dinner roll', card: null, stepsInDoc: true },
        { goodId: sourdough, name: 'Sourdough', card: CARD, stepsInDoc: false },
      ],
    });
  });

  it('needs the baker to be signed in to list recipes', async () => {
    const { env } = await recipeShop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'blog.recipeGoods', payload: {} }), env))?.code).toBe('UNAUTHORIZED');
  });

  it('adds the recipe link column to a shop that set up before recipe links arrived', async () => {
    const { env, list } = await blog();
    const old = env.sheet.get('Posts')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => name !== 'recipe_good_id');
    env.sheet.set('Posts', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    expect(list().posts).toEqual([]);
    expect(env.sheet.get('Posts')!.headers).toContain('recipe_good_id');
  });
});

describe('blog ads (BLOG-23)', () => {
  const PUB = 'ca-pub-1234567890123456';
  const ADS = { on: true, publisherId: PUB, slotId: '9876543210' };

  async function adShop() {
    const shop = await blog();
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return 'started';
    };
    const saveAds = (ads: Record<string, unknown>) => shop.list(shop.call('blog.saveAds', ads));
    return { ...shop, saveAds, deploys: () => deploys };
  }

  it('starts off with no IDs, saved as Settings keys', async () => {
    const { env, list } = await adShop();
    expect(list().ads).toEqual({ on: false, publisherId: '', slotId: '' });
    expect(env.tabs.readRows('Settings').map((r) => r.key)).toEqual(expect.arrayContaining(['blog_ads_publisher_id', 'blog_ads_slot_id', 'blog_ads_on']));
  });

  it('saves the IDs and the switch, tidying a pasted pub- ID, and puts them in the public list', async () => {
    const { saveAds, index } = await adShop();
    expect(saveAds({ on: false, publisherId: ' pub-1234567890123456 ', slotId: '9876543210' }).ads).toEqual({ ...ADS, on: false });
    expect(index()!.ads).toEqual({ ...ADS, on: false });
    expect(saveAds(ADS).ads).toEqual(ADS);
    expect(index()!.ads).toEqual(ADS);
  });

  it('refuses mistyped IDs, and ads on without both IDs', async () => {
    const { call, list } = await adShop();
    expect(errorOf(call('blog.saveAds', { ...ADS, publisherId: 'ca-pub-123' }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('ca-pub-') });
    expect(errorOf(call('blog.saveAds', { ...ADS, slotId: '12"><script>' }))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(errorOf(call('blog.saveAds', { on: true, publisherId: '', slotId: '' }))).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('before turning ads on') });
    expect(errorOf(call('blog.saveAds', 'nope'))).toMatchObject({ code: 'BAD_REQUEST' });
    expect(list().ads).toEqual({ on: false, publisherId: '', slotId: '' });
  });

  it('never puts a hand-typed bad ID from the Sheet in the public list', async () => {
    const { env, saveAds, save, index } = await adShop();
    saveAds(ADS);
    const at = env.tabs.readRows('Settings').findIndex((r) => r.key === 'blog_ads_slot_id');
    env.tabs.updateCells('Settings', at, { value: '12"><script>' });
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    expect(index()!.ads).toEqual({ ...ADS, slotId: '' });
  });

  it('is only for the signed-in baker', async () => {
    const { env } = await adShop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'blog.saveAds', payload: ADS }), env))).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('rebuilds for a new publisher ID (ads.txt), and for other changes only when readers would see them', async () => {
    const { saveAds, save, deploys } = await adShop();
    expect(saveAds({ on: false, publisherId: PUB, slotId: '' }).siteUpdate).toBe('started');
    expect(saveAds({ on: false, publisherId: PUB, slotId: '42' }).siteUpdate).toBeUndefined();
    expect(saveAds({ ...ADS, slotId: '42' }).siteUpdate).toBeUndefined();
    save({ title: 'Pie', body: '<p>.</p>', status: 'published' });
    const before = deploys();
    expect(saveAds({ ...ADS, slotId: '42' }).siteUpdate).toBeUndefined();
    expect(saveAds(ADS).siteUpdate).toBe('started');
    expect(saveAds({ ...ADS, on: false }).siteUpdate).toBe('started');
    expect(saveAds({ ...ADS, on: false, slotId: '7' }).siteUpdate).toBeUndefined();
    expect(deploys()).toBe(before + 2);
  });

  it('keeps a post\'s No ads switch, in the admin list and the public list', async () => {
    const { save, index, list } = await adShop();
    const [post] = save({ title: 'Pie', body: '<p>.</p>', status: 'published', noAds: true }).posts;
    expect(post!.noAds).toBe(true);
    expect(index()!.posts[0]!.noAds).toBe(true);
    // An older admin leaves it out, which keeps it.
    save({ postId: post!.postId, title: 'Pie', body: '<p>..</p>', status: 'published' });
    expect(list().posts[0]!.noAds).toBe(true);
    save({ postId: post!.postId, title: 'Pie', body: '<p>..</p>', status: 'published', noAds: false });
    expect(index()!.posts[0]!.noAds).toBe(false);
  });

  it('adds the No ads column to a shop that set up before ads arrived, reading as ads allowed', async () => {
    const { env, save, list } = await adShop();
    save({ title: 'Pie', body: '<p>.</p>' });
    const old = env.sheet.get('Posts')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => name !== 'no_ads');
    env.sheet.set('Posts', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    expect(list().posts).toEqual([expect.objectContaining({ title: 'Pie', noAds: false })]);
    expect(env.sheet.get('Posts')!.headers).toContain('no_ads');
  });
});

describe('pages (PAGES-01)', () => {
  async function pages() {
    const shop = await blog();
    let deploys = 0;
    shop.env.startSiteDeploy = () => {
      deploys += 1;
      return 'started';
    };
    const ourStory = () => shop.list().pages!.find((page) => page.slug === 'our-story')!;
    const storefront = () => {
      const reply = shop.call('storefront.get');
      if (!reply.ok) throw new Error(reply.error.message);
      return storefrontDataSchema.parse(reply.data);
    };
    return { ...shop, deploys: () => deploys, ourStory, storefront };
  }

  it('starts with an Our story draft in the menu with no ads, made once however often the list is read', async () => {
    const { env, list, ourStory } = await pages();
    const data = list();
    list();
    expect(data.posts).toEqual([]);
    expect(data.pages).toEqual([expect.objectContaining({ kind: 'page', slug: 'our-story', title: 'Our story', status: 'draft', showInMenu: true, noAds: true })]);
    expect(env.tabs.readRows('Posts').filter((row) => row.slug === 'our-story')).toHaveLength(1);
    expect(ourStory().blogCategoryId).toBe('');
  });

  it('adds the page columns to an older Posts tab, reading its rows as posts', async () => {
    const { env, save, list } = await pages();
    save({ title: 'Pie', body: '<p>.</p>' });
    const old = env.sheet.get('Posts')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => name !== 'kind' && name !== 'show_in_menu');
    env.sheet.set('Posts', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    const data = list();
    expect(env.sheet.get('Posts')!.headers).toEqual(expect.arrayContaining(['kind', 'show_in_menu']));
    expect(data.posts.map((post) => [post.slug, post.kind])).toEqual([['pie', 'post']]);
    expect(data.pages!.map((page) => page.slug)).toEqual(['our-story']);
  });

  it('publishes a page as a page: no category, recipe, schedule or disclosure, kept out of the posts and the newest posts', async () => {
    const { list, save, index, copy, storefront, deploys, ourStory } = await pages();
    const recipes = list().categories.find((c) => c.slug === 'recipes')!;
    save({ postId: ourStory().postId, kind: 'page', title: 'Our story', body: '<p>How we got here.</p>', status: 'published', blogCategoryId: recipes.blogCategoryId, disclosure: true });
    expect(ourStory()).toMatchObject({ status: 'published', blogCategoryId: '', disclosure: false, kind: 'page' });
    expect(deploys()).toBe(1);
    expect(index()!.posts).toEqual([]);
    expect(index()!.pages).toEqual([expect.objectContaining({ slug: 'our-story', title: 'Our story', showInMenu: true, noAds: true, summary: 'How we got here.' })]);
    expect(copy('our-story')).toMatchObject({ body: '<p>How we got here.</p>', recipe: null });
    expect(storefront().blogLatest).toEqual([]);
    expect(storefront().blogPages).toEqual([{ slug: 'our-story', title: 'Our story', inMenu: true }]);
  });

  it('starts a new page with no ads and out of the menu unless asked, and saves Show in menu', async () => {
    const { list, save, storefront } = await pages();
    list();
    const page = save({ kind: 'page', title: 'Visit the farm', body: '<p>Come by.</p>', status: 'published' }).pages!.find((p) => p.slug === 'visit-the-farm')!;
    expect(page).toMatchObject({ kind: 'page', noAds: true, showInMenu: false });
    expect(storefront().blogPages).toEqual([{ slug: 'visit-the-farm', title: 'Visit the farm', inMenu: false }]);
    save({ postId: page.postId, title: 'Visit the farm', body: '<p>Come by.</p>', status: 'published', showInMenu: true });
    expect(storefront().blogPages).toEqual([{ slug: 'visit-the-farm', title: 'Visit the farm', inMenu: true }]);
  });

  it('never turns a post into a page, and keeps Show in menu off for posts', async () => {
    const { save } = await pages();
    const [post] = save({ title: 'Pie', body: '<p>.</p>', showInMenu: true }).posts;
    const data = save({ postId: post!.postId, kind: 'page', title: 'Pie', body: '<p>.</p>' });
    expect(data.posts).toEqual([expect.objectContaining({ kind: 'post', showInMenu: false })]);
  });

  it('never lets a page and a post share a web address, or take one the blog uses itself', async () => {
    const { list, save, call, ourStory } = await pages();
    list();
    const message = (post: Record<string, unknown>) => errorOf(call('blog.savePost', { post }))?.message;
    expect(message({ title: 'Story', slug: 'our-story' })).toBe('Another post or page already uses this web address. Try a different one.');
    for (const slug of ['about', 'privacy', 'category']) {
      expect(message({ kind: 'page', title: 'About', slug })).toBe('The blog uses this web address itself. Try a different one.');
    }
    expect(save({ title: 'About' }).posts[0]!.slug).toBe('about-2');
    expect(message({ postId: ourStory().postId, title: 'Our story', slug: 'story' })).toBe('Our story’s web address can’t change.');
  });

  it('refuses to publish a page with no writing, in its own words', async () => {
    const { list, call, ourStory } = await pages();
    list();
    expect(errorOf(call('blog.savePost', { post: { postId: ourStory().postId, title: 'Our story', status: 'published' } }))?.message).toBe('Add some writing before you publish this page.');
  });

  it('never makes a page the featured story', async () => {
    const { list, save, call, ourStory } = await pages();
    list();
    save({ postId: ourStory().postId, title: 'Our story', body: '<p>.</p>', status: 'published' });
    const home = { eyebrow: '', heading: 'From the farm', text: '', imageFileId: '', icons: [], buttons: [], featured: { postId: ourStory().postId, eyebrow: '', heading: '', text: '' } };
    expect(errorOf(call('blog.saveHome', home))?.message).toBe('That post is no longer there. Pick another one.');
  });
});
