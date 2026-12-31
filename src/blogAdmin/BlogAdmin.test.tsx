import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop, type FakeReply } from '../../tests/fakeShop';
import { NO_BLOG_HOME, type BlogAuthorProfile, type BlogCategoryRecord, type BlogListData, type PostRecord } from '../logic/blogContracts';
import type { BlogAds } from '../logic/blogAds';
import { DEFAULT_HERO_ICONS } from '../logic/heroIcons';
import type { StorefrontData } from '../logic/storefrontContracts';
import { DEFAULT_SHOP_THEME } from '../theme/generated/defaultTheme';
import { saveSessionToken } from '../admin/auth/session';
import { AdsScreen } from './AdsScreen';
import { AuthorScreen } from './AuthorScreen';
import { SavingNow } from './BlogSaveStatus';
import { CategoriesScreen } from './CategoriesScreen';
import { HomeScreen } from './HomeScreen';
import { PagesScreen } from './PagesScreen';
import { PageEditorScreen, PostEditorScreen } from './PostEditorScreen';
import { PostsScreen } from './PostsScreen';
import { SettingsScreen } from './SettingsScreen';

// The real writing editor is tested on its own below; here a plain box stands in so the form is quick to fill.
vi.mock('./PostBodyEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (html: string) => void }) => (
    <textarea aria-label="Writing" value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
vi.mock('../components/photo', async (original) => ({
  ...(await original<typeof import('../components/photo')>()),
  shrinkPhoto: vi.fn(async () => JPEG),
}));

const SHOP = `AKfycb${'b'.repeat(60)}`;

const post = (changes: Partial<PostRecord> = {}): PostRecord => ({
  postId: 'p1', slug: 'pie-crust', title: 'Flaky pie crust', excerpt: 'Cold butter.', blogCategoryId: 'c1', status: 'draft',
  body: '<p>Keep it cold.</p>', coverFileId: '', coverAlt: '', disclosure: false, publishedAt: '', updatedAt: '2026-12-01T10:00:00.000Z', coverUrl: '', publishAt: '', recipeGoodId: '', noAds: false, kind: 'post', showInMenu: false, authorId: '', ...changes,
});
const category: BlogCategoryRecord = {
  blogCategoryId: 'c1', name: 'Recipes', slug: 'recipes', description: '', sort: 1, updatedAt: '2026-12-01T10:00:00.000Z',
  coverFileId: '', coverUrl: '', icons: [], headingStyle: 'page', invitation: '',
};
// No time zone, like a shop script older than 0.121.0; scheduling tests add one (BLOG-22).
// recipeLinks is false like a shop script older than 0.124.0; the recipe card tests switch it on (RECIPE-LINK-01).
// pages is null like a shop script older than 0.126.0; the pages tests send some (PAGES-01).
// authors is null like a shop script older than 0.132.0; the authors tests send some (BLOG-AUTHORS-01).
const blog = (posts: PostRecord[] = [post()], categories = [category], timezone = '', recipeLinks = false, ads: BlogAds | null = null, pages: PostRecord[] | null = null, authors: BlogAuthorProfile[] | null = null): BlogListData => ({
  posts, categories, author: { text: '', imageFileId: '', imageUrl: '' }, home: NO_BLOG_HOME, timezone, recipeLinks, ads, pages, authors,
});

const renderAt = (path: string, options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin" element={<PostsScreen />} />
          <Route path="/admin/post" element={<PostEditorScreen />} />
          <Route path="/admin/pages" element={<PagesScreen />} />
          <Route path="/admin/page" element={<PageEditorScreen />} />
          <Route path="/admin/categories" element={<CategoriesScreen />} />
          <Route path="/admin/settings" element={<SettingsScreen />} />
          <Route path="/admin/settings/author" element={<AuthorScreen />} />
          <Route path="/admin/settings/home" element={<HomeScreen />} />
          <Route path="/admin/settings/ads" element={<AdsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Blog admin (BLOG-05)', () => {
  it.each(['light', 'dark'] as const)('lists posts with their state and category in %s mode', async (colorScheme) => {
    stubShop({ 'blog.list': ok(blog([post({ title: `A ${'very '.repeat(40)}long title`, status: 'published', publishedAt: '2026-12-02T10:00:00.000Z' }), post({ postId: 'p2', title: 'Sourdough notes', blogCategoryId: '' })])) });
    renderAt('/admin', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('link', { name: /very long title/ })).toHaveTextContent('Published');
    expect(screen.getByRole('link', { name: /very long title/ })).toHaveTextContent('Recipes');
    expect(screen.getByRole('link', { name: 'Sourdough notes' })).toHaveTextContent('Draft');
    expect(screen.getByRole('link', { name: 'New post' })).toHaveAttribute('href', '/admin/post');
  });

  it('shows each post’s cover, or a stand-in when it has none (BLOG-18)', async () => {
    stubShop({ 'blog.list': ok(blog([post({ coverUrl: 'https://lh3.googleusercontent.com/d/abc=w1000', coverAlt: 'A pie' }), post({ postId: 'p2', title: 'Sourdough notes' })])) });
    renderAt('/admin');
    const withCover = await screen.findByRole('link', { name: 'Flaky pie crust' });
    expect(within(withCover).getByRole('img', { name: 'A pie' })).toHaveAttribute('src', 'https://lh3.googleusercontent.com/d/abc=w200');
    const without = screen.getByRole('link', { name: 'Sourdough notes' });
    expect(within(without).queryByRole('img')).not.toBeInTheDocument();
    expect(without.querySelector('[data-stand-in="post"]')).not.toBeNull();
  });

  it('filters posts by category, including posts with no category (BLOG-18)', async () => {
    const tips: BlogCategoryRecord = { ...category, blogCategoryId: 'c2', name: 'Tips', slug: 'tips', sort: 2 };
    stubShop({ 'blog.list': ok(blog([post(), post({ postId: 'p2', title: 'Sourdough notes', blogCategoryId: '' })], [category, tips])) });
    renderAt('/admin');
    const filter = await screen.findByRole('combobox', { name: 'Category' });
    expect(within(filter).getAllByRole('option').map((option) => option.textContent)).toEqual(['All categories', 'Recipes', 'Tips', 'No category']);
    await userEvent.selectOptions(filter, 'Recipes');
    expect(screen.getByRole('link', { name: 'Flaky pie crust' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sourdough notes' })).not.toBeInTheDocument();
    await userEvent.selectOptions(filter, 'No category');
    expect(screen.getByRole('link', { name: 'Sourdough notes' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Flaky pie crust' })).not.toBeInTheDocument();
    await userEvent.selectOptions(filter, 'Tips');
    expect(screen.getByText('No posts in this category yet.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all posts' }));
    expect(filter).toHaveValue('');
    expect(screen.getByRole('link', { name: 'Sourdough notes' })).toBeInTheDocument();
  });

  it('says what to do when there are no posts, and when the list can’t load', async () => {
    stubShop({ 'blog.list': ok(blog([])) });
    const view = renderAt('/admin');
    expect(await screen.findByText(/No posts yet/)).toBeInTheDocument();
    view.unmount();
    stubShop({ 'blog.list': fail('INTERNAL', 'Boom') });
    renderAt('/admin');
    expect(await screen.findByText('Couldn’t load your posts', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('writes and publishes a new post', async () => {
    const shop = stubShop({ 'blog.list': ok(blog([])), 'blog.savePost': ok({ ...blog([post({ postId: 'p9', status: 'published' })]), siteUpdate: 'started' }) });
    renderAt('/admin/post');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title' }), 'Flaky pie crust');
    await userEvent.type(screen.getByRole('textbox', { name: 'Writing' }), 'Keep it cold.');
    const address = screen.getByRole('textbox', { name: 'Web address' });
    expect(address).toHaveValue('flaky-pie-crust');
    await userEvent.clear(address);
    await userEvent.type(address, 'pie-crust');
    expect(screen.getByText(/doesn’t match the title/)).toBeInTheDocument();
    // Once changed by hand, it stays put when the title changes.
    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), '!');
    expect(address).toHaveValue('pie-crust');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show the affiliate disclosure' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload).toEqual({
        post: { title: 'Flaky pie crust!', slug: 'pie-crust', excerpt: '', blogCategoryId: '', status: 'published', body: 'Keep it cold.', coverAlt: '', disclosure: true, coverFileId: '' },
      }),
    );
    expect(await screen.findByText('Post published. The blog updates in about 3 minutes.')).toBeInTheDocument();
  });

  it('asks for a title, and shows the script’s reason when a save is refused', async () => {
    const shop = stubShop({ 'blog.list': ok(blog()), 'blog.savePost': fail('CONFLICT', 'Another post already uses that web address.') });
    renderAt('/admin/post?id=p1');
    const title = await screen.findByRole('textbox', { name: 'Title' });
    await userEvent.clear(title);
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Add a title.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'blog.savePost')).toBe(false);
    await userEvent.type(title, 'Pie');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Another post already uses that web address.')).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload).toMatchObject({ post: { postId: 'p1', title: 'Pie' } });
  });

  it('adds a cover photo to a new post and saves it with the draft (BLOG-07)', async () => {
    const shop = stubShop({
      'blog.list': ok(blog([])),
      'blog.uploadPhoto': ok({ fileId: 'f1', url: 'https://lh3.googleusercontent.com/d/f1' }),
      'blog.savePost': ok(blog([post({ coverFileId: 'f1', coverUrl: 'https://lh3.googleusercontent.com/d/f1' })])),
    });
    renderAt('/admin/post');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title' }), 'Pie');
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['jpeg'], 'pie.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Cover photo description' }), 'A pie');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload).toMatchObject({
        post: { title: 'Pie', status: 'draft', coverFileId: 'f1', coverAlt: 'A pie' },
      }),
    );
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
  });

  it('shows View post at the top of a published post, with Switch to draft and Update', async () => {
    stubShop({ 'blog.list': ok(blog([post({ status: 'published' })])) });
    renderAt('/admin/post?id=p1');
    expect(await screen.findByRole('link', { name: 'View post' })).toHaveAttribute('href', '/blog/pie-crust/');
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Switch to draft' })).toBeEnabled();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('says so when an older shop script didn’t keep the cover', async () => {
    stubShop({
      'blog.list': ok(blog()),
      'blog.uploadPhoto': ok({ fileId: 'f1', url: 'https://lh3.googleusercontent.com/d/f1' }),
      'blog.savePost': ok(blog()),
    });
    renderAt('/admin/post?id=p1');
    await screen.findByRole('textbox', { name: 'Title' });
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['jpeg'], 'pie.jpg', { type: 'image/jpeg' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('The cover photo wasn’t saved')).toBeInTheDocument();
  });

  it('adds a category', async () => {
    const shop = stubShop({ 'blog.list': ok(blog([], [])), 'blog.saveCategory': ok(blog([], [{ ...category, name: 'Homesteading' }])) });
    renderAt('/admin/categories');
    expect(await screen.findByText(/No categories yet/)).toBeInTheDocument();
    // Same header as Posts: the button shares the title's row (CAT-HEADER-01).
    expect(screen.getByRole('heading', { name: 'Categories', level: 1 }).parentElement).toContainElement(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'Homesteading');
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'New category' })).getByRole('button', { name: 'Add category' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveCategory')?.payload).toEqual({ category: { name: 'Homesteading', invitation: '', description: '', coverFileId: '', icons: [], headingStyle: 'page' } }),
    );
    expect(await screen.findByRole('button', { name: 'Change Homesteading' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('saves a category’s icons and heading background, keeping its cover photo (BLOG-17, %s mode)', async (colorScheme) => {
    const saved = { ...category, coverFileId: 'f9', coverUrl: 'https://lh3.googleusercontent.com/d/f9' };
    const shop = stubShop({ 'blog.list': ok(blog([], [saved])), 'blog.saveCategory': ok(blog([], [saved])) });
    renderAt('/admin/categories', { colorScheme, accent: '#2A6FA4' });
    await userEvent.click(await screen.findByRole('button', { name: 'Change Recipes' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change category' });
    expect(within(sheet).getByRole('radio', { name: /Page background/ })).toBeChecked();
    expect(within(sheet).queryByText('Category icons')).toBeNull();
    await userEvent.click(within(sheet).getByRole('switch', { name: /^Show icons/ }));
    expect(await within(sheet).findByText('Category icons')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('radio', { name: /Dark accent/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save category' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveCategory')?.payload).toEqual({
        category: { blogCategoryId: 'c1', name: 'Recipes', invitation: '', description: '', coverFileId: 'f9', icons: [...DEFAULT_HERO_ICONS], headingStyle: 'darkAccent' },
      }),
    );
  });

  it.each(['light', 'dark'] as const)('saves a category’s invitation and counts its characters (BLOG-28, %s mode)', async (colorScheme) => {
    const saved = { ...category, invitation: 'Bake along.' };
    const shop = stubShop({ 'blog.list': ok(blog([], [saved])), 'blog.saveCategory': ok(blog([], [saved])) });
    renderAt('/admin/categories', { colorScheme });
    await userEvent.click(await screen.findByRole('button', { name: 'Change Recipes' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change category' });
    const invitation = within(sheet).getByRole('textbox', { name: 'Invitation' });
    expect(invitation).toHaveValue('Bake along.');
    expect(invitation).toHaveAttribute('maxlength', '140');
    expect(within(sheet).getByText('11 of 140 characters')).toBeInTheDocument();
    await userEvent.type(invitation, ' Pull up a chair.');
    expect(within(sheet).getByText('28 of 140 characters')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save category' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveCategory')?.payload).toMatchObject({
        category: { blogCategoryId: 'c1', invitation: 'Bake along. Pull up a chair.' },
      }),
    );
  });

  it.each(['light', 'dark'] as const)('saves the About the author words and photo, and rebuilds the blog (BLOG-14, %s mode)', async (colorScheme) => {
    const url = 'https://lh3.googleusercontent.com/d/f1';
    const shop = stubShop({
      'blog.list': ok(blog()),
      'blog.uploadPhoto': ok({ fileId: 'f1', url }),
      'blog.saveAuthor': ok({ ...blog(), author: { text: 'We bake.', imageFileId: 'f1', imageUrl: url }, siteUpdate: 'started' }),
    });
    renderAt('/admin/settings/author', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'About the author' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to Settings' })[0]).toHaveAttribute('href', '/admin/settings');
    expect(screen.getByText(/Leave it blank to use your shop’s Our story/)).toBeInTheDocument();
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['jpeg'], 'me.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'About the author' }), 'We bake.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'blog.saveAuthor')?.payload).toEqual({ text: 'We bake.', imageFileId: 'f1' }));
    expect(await screen.findByText(/^About the author saved\./)).toBeInTheDocument();
  });

  it('shows the script’s reason when About the author can’t be saved', async () => {
    stubShop({ 'blog.list': ok(blog()), 'blog.saveAuthor': fail('BAD_REQUEST', 'Keep it under 1500 characters.') });
    renderAt('/admin/settings/author');
    await userEvent.type(await screen.findByRole('textbox', { name: 'About the author' }), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Keep it under 1500 characters.')).toBeInTheDocument();
  });

  it('updates the blog by hand once a post is published, and says when it can’t (BLOG-06)', async () => {
    stubShop({ 'blog.list': ok(blog()) });
    const view = renderAt('/admin');
    await screen.findByRole('link', { name: 'Flaky pie crust' });
    expect(screen.queryByRole('button', { name: 'Update the blog' })).not.toBeInTheDocument();
    view.unmount();

    const shop = stubShop({ 'blog.list': ok(blog([post({ status: 'published' })])), 'blog.updateSite': ok({ siteUpdate: 'started' }) });
    const started = renderAt('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'Update the blog' }));
    expect(await screen.findByText('The blog updates in about 3 minutes.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'blog.updateSite')).toBe(true);
    started.unmount();

    stubShop({ 'blog.list': ok(blog([post({ status: 'published' })])), 'blog.updateSite': ok({ siteUpdate: 'off' }) });
    renderAt('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'Update the blog' }));
    expect(await screen.findByText(/Add your GitHub key/)).toHaveAttribute('role', 'alert');
  });
});

describe('Scheduled posts (BLOG-22)', () => {
  const DENVER = 'America/Denver';
  const scheduled = (changes: Partial<PostRecord> = {}) => post({ publishAt: '2030-06-01T15:30:00.000Z', ...changes });
  const savedPayload = (shop: ReturnType<typeof stubShop>) => sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload as { post: Record<string, unknown> } | undefined;

  it.each(['light', 'dark'] as const)('lists a scheduled post with when it publishes, in words, in %s mode', async (colorScheme) => {
    stubShop({ 'blog.list': ok(blog([scheduled(), post({ postId: 'p2', title: 'Sourdough notes' })], [category], DENVER)) });
    renderAt('/admin', { colorScheme, accent: '#2255aa' });
    const card = await screen.findByRole('link', { name: 'Flaky pie crust' });
    expect(card).toHaveTextContent('Scheduled');
    expect(card).toHaveTextContent('Recipes · Scheduled for Sat, Jun 1, 9:30 AM');
    expect(screen.getByRole('link', { name: 'Sourdough notes' })).toHaveTextContent('Draft');
  });

  it('schedules a draft for a day and time in the shop’s time zone', async () => {
    const shop = stubShop({ 'blog.list': ok(blog([post()], [category], DENVER)), 'blog.savePost': ok(blog([scheduled()], [category], DENVER)) });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Publish later' }));
    expect(screen.getByRole('button', { name: 'Publish now' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2030-06-01' } });
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '09:30' } });
    await userEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(savedPayload(shop)?.post).toMatchObject({ postId: 'p1', status: 'draft', publishAt: { date: '2030-06-01', time: '09:30' } }));
    expect(await screen.findByText('Post scheduled for Sat, Jun 1, 9:30 AM')).toBeInTheDocument();
  });

  it('won’t schedule a time that has passed', async () => {
    const shop = stubShop({ 'blog.list': ok(blog([post()], [category], DENVER)) });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Publish later' }));
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2020-01-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(await screen.findByText('Pick a time in the future.')).toBeInTheDocument();
    expect(savedPayload(shop)).toBeUndefined();
  });

  it('publishes a scheduled post now, or cancels its schedule', async () => {
    const shop = stubShop({ 'blog.list': ok(blog([scheduled()], [category], DENVER)), 'blog.savePost': ok(blog([post({ status: 'published' })], [category], DENVER)) });
    const view = renderAt('/admin/post?id=p1');
    expect(await screen.findByText('Scheduled for Sat, Jun 1, 9:30 AM. Only you can see it until then.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Publish later' })).toBeChecked();
    expect(screen.getByLabelText('Day')).toHaveValue('2030-06-01');
    expect(screen.getByLabelText('Time')).toHaveValue('09:30');
    await userEvent.click(screen.getByRole('button', { name: 'Publish now' }));
    await waitFor(() => expect(savedPayload(shop)?.post).toMatchObject({ status: 'published' }));
    expect(savedPayload(shop)?.post).not.toHaveProperty('publishAt');
    expect(await screen.findByText('Post published')).toBeInTheDocument();
    view.unmount();

    const cancel = stubShop({ 'blog.list': ok(blog([scheduled()], [category], DENVER)), 'blog.savePost': ok(blog([post()], [category], DENVER)) });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Publish later' }));
    expect(screen.queryByLabelText('Day')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(savedPayload(cancel)?.post).toMatchObject({ status: 'draft', publishAt: null }));
    expect(await screen.findByText('Schedule cancelled. Saved as a draft')).toBeInTheDocument();
  });

  it('hides Publish later for a published post, and for a shop script older than 0.121.0', async () => {
    stubShop({ 'blog.list': ok(blog([post({ status: 'published' })], [category], DENVER)) });
    const view = renderAt('/admin/post?id=p1');
    await screen.findByRole('button', { name: 'Update' });
    expect(screen.queryByRole('checkbox', { name: 'Publish later' })).not.toBeInTheDocument();
    view.unmount();
    stubShop({ 'blog.list': ok(blog()) });
    renderAt('/admin/post?id=p1');
    await screen.findByRole('button', { name: 'Publish' });
    expect(screen.queryByRole('checkbox', { name: 'Publish later' })).not.toBeInTheDocument();
  });
});

describe('Recipe cards from goods (RECIPE-LINK-01)', () => {
  const card = {
    name: 'Sourdough', description: 'Our country loaf.', yield: '2 loaves', prepMinutes: 30, cookMinutes: 45,
    ingredients: [{ heading: '', items: ['1,000 g Flour'] }], steps: [{ heading: 'Bake', items: ['Mix.', 'Bake.'] }], notes: ['Keeps 3 days.'],
    imageUrl: 'https://example.com/loaf.jpg',
  };
  const goods = {
    goods: [
      { goodId: 'g1', name: 'Sourdough', card, stepsInDoc: false },
      { goodId: 'g2', name: 'Dinner roll', card: null, stepsInDoc: true },
    ],
  };
  const savedPayload = (shop: ReturnType<typeof stubShop>) => sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload as { post: Record<string, unknown> } | undefined;
  const picker = () => screen.findByRole('combobox', { name: 'Recipe' });

  it.each(['light', 'dark'] as const)('picks a good, shows its card read-only with a link to Goods, and saves the link, in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'blog.list': ok(blog([post()], [category], '', true)),
      'blog.recipeGoods': ok(goods),
      'blog.savePost': ok(blog([post({ recipeGoodId: 'g1' })], [category], '', true)),
    });
    renderAt('/admin/post?id=p1', { colorScheme, accent: '#2255aa' });
    await waitFor(async () => expect(await picker()).toBeEnabled());
    expect(await picker()).toHaveValue('None');
    await userEvent.click(await picker());
    await userEvent.click(await screen.findByRole('option', { name: 'Sourdough', hidden: true }));

    const preview = screen.getByRole('region', { name: 'Recipe card preview' });
    expect(preview).toHaveTextContent('Our country loaf.');
    expect(preview).toHaveTextContent('Makes 2 loaves · Prep 30 min · Bake 45 min');
    expect(preview).toHaveTextContent('1,000 g Flour');
    expect(preview).toHaveTextContent('Keeps 3 days.');
    expect(within(preview).getByRole('img', { name: 'Sourdough photo' })).toHaveAttribute('src', 'https://example.com/loaf.jpg');
    expect(screen.queryByRole('textbox', { name: 'Recipe name' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit in Goods' })).toHaveAttribute('href', expect.stringMatching(/\/admin\/good\?id=g1&tab=recipe$/));

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(savedPayload(shop)?.post.recipeGoodId).toBe('g1'));
  });

  it('says plainly when the picked good’s steps are only in its Doc, and removes the link with None', async () => {
    const shop = stubShop({
      'blog.list': ok(blog([post({ recipeGoodId: 'g2' })], [category], '', true)),
      'blog.recipeGoods': ok(goods),
      'blog.savePost': ok(blog([post()], [category], '', true)),
    });
    renderAt('/admin/post?id=p1');
    expect(await screen.findByText(/steps are only in its recipe Google Doc/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit in Goods' })).toHaveAttribute('href', expect.stringContaining('id=g2'));
    await userEvent.click(await picker());
    await userEvent.click(await screen.findByRole('option', { name: 'None', hidden: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(savedPayload(shop)?.post.recipeGoodId).toBe(''));
  });

  it('says when the linked good is gone, or the shop has no recipes yet', async () => {
    stubShop({ 'blog.list': ok(blog([post({ recipeGoodId: 'gone' })], [category], '', true)), 'blog.recipeGoods': ok({ goods: [] }) });
    renderAt('/admin/post?id=p1');
    expect(await screen.findByText('This recipe isn’t there anymore')).toBeInTheDocument();
    expect(screen.getByText(/None of your goods has a recipe yet/)).toBeInTheDocument();
  });

  it('says when the shop’s recipes can’t load', async () => {
    stubShop({ 'blog.list': ok(blog([post()], [category], '', true)), 'blog.recipeGoods': fail('INTERNAL', 'Boom') });
    renderAt('/admin/post?id=p1');
    expect(await screen.findByText('Couldn’t load your recipes', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('hides the recipe card for a shop script older than 0.124.0', async () => {
    stubShop({ 'blog.list': ok(blog()) });
    renderAt('/admin/post?id=p1');
    await screen.findByRole('button', { name: 'Publish' });
    expect(screen.queryByRole('combobox', { name: 'Recipe' })).not.toBeInTheDocument();
  });
});

describe('Home page settings (BLOG-20)', () => {
  it.each(['light', 'dark'] as const)('saves the words, photo, icons and buttons, and rebuilds the blog (%s mode)', async (colorScheme) => {
    const url = 'https://lh3.googleusercontent.com/d/h1';
    const savedHome = {
      eyebrow: 'Welcome',
      heading: 'Notes from the farm',
      text: 'Bread and hens.',
      imageFileId: 'h1',
      imageUrl: url,
      icons: [...DEFAULT_HERO_ICONS],
      buttons: [
        { label: 'Recipes', destination: 'category' as const, blogCategoryId: 'c1', url: '' },
        { label: 'Our hens', destination: 'web' as const, blogCategoryId: '', url: 'https://example.com/hens' },
      ],
    };
    const shop = stubShop({
      'blog.list': ok(blog()),
      'blog.uploadPhoto': ok({ fileId: 'h1', url }),
      'blog.saveHome': ok({ ...blog(), home: savedHome, siteUpdate: 'started' }),
    });
    renderAt('/admin/settings/home', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to Settings' })[0]).toHaveAttribute('href', '/admin/settings');
    expect(screen.getByRole('textbox', { name: 'Heading' })).toHaveValue('From the farm');
    expect(screen.queryByRole('group', { name: 'Home page icons' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Eyebrow' }), 'Welcome');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Heading' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Heading' }), 'Notes from the farm');
    await userEvent.type(screen.getByRole('textbox', { name: 'Content' }), 'Bread and hens.');
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['jpeg'], 'hero.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /Show icons/ }));
    expect(screen.getByRole('group', { name: 'Home page icons' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Add button' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Button 1 words' }), 'Recipes');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Button 1 goes to' }), 'category:c1');
    await userEvent.click(screen.getByRole('button', { name: 'Add button' }));
    expect(screen.queryByRole('button', { name: 'Add button' })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Button 2 words' }), 'Our hens');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Button 2 goes to' }), 'web');
    await userEvent.type(screen.getByRole('textbox', { name: 'Button 2 web address' }), 'http://example.com/hens');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Use a full web address that starts with https://')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'blog.saveHome')).toBe(false);

    await userEvent.clear(screen.getByRole('textbox', { name: 'Button 2 web address' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Button 2 web address' }), 'https://example.com/hens');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveHome')?.payload).toEqual({
        eyebrow: 'Welcome',
        heading: 'Notes from the farm',
        text: 'Bread and hens.',
        imageFileId: 'h1',
        icons: [...DEFAULT_HERO_ICONS],
        buttons: savedHome.buttons,
        featured: NO_BLOG_HOME.featured,
        background: 'plain',
      }),
    );
    expect(await screen.findByText(/^Home page saved\./)).toBeInTheDocument();
  });

  it('turns on the accent background for the top (HOME-BG-01)', async () => {
    const shop = stubShop({ 'blog.list': ok(blog()), 'blog.saveHome': ok({ ...blog(), home: { ...NO_BLOG_HOME, background: 'accent' } }) });
    renderAt('/admin/settings/home');
    const accent = await screen.findByRole('switch', { name: /Accent background/ });
    expect(accent).not.toBeChecked();
    await userEvent.click(accent);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'blog.saveHome')?.payload).toMatchObject({ background: 'accent' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: /Accent background/ })).toBeChecked());
  });

  it.each(['light', 'dark'] as const)('picks a Featured story from the published posts and words for its section (BLOG-27, %s mode)', async (colorScheme) => {
    const posts = [
      post(),
      post({ postId: 'p2', title: 'Spring hens', status: 'published', publishedAt: '2026-11-01T10:00:00.000Z' }),
      post({ postId: 'p3', title: 'Sourdough start', status: 'published', publishedAt: '2026-12-01T10:00:00.000Z' }),
    ];
    const shop = stubShop({ 'blog.list': ok(blog(posts)), 'blog.saveHome': ok({ ...blog(posts), siteUpdate: 'started' }) });
    renderAt('/admin/settings/home', { colorScheme });
    const picker = await screen.findByRole('combobox', { name: 'Featured post' });
    expect(within(picker).getAllByRole('option').map((option) => option.textContent)).toEqual(['None', 'Sourdough start', 'Spring hens']);
    expect(screen.getByRole('textbox', { name: 'Featured eyebrow' })).toHaveValue('Start here');
    expect(screen.getByRole('textbox', { name: 'Featured heading' })).toHaveValue('A good place to begin');
    await userEvent.selectOptions(picker, 'p3');
    await userEvent.type(screen.getByRole('textbox', { name: 'Featured introduction' }), 'Where we began.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveHome')?.payload).toMatchObject({
        featured: { postId: 'p3', eyebrow: 'Start here', heading: 'A good place to begin', text: 'Where we began.' },
      }),
    );
  });

  it('keeps a featured post that went back to a draft in the list, marked hidden (BLOG-27)', async () => {
    stubShop({ 'blog.list': ok({ ...blog(), home: { ...NO_BLOG_HOME, featured: { ...NO_BLOG_HOME.featured, postId: 'p1' } } }) });
    renderAt('/admin/settings/home');
    expect(await screen.findByRole('combobox', { name: 'Featured post' })).toHaveValue('p1');
    expect(screen.getByRole('option', { name: 'Flaky pie crust (not published, so hidden)' })).toBeInTheDocument();
  });

  it('removes a button and shows the script’s reason when the Home page can’t be saved', async () => {
    const home = { ...NO_BLOG_HOME, buttons: [{ label: 'Shop', destination: 'shop' as const, blogCategoryId: '', url: '' }] };
    const shop = stubShop({ 'blog.list': ok({ ...blog(), home }), 'blog.saveHome': fail('BAD_REQUEST', 'That category is no longer there. Pick another one.') });
    renderAt('/admin/settings/home');
    expect(await screen.findByRole('textbox', { name: 'Button 1 words' })).toHaveValue('Shop');
    expect(screen.getByRole('combobox', { name: 'Button 1 goes to' })).toHaveValue('shop');
    await userEvent.click(screen.getByRole('button', { name: 'Remove button 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('That category is no longer there. Pick another one.')).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'blog.saveHome')?.payload).toMatchObject({ buttons: [] });
  });

  it('shows loading, then a way to try again when the Home page can’t load', async () => {
    stubShop({ 'blog.list': fail('INTERNAL', 'Boom') });
    renderAt('/admin/settings/home');
    expect(screen.getByRole('status', { name: 'Loading Home page' })).toBeInTheDocument();
    expect(await screen.findByText('Couldn’t load Home page', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to Settings' })[0]).toHaveAttribute('href', '/admin/settings');
  });

  it('can’t save while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'blog.list': ok(blog()) });
    renderAt('/admin/settings/home');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Eyebrow' }), 'Hi');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});

describe('Blog ads (BLOG-23)', () => {
  const OFF: BlogAds = { on: false, publisherId: '', slotId: '' };
  const withAds = (ads: BlogAds | null, posts = [post()]) => blog(posts, [category], '', false, ads);

  it.each(['light', 'dark'] as const)('saves the IDs with ads still off, tidying a pasted ID, and rebuilds the blog (%s mode)', async (colorScheme) => {
    const saved: BlogAds = { on: false, publisherId: 'ca-pub-1234567890123456', slotId: '9876543210' };
    const shop = stubShop({ 'blog.list': ok(withAds(OFF)), 'blog.saveAds': ok({ ...withAds(saved), siteUpdate: 'started' }) });
    renderAt('/admin/settings/ads', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'Ads' })).toBeInTheDocument();
    expect(screen.getByText(/Ads stay off until Google approves your site/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /^Show ads on blog posts/ })).not.toBeChecked();
    await userEvent.type(screen.getByRole('textbox', { name: 'Publisher ID' }), ' pub-1234567890123456 ');
    await userEvent.type(screen.getByRole('textbox', { name: 'Ad unit ID' }), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.saveAds')?.payload).toEqual({ on: false, publisherId: ' pub-1234567890123456 ', slotId: '9876543210' }),
    );
    expect(await screen.findByText(/^Ads saved\./)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Publisher ID' })).toHaveValue('ca-pub-1234567890123456');
  });

  it('won’t save a mistyped ID, or ads switched on without IDs', async () => {
    const shop = stubShop({ 'blog.list': ok(withAds(OFF)) });
    renderAt('/admin/settings/ads');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Publisher ID' }), 'ca-pub-123');
    await userEvent.type(screen.getByRole('textbox', { name: 'Ad unit ID' }), '12ab');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/looks like ca-pub- and 16 numbers/)).toBeInTheDocument();
    expect(screen.getByText(/^Use only numbers\./)).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Publisher ID' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Ad unit ID' }));
    await userEvent.click(screen.getByRole('switch', { name: /^Show ads on blog posts/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Add your publisher ID before turning ads on.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'blog.saveAds')).toBe(false);
  });

  it('asks for a newer shop script when the script has no ads settings, and hides No ads', async () => {
    stubShop({ 'blog.list': ok(withAds(null)) });
    const view = renderAt('/admin/settings/ads');
    expect(await screen.findByText(/Update your shop script to the newest version to set up ads/)).toBeInTheDocument();
    view.unmount();
    renderAt('/admin/post?id=p1');
    await screen.findByRole('checkbox', { name: 'Show the affiliate disclosure' });
    expect(screen.queryByRole('checkbox', { name: 'No ads on this post' })).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('keeps ads off one post with No ads (%s mode)', async (colorScheme) => {
    const shop = stubShop({ 'blog.list': ok(withAds(OFF)), 'blog.savePost': ok(withAds(OFF, [post({ noAds: true })])) });
    renderAt('/admin/post?id=p1', { colorScheme, accent: '#2255aa' });
    const noAds = await screen.findByRole('checkbox', { name: 'No ads on this post' });
    expect(noAds).not.toBeChecked();
    await userEvent.click(noAds);
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect((sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload as { post: { noAds?: boolean } }).post.noAds).toBe(true),
    );
  });
});

describe('Pages (PAGES-01)', () => {
  const OFF: BlogAds = { on: false, publisherId: '', slotId: '' };
  const story = post({ postId: 'g1', kind: 'page', slug: 'our-story', title: 'Our story', blogCategoryId: '', noAds: true, showInMenu: true });
  const withPages = (pages: PostRecord[] | null) => blog([post()], [category], 'America/Chicago', true, OFF, pages);

  it.each(['light', 'dark'] as const)('lists Our story as a draft, with New page at the far right of the header (%s mode)', async (colorScheme) => {
    stubShop({ 'blog.list': ok(withPages([story])) });
    renderAt('/admin/pages', { colorScheme, accent: '#2255aa' });
    const card = await screen.findByRole('link', { name: 'Our story' });
    expect(card).toHaveAttribute('href', '/admin/page?id=g1');
    expect(card).toHaveTextContent('Draft');
    expect(card).toHaveTextContent('In the menu');
    const heading = screen.getByRole('heading', { level: 1, name: 'Pages' });
    expect(heading.parentElement).toContainElement(screen.getByRole('link', { name: 'New page' }));
    expect(screen.getByRole('link', { name: 'New page' })).toHaveAttribute('href', '/admin/page');
    expect(screen.queryByRole('link', { name: 'Flaky pie crust' })).not.toBeInTheDocument();
  });

  it('asks for a newer shop script, without New page, when the script has no pages', async () => {
    stubShop({ 'blog.list': ok(withPages(null)) });
    renderAt('/admin/pages');
    expect(await screen.findByText(/Update your shop script to version 0\.126\.0 to add pages/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New page' })).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('writes a new page with the post editor, without a category, recipe, schedule or disclosure (%s mode)', async (colorScheme) => {
    const saved = post({ postId: 'g9', kind: 'page', slug: 'baking-classes', title: 'Baking classes', blogCategoryId: '', status: 'published', noAds: true });
    const shop = stubShop({ 'blog.list': ok(withPages([story])), 'blog.savePost': ok({ ...withPages([saved, story]), siteUpdate: 'started' }) });
    renderAt('/admin/page', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'New page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Pages' })).toHaveAttribute('href', '/admin/pages');
    for (const name of ['Category', 'Show the affiliate disclosure', 'Schedule for later']) expect(screen.queryByRole('checkbox', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.queryByText(/recipe/i)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'No ads on this page' })).toBeChecked();
    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), 'Baking classes');
    await userEvent.type(screen.getByRole('textbox', { name: 'Writing' }), 'Saturdays.');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show in menu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'blog.savePost')?.payload).toEqual({
        post: { title: 'Baking classes', slug: 'baking-classes', excerpt: '', blogCategoryId: '', status: 'published', body: 'Saturdays.', coverAlt: '', disclosure: false, coverFileId: '', kind: 'page', noAds: true, showInMenu: true },
      }),
    );
    expect(await screen.findByText('Page published. The blog updates in about 3 minutes.')).toBeInTheDocument();
  });

  it('keeps Our story’s web address fixed', async () => {
    stubShop({ 'blog.list': ok(withPages([story])) });
    renderAt('/admin/page?id=g1');
    const address = await screen.findByRole('textbox', { name: 'Web address' });
    expect(address).toHaveValue('our-story');
    expect(address).toHaveAttribute('readonly');
    expect(screen.getByText(/always lives at …\/blog\/our-story\//)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Show in menu' })).toBeChecked();
  });
});

describe('This device (BLOG-ADMIN-DEVICE-01)', () => {
  it.each(['light', 'dark'] as const)('makes a pairing code and offers sign out, the version and updates in %s mode', async (colorScheme) => {
    stubShop({ 'auth.pairCreate': ok({ code: 'ABCDEFGH', expiresAt: '2026-11-30T12:05:00.000Z' }) });
    renderAt('/admin/settings', { colorScheme, accent: '#2255aa' });
    expect(screen.getByRole('heading', { name: 'This device' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out of this device' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeInTheDocument();
    expect(screen.getByText(/^App version /)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByText('ABCD-EFGH')).toBeInTheDocument();
  });
});

describe('Saves that keep going (SAVE-APP-01)', () => {
  /** A fake shop that answers each action only when the test says so, to leave a screen mid-save. */
  function slowShop(handlers: Record<string, () => Promise<FakeReply>>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const { action } = JSON.parse(String(init?.body)) as { action: string };
        const reply = await (handlers[action]?.() ?? Promise.resolve(fail('NOT_FOUND', 'Unknown action')));
        return Response.json({ ...reply, version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' });
      }),
    );
  }
  function later() {
    let answer: (reply: FakeReply) => void = () => undefined;
    const promise = new Promise<FakeReply>((resolve) => {
      answer = resolve;
    });
    return { promise, answer };
  }
  const renderWithHeader = (path: string) =>
    renderWithProviders(
      <MemoryRouter initialEntries={[path]}>
        <SavingNow shopId={SHOP} />
        <Routes>
          <Route element={<Outlet context={{ shopId: SHOP }} />}>
            <Route path="/admin" element={<PostsScreen />} />
            <Route path="/admin/post" element={<PostEditorScreen />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

  it('keeps switching a post to draft after leaving, and a list that loaded meanwhile doesn’t undo it', async () => {
    const published = blog([post({ status: 'published', publishedAt: '2026-12-02T10:00:00.000Z' })]);
    const save = later();
    const staleList = later();
    let lists = 0;
    slowShop({
      // The first list opens the post; the second, for the Posts screen, was read before the save landed.
      'blog.list': () => (++lists === 1 ? Promise.resolve(ok(published)) : staleList.promise),
      'blog.savePost': () => save.promise,
    });
    renderWithHeader('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('button', { name: 'Switch to draft' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saving…');
    await userEvent.click(screen.getByRole('link', { name: 'Back to Posts' }));
    await waitFor(() => expect(lists).toBe(2));
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    save.answer(ok(blog([post({ status: 'draft' })])));
    expect(await screen.findByText('Post unpublished')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());
    staleList.answer(ok(published));
    // Give the late list time to land before checking it changed nothing.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByRole('link', { name: 'Flaky pie crust' })).toHaveTextContent('Draft');
  });

  it('says what didn’t save when a save fails after leaving', async () => {
    const save = later();
    slowShop({ 'blog.list': () => Promise.resolve(ok(blog())), 'blog.savePost': () => save.promise });
    renderWithHeader('/admin/post?id=p1');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title' }), ' notes');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await userEvent.click(screen.getByRole('link', { name: 'Back to Posts' }));
    save.answer(fail('CONFLICT', 'Another post already uses that web address.'));
    expect(await screen.findByText('Couldn’t save “Flaky pie crust notes”')).toBeInTheDocument();
    expect(screen.getByText('Another post already uses that web address.')).toBeInTheDocument();
  });
});

describe('Blog authors (BLOG-AUTHORS-01)', () => {
  const anna: BlogAuthorProfile = { authorId: 'a1', name: 'Anna', about: 'Gardens.', imageFileId: '', imageUrl: '', updatedAt: '' };
  const ben: BlogAuthorProfile = { ...anna, authorId: 'a2', name: 'Ben', about: 'Bakes.' };
  const withAuthors = (authors: BlogAuthorProfile[] | null, posts = [post()]) => blog(posts, [category], '', false, null, null, authors);
  const payloadOf = (shop: ReturnType<typeof stubShop>, action: string) => sentRequests(shop).find((request) => request.action === action)?.payload;

  it.each(['light', 'dark'] as const)('adds an author with a name, photo and words (%s mode)', async (colorScheme) => {
    const shop = stubShop({
      'blog.list': ok(withAuthors([])),
      'blog.uploadPhoto': ok({ fileId: 'f1', url: 'https://lh3.googleusercontent.com/d/f1' }),
      'blog.saveAuthorProfile': ok(withAuthors([anna])),
    });
    renderAt('/admin/settings/author', { colorScheme, accent: '#2255aa' });
    expect(await screen.findByText(/No authors yet/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Default author' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add author' }));
    const sheet = await screen.findByRole('dialog', { name: 'New author' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add author' }));
    expect(await within(sheet).findByText('Add a name.')).toBeInTheDocument();
    expect(within(sheet).getByText('Add a few words about this author.')).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Name' }), ' Anna ');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'About the author' }), 'Gardens.');
    await userEvent.upload(sheet.querySelector('input[type="file"]') as HTMLInputElement, new File(['jpeg'], 'me.jpg', { type: 'image/jpeg' }));
    expect(await within(sheet).findByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add author' }));
    expect(await screen.findByRole('button', { name: 'Change Anna' })).toBeInTheDocument();
    expect(payloadOf(shop, 'blog.saveAuthorProfile')).toEqual({ author: { name: 'Anna', about: 'Gardens.', imageFileId: 'f1' } });
    // The sheet is inside the page's form; saving it must not save the default author too.
    expect(payloadOf(shop, 'blog.saveAuthor')).toBeUndefined();
  });

  it('says how many posts change before deleting an author', async () => {
    const shop = stubShop({ 'blog.list': ok(withAuthors([anna, ben], [post({ authorId: 'a1' })])), 'blog.deleteAuthor': ok(withAuthors([ben])) });
    renderAt('/admin/settings/author');
    await userEvent.click(await screen.findByRole('button', { name: 'Change Anna' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete author' }));
    const question = await screen.findByRole('dialog', { name: 'Delete this author?' });
    expect(within(question).getByText(/1 post will show the default author instead/)).toBeInTheDocument();
    await userEvent.click(within(question).getByRole('button', { name: 'Delete author' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Change Anna' })).not.toBeInTheDocument());
    expect(payloadOf(shop, 'blog.deleteAuthor')).toEqual({ authorId: 'a1' });
  });

  it('keeps the sheet open with the script’s reason when an author can’t be saved', async () => {
    stubShop({ 'blog.list': ok(withAuthors([anna, ben])), 'blog.saveAuthorProfile': fail('BAD_REQUEST', 'Another author already has this name.') });
    renderAt('/admin/settings/author');
    await userEvent.click(await screen.findByRole('button', { name: 'Change Anna' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change author' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save author' }));
    expect(await within(sheet).findByText('Another author already has this name.')).toBeInTheDocument();
  });

  it('starts a new post with the author last picked here, and never changes a saved post’s author by itself', async () => {
    const shop = stubShop({ 'blog.list': ok(withAuthors([anna, ben], [])), 'blog.savePost': ok(withAuthors([anna, ben], [post({ authorId: 'a2' })])) });
    const first = renderAt('/admin/post');
    const author = await screen.findByRole('combobox', { name: 'Author' });
    expect(author).toHaveValue('Default author');
    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), 'Flaky pie crust');
    await userEvent.click(author);
    await userEvent.click(await screen.findByRole('option', { name: 'Ben', hidden: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(payloadOf(shop, 'blog.savePost')).toMatchObject({ post: { authorId: 'a2' } }));
    await screen.findByText(/^Draft saved/);
    first.unmount();

    stubShop({ 'blog.list': ok(withAuthors([anna, ben])) });
    const second = renderAt('/admin/post');
    expect(await screen.findByRole('combobox', { name: 'Author' })).toHaveValue('Ben');
    second.unmount();
    renderAt('/admin/post?id=p1');
    expect(await screen.findByRole('combobox', { name: 'Author' })).toHaveValue('Default author');
  });

  it('has no authors with a shop script that can’t keep them', async () => {
    stubShop({ 'blog.list': ok(withAuthors(null)) });
    const settings = renderAt('/admin/settings/author');
    await screen.findByRole('textbox', { name: 'About the author' });
    expect(screen.queryByRole('button', { name: 'Add author' })).not.toBeInTheDocument();
    settings.unmount();
    renderAt('/admin/post?id=p1');
    await screen.findByRole('combobox', { name: 'Category' });
    expect(screen.queryByRole('combobox', { name: 'Author' })).not.toBeInTheDocument();
  });
});

describe('Post preview (PREVIEW-01)', () => {
  const shopData = (): StorefrontData => ({
    shop: {
      name: 'Crumb & Co', headerNameOn: true, tagline: '', heroEyebrow: '', heroText: '', landingTitle: '', landingText: '', landingPhotoUrl: '', showLeadTime: true, showHandoff: true, location: '', heroLogoShape: null,
      ctaOn: true, reviewsOn: false, ctaTitle: '', ctaText: '', ctaButton: '', announcement: '', paused: false, currency: 'USD', logoUrl: '', coverUrl: '',
      aboutText: '', aboutImageUrl: '', policiesText: '', contactEmail: '', contactPhone: '', socialLinks: [], businessDetails: '',
      sections: { upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true },
    },
    theme: DEFAULT_SHOP_THEME, categories: [], goods: [], tags: [], faq: [], blogPages: [], gallery: [], reviews: [], farmstand: null,
    ordering: {
      today: '2026-11-30', rules: { paused: false, leadTimeDays: 0, maxOrdersPerDay: null, bookingHorizonMonths: 3, blockedDates: [] }, booked: [], questions: [],
      pickupAddress: '', deliveryOn: false, termsText: '', termsRequired: false, requestsOn: true,
    },
  });
  const long = `<p>${'Flour water salt. '.repeat(60)}</p>`;

  it.each(['light', 'dark'] as const)('shows the unsaved post full screen with ad spaces, and keeps the edits on the way back (%s mode)', async (colorScheme) => {
    stubShop({ 'blog.list': ok(blog([post({ body: long + long })])), 'storefront.get': ok(shopData()), 'blog.recipeGoods': ok({ goods: [] }) });
    renderAt('/admin/post?id=p1', { colorScheme, accent: '#2255aa' });
    const title = await screen.findByRole('textbox', { name: 'Title' });
    await userEvent.clear(title);
    await userEvent.type(title, 'Rye bread, unsaved');
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview' });
    expect(await within(dialog).findByRole('heading', { level: 1, name: 'Rye bread, unsaved' })).toBeInTheDocument();
    expect(within(dialog).getAllByText('Ad space').length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/Only you can see this. Links are off, and ad spaces show/)).toBeInTheDocument();
    expect(dialog.querySelector('script, ins')).toBeNull();
    // Links go nowhere, so the baker stays in the editor.
    const link = within(dialog).getAllByRole('link')[0]!;
    expect(fireEvent.click(link)).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to editing' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Preview' })).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Rye bread, unsaved');
  });

  it('cleans the writing, and leaves the ad spaces out of a post with No ads', async () => {
    const ads: BlogAds = { on: true, publisherId: 'ca-pub-1234567890123456', slotId: '9876543210' };
    stubShop({
      'blog.list': ok(blog([post({ body: `${long}<script>alert(1)</script><img src="x" onerror="alert(1)">${long}`, noAds: true })], [category], '', false, ads)),
      'storefront.get': ok(shopData()),
      'blog.recipeGoods': ok({ goods: [] }),
    });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview' });
    await within(dialog).findByRole('heading', { level: 1, name: 'Flaky pie crust' });
    expect(within(dialog).queryByText('Ad space')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Only you can see this. Links are off.')).toBeInTheDocument();
    expect(dialog.querySelector('script')).toBeNull();
    expect(dialog.querySelector('[onerror]')).toBeNull();
  });

  it('says when the preview can’t load, with Try again', async () => {
    stubShop({ 'blog.list': ok(blog()), 'storefront.get': fail('INTERNAL', 'Boom'), 'blog.recipeGoods': ok({ goods: [] }) });
    renderAt('/admin/post?id=p1');
    await userEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Couldn’t load the preview', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('isn’t offered for pages', async () => {
    stubShop({ 'blog.list': ok(blog([post()], [category], '', false, null, [post({ postId: 'g1', kind: 'page', slug: 'our-story', title: 'Our story' })])) });
    renderAt('/admin/page?id=g1');
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue('Our story');
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
  });
});
