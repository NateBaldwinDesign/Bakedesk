import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop, type FakeReply } from '../../tests/fakeShop';
import { NO_BLOG_HOME, OUR_STORY_SLUG, type BlogBulkData, type BlogCategoryRecord, type BlogListData, type PostRecord } from '../logic/blogContracts';
import { saveSessionToken } from '../admin/auth/session';
import { PagesScreen } from './PagesScreen';
import { PageEditorScreen, PostEditorScreen } from './PostEditorScreen';
import { PostsScreen } from './PostsScreen';

vi.mock('./PostBodyEditor', () => ({ default: () => <textarea aria-label="Writing" /> }));

const SHOP = `AKfycb${'b'.repeat(60)}`;
const post = (postId: string, title: string, changes: Partial<PostRecord> = {}): PostRecord => ({
  postId, slug: postId, title, excerpt: '', blogCategoryId: 'c1', status: 'draft', body: '<p>Words.</p>', coverFileId: '', coverAlt: '', disclosure: false,
  publishedAt: '', updatedAt: '2026-12-01T10:00:00.000Z', coverUrl: '', publishAt: '', recipeGoodId: '', noAds: false, kind: 'post', showInMenu: false, authorId: '', ...changes,
});
const category: BlogCategoryRecord = {
  blogCategoryId: 'c1', name: 'Recipes', slug: 'recipes', description: '', sort: 1, updatedAt: '2026-12-01T10:00:00.000Z',
  coverFileId: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '',
};
const PIE = post('p1', 'Pie crust');
const BREAD = post('p2', 'Sourdough notes', { blogCategoryId: '' });
const CAKE = post('p3', 'Birthday cake');
const list = (posts: PostRecord[] = [PIE, BREAD, CAKE], pages: PostRecord[] | null = null, timezone = 'America/New_York'): BlogListData => ({
  posts, categories: [category], author: { text: '', imageFileId: '', imageUrl: '' }, home: NO_BLOG_HOME, timezone, recipeLinks: false, ads: null, pages, authors: null,
});
const done = (data: BlogListData, changed: string[], skipped: BlogBulkData['skipped'] = []) => ok({ ...data, changed, skipped });

