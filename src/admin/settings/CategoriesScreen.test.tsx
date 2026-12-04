import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { CategoryRecord, TagRecord } from '../../logic/setupContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { CategoriesScreen } from './CategoriesScreen';

const SHOP = `AKfycb${'c'.repeat(60)}`;

const category = (categoryId: string, name: string, extra: Partial<CategoryRecord> = {}): CategoryRecord => ({
  categoryId,
  name,
  description: '',
  sort: 1,
  active: true,
  ...extra,
});
const tag = (tagId: string, name: string, extra: Partial<TagRecord> = {}): TagRecord => ({ tagId, name, sort: 1, active: true, ...extra });

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/categories']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/categories" element={<CategoriesScreen />} />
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
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CategoriesScreen (BK-07)', () => {
  it.each(['light', 'dark'] as const)('lists categories and tags, with hidden ones marked, in %s mode', async (colorScheme) => {
    stubShop({
      'categories.list': ok({ categories: [category('cat_1', 'Sourdough bread', { description: 'Baked Fridays' }), category('cat_2', 'Pies', { sort: 2, active: false })] }),
      'tags.list': ok({ tags: [tag('tag_1', 'Gluten free')] }),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByText('Sourdough bread')).toBeInTheDocument();
    expect(screen.getByText('Baked Fridays')).toBeInTheDocument();
    expect(within(screen.getByText('Pies').closest('li')!).getByText('Hidden')).toBeInTheDocument();
    expect(await screen.findByText('Gluten free')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
  });

  it('adds a category from its sheet', async () => {
    const added = category('cat_1', 'Cookies', { description: 'By the dozen' });
    const shop = stubShop({
      'categories.list': ok({ categories: [] }),
      'tags.list': ok({ tags: [] }),
      'categories.save': ok({ categories: [added] }),
    });
    renderScreen();
    expect(await screen.findByText(/No categories yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add a category' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Name' }), ' Cookies ');
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Description' }), 'By the dozen');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save category' }));
    expect(await screen.findByText('Cookies saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'categories.save')?.payload).toEqual({
      category: { name: 'Cookies', description: 'By the dozen', active: true },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('asks for a name before saving a tag', async () => {
    const shop = stubShop({ 'categories.list': ok({ categories: [] }), 'tags.list': ok({ tags: [] }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Add a tag' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByRole('textbox', { name: 'Description' })).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save tag' }));
    expect(await within(sheet).findByText('Add a name.')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'tags.save')).toBe(false);
  });

  it('hides a tag and moves one up', async () => {
    const list = [tag('tag_1', 'Gluten free'), tag('tag_2', 'Vegan', { sort: 2 })];
    const shop = stubShop({
      'categories.list': ok({ categories: [] }),
      'tags.list': ok({ tags: list }),
      'tags.reorder': ok({ tags: [list[1], list[0]] }),
      'tags.save': ok({ tags: list }),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Move “Vegan” up' }));
    expect(await screen.findByText('Order saved')).toBeInTheDocument();
    const tags = within(screen.getByRole('region', { name: 'Tags' }));
    expect(tags.getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringMatching(/^Vegan/), expect.stringMatching(/^Gluten free/)]);
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'tags.reorder')?.payload).toEqual({ tagIds: ['tag_2', 'tag_1'] }));

    await userEvent.click(screen.getByRole('button', { name: 'Edit “Gluten free”' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('switch', { name: /Show on storefront/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save tag' }));
    expect(await screen.findByText('Gluten free saved')).toBeInTheDocument();
    expect(within(screen.getByText('Gluten free').closest('li')!).getByText('Hidden')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'tags.save')?.payload).toEqual({
        tag: { tagId: 'tag_1', name: 'Gluten free', active: false },
      }),
    );
  });

  it('says so when an edit would give a category the name of another', async () => {
    const shop = stubShop({
      'categories.list': ok({ categories: [category('cat_1', 'Pies'), category('cat_2', 'Cookies', { sort: 2 })] }),
      'tags.list': ok({ tags: [] }),
    });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit “Cookies”' }));
    const sheet = await screen.findByRole('dialog');
    const name = within(sheet).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'pies');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save category' }));
    expect(await within(sheet).findByText('There is already a category called pies.')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toEqual([]);
    expect(sentRequests(shop).some((r) => r.action === 'categories.save')).toBe(false);
  });

  it("shows the shop's message and Try again when a list can't load, and waits to add while offline", async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({
      'categories.list': ok({ categories: [category('cat_1', 'Pies')] }),
      'tags.list': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.'),
    });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your tags')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Add a category' })).toBeDisabled();
    expect(screen.getByText(/You’re offline/)).toBeInTheDocument();
  });

  it('changes a category while offline and holds the change (D-134)', async () => {
    const shop = stubShop({ 'categories.list': ok({ categories: [category('cat_1', 'Pies')] }), 'tags.list': ok({ tags: [] }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit “Pies”' }));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const sheet = await screen.findByRole('dialog');
    const name = within(sheet).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Fruit pies');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save category' }));
    expect(await screen.findByText('Fruit pies saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit “Fruit pies”' })).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({
      action: 'categories.save',
      payload: { category: { categoryId: 'cat_1', name: 'Fruit pies' } },
    });
    expect(sentRequests(shop).some((r) => r.action === 'categories.save')).toBe(false);
  });
});
