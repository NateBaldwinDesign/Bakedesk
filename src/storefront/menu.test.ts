import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { countMatches, filterMenu, menuSections } from './menu';

const good = (goodId: string, categoryId: string, tagIds: string[] = []) =>
  ({ goodId, categoryId, tagIds, name: goodId, description: '', ingredients: [] }) as unknown as PublicGood;

describe('menuSections', () => {
  it('keeps category order, hides empty ones, and gathers the rest under More', () => {
    const sections = menuSections(
      [
        { categoryId: 'c1', name: 'Cookies', description: '' },
        { categoryId: 'c2', name: 'Pies', description: '' },
        { categoryId: 'c3', name: 'Empty', description: '' },
      ],
      [good('a', 'c2'), good('b', ''), good('c', 'c1'), good('d', 'gone'), good('e', 'c2')],
    );
    expect(sections.map((section) => [section.name, section.goods.map((g) => g.goodId)])).toEqual([
      ['Cookies', ['c']],
      ['Pies', ['a', 'e']],
      ['More', ['b', 'd']],
    ]);
  });

  it('calls it Menu when there are no categories', () => {
    expect(menuSections([], [good('a', '')]).map((section) => section.name)).toEqual(['Menu']);
  });
});

describe('filterMenu (BK-08)', () => {
  const sections = menuSections(
    [
      { categoryId: 'bread', name: 'Sourdough bread', description: '' },
      { categoryId: 'pies', name: 'Pies', description: '' },
    ],
    [good('rye', 'bread', ['gf']), good('loaf', 'bread', ['gf', 'vegan']), good('apple', 'pies', ['vegan']), good('fudge', '', ['gf'])],
  );
  const ids = (shown: ReturnType<typeof filterMenu>) => shown.map((section) => [section.categoryId, section.goods.map((g) => g.goodId)]);

  it('shows everything with no filters', () => {
    expect(filterMenu(sections, { categoryId: null, tagIds: [] })).toEqual(sections);
  });

  it('shows one category, including the goods with no category', () => {
    expect(ids(filterMenu(sections, { categoryId: 'pies', tagIds: [] }))).toEqual([['pies', ['apple']]]);
    expect(ids(filterMenu(sections, { categoryId: '', tagIds: [] }))).toEqual([['', ['fudge']]]);
  });

  it('needs every chosen tag, and hides sections left empty', () => {
    expect(ids(filterMenu(sections, { categoryId: null, tagIds: ['gf'] }))).toEqual([
      ['bread', ['rye', 'loaf']],
      ['', ['fudge']],
    ]);
    expect(ids(filterMenu(sections, { categoryId: null, tagIds: ['gf', 'vegan'] }))).toEqual([['bread', ['loaf']]]);
    expect(ids(filterMenu(sections, { categoryId: 'pies', tagIds: ['gf'] }))).toEqual([]);
  });
});

describe('filterMenu search (SF-R01)', () => {
  const sections = menuSections(
    [{ categoryId: 'pies', name: 'Pies', description: '' }],
    [
      { ...good('apple', 'pies', ['vegan']), name: 'Apple Pie', description: 'Flaky crust', ingredients: ['Apples', 'Cinnamon'] },
      { ...good('creme', 'pies'), name: 'Crème brûlée tart', description: '', ingredients: [] },
      { ...good('lemon', ''), name: 'Lemon bars', description: 'Bright and tangy', ingredients: ['Lemon', 'Butter'] },
    ],
  );
  const found = (query: string, categoryId: string | null = null, tagIds: string[] = []) =>
    filterMenu(sections, { categoryId, tagIds, query }).flatMap((section) => section.goods.map((g) => g.goodId));

  it('matches the name, description or ingredients, ignoring case and accents', () => {
    expect(found('APPLE')).toEqual(['apple']);
    expect(found('tangy')).toEqual(['lemon']);
    expect(found('butter')).toEqual(['lemon']);
    expect(found('creme brulee')).toEqual(['creme']);
  });

  it('needs every word, in any order', () => {
    expect(found('pie cinnamon')).toEqual(['apple']);
    expect(found('pie lemon')).toEqual([]);
  });

  it('shows everything for a blank search, and combines with the category and tags', () => {
    expect(found('   ')).toEqual(['apple', 'creme', 'lemon']);
    expect(found('a', 'pies')).toEqual(['apple', 'creme']);
    expect(found('a', null, ['vegan'])).toEqual(['apple']);
  });
});

describe('countMatches (SF-R01)', () => {
  it('counts each category’s goods that match the tags and search, ignoring the picked category', () => {
    const sections = menuSections(
      [
        { categoryId: 'c1', name: 'Cookies', description: '' },
        { categoryId: 'c2', name: 'Pies', description: '' },
      ],
      [good('a', 'c1', ['gf']), good('b', 'c1'), good('c', 'c2', ['gf'])],
    );
    expect(countMatches(sections, { categoryId: 'c2', tagIds: ['gf'] })).toEqual(new Map([['c1', 1], ['c2', 1]]));
    expect(countMatches(sections, { categoryId: null, tagIds: [] })).toEqual(new Map([['c1', 2], ['c2', 1]]));
  });
});