const renderAt = (path: string, options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin" element={<PostsScreen />} />
          <Route path="/admin/post" element={<PostEditorScreen />} />
          <Route path="/admin/pages" element={<PagesScreen />} />
          <Route path="/admin/page" element={<PageEditorScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

/** Opens Posts, ticks the posts named, and returns the requests each action sent. */
async function selecting(replies: Record<string, FakeReply | (() => FakeReply)>, titles: string[], options: Parameters<typeof renderWithProviders>[1] = {}) {
  const shop = stubShop({ 'blog.list': ok(list()), ...replies });
  renderAt('/admin', options);
  await userEvent.click(await screen.findByRole('button', { name: 'Select' }));
  for (const title of titles) await userEvent.click(screen.getByRole('checkbox', { name: `Select ${title}` }));
  return (action: string) => sentRequests(shop).filter((request) => request.action === action).map((request) => request.payload);
}
const bar = () => screen.getByRole('region', { name: 'Selected posts' });
async function choose(item: string) {
  await userEvent.click(within(bar()).getByRole('button', { name: 'Actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
}

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Selecting several posts (BLOG-BULK-01)', () => {
  it.each(['light', 'dark'] as const)('turns the cards into checkboxes, with a bar like Goods, in %s mode', async (colorScheme) => {
    await selecting({}, ['Pie crust'], { colorScheme, accent: '#2255aa' });
    expect(bar()).toHaveTextContent('1 selected');
    expect(screen.queryByRole('link', { name: 'Pie crust' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();
    await userEvent.click(within(bar()).getByRole('button', { name: 'Clear' }));
    expect(bar()).toHaveTextContent('0 selected');
    expect(within(bar()).getByRole('button', { name: 'Actions' })).toBeDisabled();
    await userEvent.click(within(bar()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Selected posts' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pie crust' })).toBeInTheDocument();
  });

  it('selects all shown in the chosen category, and keeps them when the category changes', async () => {
    await selecting({}, []);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'Recipes');
    await userEvent.click(within(bar()).getByRole('button', { name: 'Select all shown' }));
    expect(bar()).toHaveTextContent('2 selected');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'All categories');
    expect(screen.getByRole('checkbox', { name: 'Select Pie crust' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select Sourdough notes' })).not.toBeChecked();
  });

  it('publishes them after asking, then stops selecting', async () => {
    const published = list([{ ...PIE, status: 'published' }, { ...BREAD, status: 'published' }, CAKE]);
    const sent = await selecting({ 'blog.bulkUpdatePosts': done(published, ['p1', 'p2']) }, ['Pie crust', 'Sourdough notes']);
    await choose('Publish');
    const dialog = await screen.findByRole('dialog', { name: 'Publish 2 posts?' });
    expect(sent('blog.bulkUpdatePosts')).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish 2 posts' }));
    expect(await screen.findByText(/2 posts published/)).toBeInTheDocument();
    expect(sent('blog.bulkUpdatePosts')).toEqual([{ postIds: ['p1', 'p2'], change: { to: 'published' } }]);
    expect(await screen.findByRole('link', { name: 'Pie crust' })).toHaveTextContent('Published');
    expect(screen.queryByRole('region', { name: 'Selected posts' })).not.toBeInTheDocument();
  });

  it('sets them as drafts, and says which couldn’t be changed and why', async () => {
    const reply = done(list(), ['p1'], [{ postId: 'p2', title: 'Sourdough notes', reason: 'It’s already a draft.' }]);
    const sent = await selecting({ 'blog.bulkUpdatePosts': reply }, ['Pie crust', 'Sourdough notes']);
    await choose('Set as draft');
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Set 2 posts as drafts?' })).getByRole('button', { name: 'Set as drafts' }));
    const alert = await screen.findByRole('alert', { name: 'Changed 1. 1 couldn’t be changed' });
    expect(alert).toHaveTextContent('Sourdough notes: It’s already a draft.');
    expect(sent('blog.bulkUpdatePosts')).toEqual([{ postIds: ['p1', 'p2'], change: { to: 'draft' } }]);
    await userEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    expect(alert).not.toBeInTheDocument();
  });

  it('schedules them all for one day and time, but never in the past', async () => {
    const sent = await selecting({ 'blog.bulkUpdatePosts': done(list(), ['p1', 'p3']) }, ['Pie crust', 'Birthday cake']);
    await choose('Schedule');
    const dialog = await screen.findByRole('dialog', { name: 'Schedule 2 posts?' });
    const day = within(dialog).getByLabelText('Day');
    fireEvent.change(day, { target: { value: '2020-01-01' } });
    fireEvent.change(within(dialog).getByLabelText('Time'), { target: { value: '09:30' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Schedule 2 posts' }));
    expect(sent('blog.bulkUpdatePosts')).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Schedule 2 posts?' })).toBeInTheDocument();
    fireEvent.change(day, { target: { value: '2099-01-05' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Schedule 2 posts' }));
    expect(await screen.findByText(/2 posts scheduled/)).toBeInTheDocument();
    expect(sent('blog.bulkUpdatePosts')).toEqual([{ postIds: ['p1', 'p3'], change: { to: 'scheduled', publishAt: { date: '2099-01-05', time: '09:30' } } }]);
  });

  it('leaves out Schedule when the shop script is too old for it', async () => {
    await selecting({ 'blog.list': ok(list(undefined, null, '')) }, ['Pie crust']);
    await userEvent.click(within(bar()).getByRole('button', { name: 'Actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Schedule' })).not.toBeInTheDocument();
  });

  it('names every post before deleting them, and Cancel deletes nothing', async () => {
    const sent = await selecting({ 'blog.deletePosts': done(list([CAKE]), ['p1', 'p2']) }, ['Pie crust', 'Sourdough notes']);
    await choose('Delete');
    const dialog = await screen.findByRole('dialog', { name: 'Delete 2 posts?' });
    expect(dialog).toHaveTextContent('These posts will be deleted');
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Pie crust', 'Sourdough notes']);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent('blog.deletePosts')).toEqual([]);
    expect(bar()).toHaveTextContent('2 selected');
    await choose('Delete');
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete posts' }));
    expect(await screen.findByText(/2 posts deleted/)).toBeInTheDocument();
    expect(sent('blog.deletePosts')).toEqual([{ postIds: ['p1', 'p2'] }]);
    expect(await screen.findByRole('link', { name: 'Birthday cake' })).toBeInTheDocument();
    // The closing dialog names it for a moment.
    await waitFor(() => expect(screen.queryByText('Pie crust')).not.toBeInTheDocument());
  });

  it('keeps the selection and says why when it fails', async () => {
    await selecting({ 'blog.deletePosts': fail('INTERNAL', 'Boom') }, ['Pie crust']);
    await choose('Delete');
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete 1 post?' })).getByRole('button', { name: 'Delete post' }));
    expect(await within(bar()).findByRole('alert')).not.toBeEmptyDOMElement();
    expect(bar()).toHaveTextContent('1 selected');
  });

  it('waits for a connection when offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    await selecting({}, ['Pie crust']);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent(window, new Event('offline'));
    expect(await within(bar()).findByText(/You’re offline/)).toBeInTheDocument();
    expect(within(bar()).getByRole('button', { name: 'Actions' })).toBeDisabled();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    fireEvent(window, new Event('online'));
  });
});

describe('Deleting from the editor (BLOG-BULK-01)', () => {
  const recipePage = post('g1', 'Our kitchen', { kind: 'page' });

  it.each(['light', 'dark'] as const)('deletes the post after asking and goes back to Posts, in %s mode', async (colorScheme) => {
    let left = list();
    const shop = stubShop({
      'blog.list': () => ok(left),
      'blog.deletePosts': () => {
        left = list([BREAD, CAKE]);
        return done(left, ['p1']);
      },
    });
    renderAt('/admin/post?id=p1', { colorScheme, accent: '#2255aa' });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete 1 post?' });
    expect(within(dialog).getByRole('listitem')).toHaveTextContent('Pie crust');
    expect(sentRequests(shop).some((request) => request.action === 'blog.deletePosts')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete post' }));
    expect(await screen.findByRole('heading', { name: 'Posts' })).toBeInTheDocument();
    expect(screen.getByText(/Post deleted/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pie crust' })).not.toBeInTheDocument();
  });

  it('deletes a page and goes back to Pages', async () => {
    stubShop({ 'blog.list': ok(list([], [recipePage])), 'blog.deletePosts': done(list([], []), ['g1']) });
    renderAt('/admin/page?id=g1');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete page' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete 1 page?' })).getByRole('button', { name: 'Delete page' }));
    expect(await screen.findByRole('heading', { name: 'Pages' })).toBeInTheDocument();
    expect(screen.getByText(/Page deleted/)).toBeInTheDocument();
  });

  it('stays on the post and says why when it can’t be deleted', async () => {
    stubShop({ 'blog.list': ok(list()), 'blog.deletePosts': fail('INTERNAL', 'Boom') });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete post' }));
    expect(await screen.findByText('Couldn’t delete the post')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Pie crust');
  });

  it('isn’t offered for a new post or for Our story, which is always there', async () => {
    stubShop({ 'blog.list': ok(list([], [post('g2', 'Our story', { kind: 'page', slug: OUR_STORY_SLUG })])) });
    const view = renderAt('/admin/post');
    expect(await screen.findByRole('textbox', { name: 'Title' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument();
    view.unmount();
    renderAt('/admin/page?id=g2');
    expect(await screen.findByRole('textbox', { name: 'Title' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete page' })).not.toBeInTheDocument();
  });
});
